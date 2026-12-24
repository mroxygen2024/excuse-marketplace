import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../server/app.js';
import { ORIGIN, config, fakeOidc, setup } from './helpers.js';

let t: Awaited<ReturnType<typeof setup>>;
beforeAll(async () => { t = await setup(); });
beforeEach(async () => { await t.reset(); });
afterAll(async () => { await t.close(); });

const cookie = (all: string | string[] | undefined, name: string) =>
  ([] as string[]).concat(all ?? []).find((c) => c.startsWith(`${name}=`))!.split(';')[0]!;

async function login(name = 'u') {
  const s = await t.signIn(name);
  const jar = {
    rt: cookie(s.setCookies, 'em_rt'),
    sid: cookie(s.setCookies, 'em_sid'),
    at: cookie(s.setCookies, 'em_at'),
  };
  const refresh = (rt: string) =>
    request(t.app).post('/api/auth/refresh').set('Origin', ORIGIN).set('X-CSRF-Token', s.csrf).set('Cookie', [rt, jar.sid]);
  return { ...s, jar, refresh };
}

describe('sign-in', () => {
  it('sets HttpOnly SameSite cookies and assigns USER by default', async () => {
    const s = await login('someone');
    for (const c of s.setCookies.filter((c) => /^em_(at|rt|sid)=/.test(c))) {
      expect(c).toMatch(/HttpOnly/);
      expect(c).toMatch(/SameSite=Lax/);
    }
    const me = await s.agent.get('/api/auth/me').expect(200);
    expect(me.body.data.user.role).toBe('USER');
    expect((await login('boss')).jar.at).toBeDefined();
    expect((await t.db.user.findUniqueOrThrow({ where: { googleSubject: 'sub-boss' } })).role).toBe('ADMIN');
  });

  it('refuses a callback without the matching state', async () => {
    const agent = request.agent(t.app);
    const noCookie = await agent.get('/api/auth/google/callback?code=x&state=s1').expect(302);
    expect(noCookie.headers.location).toContain('auth=failed');
    await agent.get('/api/auth/google').expect(302);
    const wrong = await agent.get('/api/auth/google/callback?code=x&state=forged').expect(302);
    expect(wrong.headers.location).toContain('auth=failed');
    expect(await t.db.user.count()).toBe(0);
  });
});

describe('refresh tokens', () => {
  it('stores only hashes and rotates on every refresh', async () => {
    const s = await login();
    const raw = s.jar.rt.split('=')[1]!;
    const first = await s.refresh(s.jar.rt).expect(200);
    const next = cookie(first.get('set-cookie'), 'em_rt');
    expect(next).not.toBe(s.jar.rt);
    await s.refresh(next).expect(200);
    const rows = await t.db.refreshSession.findMany({ orderBy: { createdAt: 'asc' } });
    expect(rows).toHaveLength(3);
    expect(rows.some((r) => r.tokenHash === raw)).toBe(false);
    expect(rows.filter((r) => !r.revokedAt)).toHaveLength(1);
    expect(rows[0]!.replacedById).toBe(rows[1]!.id);
  });

  it('revokes the whole family when an old token is reused', async () => {
    const s = await login();
    const first = await s.refresh(s.jar.rt).expect(200);
    const next = cookie(first.get('set-cookie'), 'em_rt');
    const reuse = await s.refresh(s.jar.rt).expect(401);
    expect(reuse.body.error.code).toBe('TOKEN_REUSED');
    await s.refresh(next).expect(401);
    expect(await t.db.refreshSession.count({ where: { revokedAt: null } })).toBe(0);
    // The still-unexpired access token stops working too.
    const me = await request(t.app).get('/api/auth/me').set('Cookie', [s.jar.at]).expect(200);
    expect(me.body.data.user).toBeNull();
  });

  it('lets at most one of two concurrent refreshes win, then fails closed', async () => {
    const s = await login();
    const both = await Promise.all([s.refresh(s.jar.rt), s.refresh(s.jar.rt)]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 401]);
    expect(await t.db.refreshSession.count({ where: { revokedAt: null } })).toBe(0);
  });

  it('rejects expired tokens', async () => {
    const s = await login();
    await t.db.refreshSession.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    await s.refresh(s.jar.rt).expect(401);
  });

  it('revokes the session on logout', async () => {
    const s = await login();
    await s.send('post', '/api/auth/logout').expect(200);
    await s.refresh(s.jar.rt).expect(401);
    const me = await request(t.app).get('/api/auth/me').set('Cookie', [s.jar.at]);
    expect(me.body.data.user).toBeNull();
  });
});

describe('rate limiting', () => {
  it('counts visitors separately only when the proxy secret matches', async () => {
    process.env.TEST_RATE_LIMIT = '1';
    try {
      const app = createApp({ config: { ...config, proxySecret: 'shared' }, db: t.db, redis: t.redis, oidc: fakeOidc, log: () => undefined });
      const hit = async (ip: string, secret: string) =>
        (await request(app).get('/api/auth/csrf').set('x-client-ip', ip).set('x-proxy-secret', secret)).status;
      for (let i = 0; i < 60; i++) await hit('203.0.113.1', 'shared');
      expect(await hit('203.0.113.1', 'shared')).toBe(429);
      expect(await hit('203.0.113.2', 'shared')).toBe(401);
      // A forged address with a wrong secret falls back to the connection address.
      for (let i = 0; i < 60; i++) await hit(`198.51.100.${i}`, 'wrong');
      expect(await hit('198.51.100.99', 'wrong')).toBe(429);
    } finally {
      delete process.env.TEST_RATE_LIMIT;
    }
  });

  it('limits auth endpoints', async () => {
    process.env.TEST_RATE_LIMIT = '1';
    try {
      let last = 0;
      for (let i = 0; i < 65 && last !== 429; i++) last = (await request(t.app).get('/api/auth/me')).status;
      expect(last).toBe(429);
    } finally {
      delete process.env.TEST_RATE_LIMIT;
    }
  });
});
