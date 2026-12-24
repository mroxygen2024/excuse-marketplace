import { timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { PrismaClient, Role } from '@prisma/client';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import type { Config } from './config.js';
import type { Cookies } from './lib/cookies.js';
import { HttpError } from './lib/http.js';
import type { Sessions } from './lib/sessions.js';

export interface AuthUser {
  id: string;
  role: Role;
  displayName: string;
  avatarUrl: string | null;
  familyId: string;
  accessExpiresAt: number;
}
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);

/** CORS allow-list plus an Origin requirement on every state-changing request. */
export function originGuard(config: Config) {
  return (req: Request, res: Response, next: NextFunction) => {
    const origin = req.get('origin');
    res.vary('Origin');
    if (origin) {
      if (!config.origins.includes(origin)) throw new HttpError(403, 'ORIGIN_DENIED', 'Origin not allowed');
      res.set({
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Credentials': 'true',
        'Access-Control-Expose-Headers': 'X-Cache, X-Cache-TTL',
      });
    } else if (!SAFE.has(req.method)) {
      throw new HttpError(403, 'ORIGIN_DENIED', 'Origin header required');
    }
    if (req.method === 'OPTIONS') {
      res.set({
        'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE',
        'Access-Control-Allow-Headers': 'Content-Type, X-CSRF-Token',
        'Access-Control-Max-Age': '600',
      });
      return res.status(204).end();
    }
    next();
  };
}

export function createGuards(db: PrismaClient, sessions: Sessions, cookies: Cookies) {
  /** Attaches req.user when the access token is valid and its session is not revoked. */
  async function identify(req: Request, _res: Response, next: NextFunction) {
    const jwt = cookies.read(req, 'access');
    const claims = jwt ? await sessions.verifyAccess(jwt) : null;
    if (claims && (await sessions.isActive(claims.familyId))) {
      // Role is read from the database so a demotion takes effect immediately.
      const u = await db.user.findUnique({ where: { id: claims.userId } });
      if (u) {
        req.user = {
          id: u.id,
          role: u.role,
          displayName: u.displayName,
          avatarUrl: u.avatarUrl,
          familyId: claims.familyId,
          accessExpiresAt: claims.expiresAt,
        };
      }
    }
    next();
  }

  function requireUser(req: Request, _res: Response, next: NextFunction) {
    if (!req.user) throw new HttpError(401, 'UNAUTHENTICATED', 'Please sign in');
    next();
  }

  function requireAdmin(req: Request, _res: Response, next: NextFunction) {
    if (!req.user) throw new HttpError(401, 'UNAUTHENTICATED', 'Please sign in');
    if (req.user.role !== 'ADMIN') throw new HttpError(403, 'FORBIDDEN', 'Admins only');
    next();
  }

  /** CSRF token is bound to the session cookie and, when signed in, to the access token. */
  function csrf(req: Request, _res: Response, next: NextFunction) {
    const sid = cookies.read(req, 'session');
    const header = req.get('x-csrf-token');
    const bound = !req.user || req.user.familyId === sid;
    if (!sid || !header || !bound || !sessions.csrfMatches(sid, header)) {
      throw new HttpError(403, 'CSRF_INVALID', 'Missing or invalid CSRF token');
    }
    next();
  }

  return { identify, requireUser, requireAdmin, csrf };
}
export type Guards = ReturnType<typeof createGuards>;

/** Behind Vercel every request arrives from Vercel's address, so our middleware passes on the visitor's. */
function clientIp(req: Request, config: Config) {
  const forwarded = req.get('x-client-ip');
  const secret = Buffer.from(req.get('x-proxy-secret') ?? '');
  const expected = Buffer.from(config.proxySecret);
  const trusted = expected.length > 0 && secret.length === expected.length && timingSafeEqual(secret, expected);
  return ipKeyGenerator((trusted && forwarded) || req.ip || '');
}

export function limiter(config: Config, limit: number, windowMs = 60_000) {
  return rateLimit({
    windowMs,
    limit,
    keyGenerator: (req) => clientIp(req, config),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip: () => config.env === 'test' && !process.env.TEST_RATE_LIMIT,
    handler: () => {
      throw new HttpError(429, 'RATE_LIMITED', 'Too many requests. Try again shortly.');
    },
  });
}
