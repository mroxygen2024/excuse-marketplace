import { Router, type Request } from 'express';
import type { PrismaClient } from '@prisma/client';
import { SignJWT, jwtVerify } from 'jose';
import type { Config } from '../config.js';
import type { Cookies } from '../lib/cookies.js';
import { HttpError, ok } from '../lib/http.js';
import type { OAuthChecks, OidcProvider } from '../lib/oidc.js';
import type { Sessions } from '../lib/sessions.js';
import { limiter, type Guards } from '../middleware.js';

interface Deps {
  db: PrismaClient;
  config: Config;
  sessions: Sessions;
  cookies: Cookies;
  guards: Guards;
  oidc: OidcProvider | null;
  log: (msg: string) => void;
}

export function authRoutes({ db, config, sessions, cookies, guards, oidc, log }: Deps) {
  const r = Router();
  const home = config.origins[0]!;
  r.use(limiter(config, 60));

  r.get('/google', async (_req, res) => {
    if (!oidc) throw new HttpError(503, 'AUTH_NOT_CONFIGURED', 'Google sign-in is not configured on this server');
    const { url, checks } = await oidc.begin();
    const sealed = await new SignJWT({ ...checks })
      .setProtectedHeader({ alg: 'HS256' })
      .setAudience('oauth-checks')
      .setExpirationTime('10m')
      .sign(config.accessSecret);
    cookies.setOauth(res, sealed);
    res.redirect(url);
  });

  r.get('/google/callback', async (req, res) => {
    const sealed = cookies.read(req, 'oauth');
    cookies.clearOauth(res);
    try {
      if (!oidc || !sealed) throw new Error('missing OAuth state cookie');
      const { payload } = await jwtVerify<OAuthChecks>(sealed, config.accessSecret, {
        algorithms: ['HS256'],
        audience: 'oauth-checks',
      });
      const at = req.originalUrl.indexOf('?');
      const who = await oidc.complete(at < 0 ? '' : req.originalUrl.slice(at), payload);
      if (!who.emailVerified) throw new Error('email not verified');

      // Admin comes only from server configuration; it is never read from the request.
      const admin = config.adminEmails.includes(who.email.toLowerCase());
      const profile = { email: who.email, displayName: who.name.slice(0, 100), avatarUrl: who.picture };
      const user = await db.user.upsert({
        where: { googleSubject: who.sub },
        create: { googleSubject: who.sub, ...profile, role: admin ? 'ADMIN' : 'USER' },
        update: { ...profile, ...(admin ? { role: 'ADMIN' as const } : {}) },
      });

      const s = await sessions.start(user.id);
      cookies.setSession(res, {
        access: await sessions.signAccess(user.id, s.familyId),
        refresh: s.refreshToken,
        familyId: s.familyId,
      });
      res.redirect(`${home}/`);
    } catch (err) {
      log(`sign-in failed: ${err instanceof Error ? err.name : 'unknown'}`);
      res.redirect(`${home}/?auth=failed`);
    }
  });

  r.get('/me', guards.identify, (req, res) => {
    const u = req.user;
    ok(res, {
      user: u ? { id: u.id, role: u.role, displayName: u.displayName, avatarUrl: u.avatarUrl } : null,
      accessExpiresAt: u?.accessExpiresAt ?? null,
      authConfigured: oidc !== null,
      // Tells the client whether a refresh is worth attempting.
      canRefresh: !u && Boolean(cookies.read(req, 'session')),
    });
  });

  r.get('/csrf', (req, res) => {
    const sid = cookies.read(req, 'session');
    if (!sid) throw new HttpError(401, 'UNAUTHENTICATED', 'Please sign in');
    ok(res, { csrfToken: sessions.csrfToken(sid) });
  });

  /** Refresh and logout act on the refresh token, so CSRF is bound to its family. */
  const requireFamilyCookie = async (req: Request) => {
    const token = cookies.read(req, 'refresh');
    if (token) {
      const family = await sessions.familyOfToken(token);
      if (family && family !== cookies.read(req, 'session')) {
        throw new HttpError(403, 'CSRF_INVALID', 'Session mismatch');
      }
    }
    return token;
  };

  r.post('/refresh', guards.csrf, async (req, res) => {
    const token = await requireFamilyCookie(req);
    const result = token ? await sessions.rotate(token) : { status: 'invalid' as const };
    if (result.status !== 'ok') {
      cookies.clearSession(res);
      if (result.status === 'reused') log('refresh token reuse detected; session family revoked');
      throw new HttpError(401, result.status === 'reused' ? 'TOKEN_REUSED' : 'SESSION_EXPIRED', 'Please sign in again');
    }
    cookies.setSession(res, {
      access: await sessions.signAccess(result.userId, result.familyId),
      refresh: result.refreshToken,
      familyId: result.familyId,
    });
    ok(res, { accessExpiresAt: Date.now() + config.accessTtl * 1000 });
  });

  r.post('/logout', guards.csrf, async (req, res) => {
    await requireFamilyCookie(req);
    await sessions.revokeFamily(cookies.read(req, 'session')!);
    cookies.clearSession(res);
    ok(res, { signedOut: true });
  });

  return r;
}
