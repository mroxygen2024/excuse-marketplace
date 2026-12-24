import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import request from 'supertest';
import { createApp } from '../server/app.js';
import { loadConfig } from '../server/config.js';
import { createDb, createRedis } from '../server/lib/clients.js';
import type { Identity, OidcProvider } from '../server/lib/oidc.js';

if (existsSync('server/.env')) process.loadEnvFile('server/.env');

export const ORIGIN = 'http://localhost:5173';
const databaseUrl = process.env.TEST_DATABASE_URL;
// Tests wipe tables, so they only ever run against a database named *_test.
if (!databaseUrl || !new URL(databaseUrl).pathname.endsWith('_test')) {
  throw new Error('TEST_DATABASE_URL must point to a database whose name ends in _test');
}
const redisUrl = process.env.TEST_REDIS_URL ?? 'redis://127.0.0.1:6379/15';

export const config = loadConfig({
  NODE_ENV: 'test',
  APP_ORIGIN: ORIGIN,
  DATABASE_URL: databaseUrl,
  REDIS_URL: redisUrl,
  ACCESS_TOKEN_SECRET: 'test-access-secret-test-access-secret',
  CSRF_SECRET: 'test-csrf-secret-test-csrf-secret-00',
  ADMIN_EMAILS: 'boss@example.com',
});

/** Stand-in for Google: the authorization "code" selects the identity. */
export const fakeOidc: OidcProvider = {
  async begin() {
    return {
      url: 'https://accounts.example/authorize',
      checks: { state: 's1', nonce: 'n1', codeVerifier: 'v1' },
    };
  },
  async complete(query, checks) {
    const q = new URLSearchParams(query);
    if (q.get('state') !== checks.state) throw new Error('state mismatch');
    const name = q.get('code')!;
    return { sub: `sub-${name}`, email: `${name}@example.com`, emailVerified: true, name, picture: null } satisfies Identity;
  },
};

export async function setup() {
  execFileSync('node', ['node_modules/prisma/build/index.js', 'migrate', 'deploy'], {
    env: { ...process.env, DATABASE_URL: databaseUrl },
    stdio: 'pipe',
  });
  const db = createDb(databaseUrl!);
  const redis = createRedis(redisUrl);
  if (redis.status !== 'ready') await new Promise((r) => redis.once('ready', r));
  const app = createApp({ config, db, redis, oidc: fakeOidc, log: () => undefined });

  async function reset() {
    await db.user.deleteMany();
    // Only this application's keys, in case the Redis database is shared.
    const keys = await redis.keys('em:*');
    if (keys.length) await redis.del(...keys);
  }
  async function close() {
    redis.disconnect();
    await db.$disconnect();
  }

  /** Signs in through the real routes and returns a cookie-holding agent. */
  async function signIn(name: string) {
    const agent = request.agent(app);
    await agent.get('/api/auth/google').expect(302);
    const res = await agent.get(`/api/auth/google/callback?code=${name}&state=s1`).expect(302);
    const csrf: string = (await agent.get('/api/auth/csrf').expect(200)).body.data.csrfToken;
    const send = (method: 'post' | 'put' | 'delete' | 'patch', url: string) =>
      agent[method](url).set('Origin', ORIGIN).set('X-CSRF-Token', csrf);
    return { agent, csrf, send, setCookies: ([] as string[]).concat(res.get('set-cookie') ?? []) };
  }

  return { app, db, redis, reset, close, signIn };
}

export const sample = {
  title: 'The dog ate my repository',
  description: 'He is a very good boy but he has strong opinions about version control.',
  category: 'CODING',
};
