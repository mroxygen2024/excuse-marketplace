import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../server/app.js';
import { createRedis } from '../server/lib/clients.js';
import { ORIGIN, config, fakeOidc, sample, setup } from './helpers.js';

let t: Awaited<ReturnType<typeof setup>>;
beforeAll(async () => { t = await setup(); });
beforeEach(async () => { await t.reset(); });
afterAll(async () => { await t.close(); });

async function createExcuse() {
  const author = await t.signIn('author');
  const res = await author.send('post', '/api/excuses').send(sample).expect(201);
  return { author, id: res.body.data.id as string };
}

it('redirects the bare API address to the site', async () => {
  const res = await request(t.app).get('/').expect(302);
  expect(res.headers.location).toBe(ORIGIN);
});

describe('excuses', () => {
  it('lets the public read excuses without exposing authors', async () => {
    const { id } = await createExcuse();
    const list = await request(t.app).get('/api/excuses?sort=latest').expect(200);
    expect(list.body.data.items).toHaveLength(1);
    expect(Object.keys(list.body.data.items[0]).sort()).toEqual(
      ['category', 'createdAt', 'description', 'id', 'saved', 'title', 'voted', 'votes'],
    );
    await request(t.app).get(`/api/excuses/${id}`).expect(200);
    for (const sort of ['trending', 'top']) await request(t.app).get(`/api/excuses?sort=${sort}`).expect(200);
    const other = await request(t.app).get('/api/excuses?category=GENERAL').expect(200);
    expect(other.body.data.items).toHaveLength(0);
  });

  it('searches text literally and filters by period', async () => {
    const { id } = await createExcuse();
    const titles = async (qs: string) =>
      (await request(t.app).get(`/api/excuses?${qs}`).expect(200)).body.data.items.map((e: { title: string }) => e.title);
    expect(await titles('q=ATE%20MY')).toEqual([sample.title]);
    expect(await titles('q=version%20control')).toEqual([sample.title]);
    expect(await titles('q=%25')).toEqual([]);
    expect(await titles("q=' OR 1=1 --")).toEqual([]);
    await request(t.app).get('/api/excuses?q=%00').expect(400);
    await t.db.excuse.update({ where: { id }, data: { createdAt: new Date(Date.now() - 3 * 86_400_000) } });
    expect(await titles('sort=top&period=week')).toHaveLength(1);
    expect(await titles('sort=top&period=today')).toHaveLength(0);
  });

  it('keeps saved excuses private to each user', async () => {
    const { id } = await createExcuse();
    const a = await t.signIn('a');
    const b = await t.signIn('b');
    await request(t.app).get('/api/excuses?saved=1').expect(401);
    await request(t.app).put(`/api/excuses/${id}/save`).set('Origin', ORIGIN).expect(401);
    await a.agent.put(`/api/excuses/${id}/save`).set('Origin', ORIGIN).expect(403);
    await a.send('put', `/api/excuses/${id}/save`).expect(200);
    expect((await a.send('put', `/api/excuses/${id}/save`).expect(200)).body.data.saved).toBe(true);
    expect(await t.db.bookmark.count()).toBe(1);
    expect((await a.agent.get('/api/excuses?saved=1')).body.data.items).toHaveLength(1);
    expect((await b.agent.get('/api/excuses?saved=1')).body.data.items).toHaveLength(0);
    expect((await a.send('delete', `/api/excuses/${id}/save`).expect(200)).body.data.saved).toBe(false);
  });

  it('rejects unauthenticated submission', async () => {
    const res = await request(t.app).post('/api/excuses').set('Origin', ORIGIN).send(sample).expect(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
    expect(await t.db.excuse.count()).toBe(0);
  });

  it('rejects invalid input and unknown fields', async () => {
    const u = await t.signIn('u');
    const long = await u.send('post', '/api/excuses').send({ ...sample, title: 'x'.repeat(81) }).expect(400);
    expect(long.body.error.details.title).toBeDefined();
    await u.send('post', '/api/excuses').send({ ...sample, description: 'x'.repeat(301) }).expect(400);
    await u.send('post', '/api/excuses').send({ ...sample, category: 'NOPE' }).expect(400);
    await u.send('post', '/api/excuses').send({ ...sample, authorId: 'someone-else' }).expect(400);
    await u.send('post', '/api/excuses').send({ ...sample, description: 'x'.repeat(20_000) }).expect(413);
    expect(await t.db.excuse.count()).toBe(0);
  });

  it('stores markup as plain text and sends a restrictive CSP', async () => {
    const u = await t.signIn('u');
    const title = '<img src=x onerror=alert(1)>';
    const res = await u.send('post', '/api/excuses').send({ ...sample, title }).expect(201);
    expect(res.body.data.title).toBe(title);
    expect(res.headers['content-type']).toContain('application/json');
    expect(res.headers['content-security-policy']).toContain("script-src 'self'");
  });
});

describe('votes', () => {
  it('counts one vote per user, even under concurrent requests, and allows removal', async () => {
    const { id } = await createExcuse();
    const v = await t.signIn('voter');
    const results = await Promise.all(Array.from({ length: 8 }, () => v.send('put', `/api/excuses/${id}/vote`)));
    expect(results.map((r) => r.status)).toEqual(Array(8).fill(200));
    expect(await t.db.vote.count()).toBe(1);
    const removed = await v.send('delete', `/api/excuses/${id}/vote`).expect(200);
    expect(removed.body.data).toMatchObject({ votes: 0, voted: false });
  });

  it('enforces uniqueness in the database itself', async () => {
    const { id } = await createExcuse();
    const user = await t.db.user.findFirstOrThrow();
    await t.db.vote.create({ data: { userId: user.id, excuseId: id } });
    await expect(t.db.vote.create({ data: { userId: user.id, excuseId: id } })).rejects.toThrow(/Unique/);
  });

  it('returns 404 for a missing excuse', async () => {
    const v = await t.signIn('voter');
    await v.send('put', '/api/excuses/00000000-0000-0000-0000-000000000000/vote').expect(404);
  });
});

describe('leaderboard cache', () => {
  it('misses then hits, with a 60 second TTL', async () => {
    await createExcuse();
    const first = await request(t.app).get('/api/leaderboard').expect(200);
    const second = await request(t.app).get('/api/leaderboard').set('Origin', ORIGIN).expect(200);
    expect(first.headers['x-cache']).toBe('MISS');
    expect(second.headers['x-cache']).toBe('HIT');
    expect(second.headers['access-control-expose-headers']).toContain('X-Cache');
    expect(second.body).toEqual(first.body);
    const [key] = (await t.redis.keys('em:leaderboard:*')).filter((k) => !k.endsWith('version'));
    const ttl = await t.redis.ttl(key!);
    expect(ttl).toBeGreaterThan(0);
    expect(ttl).toBeLessThanOrEqual(60);
  });

  it('is invalidated by voting and by moderation', async () => {
    const { id } = await createExcuse();
    const v = await t.signIn('voter');
    const admin = await t.signIn('boss');
    const board = () => request(t.app).get('/api/leaderboard').expect(200);
    await board();
    await v.send('put', `/api/excuses/${id}/vote`).expect(200);
    const afterVote = await board();
    expect(afterVote.headers['x-cache']).toBe('MISS');
    expect(afterVote.body.data[0].votes).toBe(1);
    await admin.send('delete', `/api/admin/excuses/${id}`).expect(200);
    const afterRemoval = await board();
    expect(afterRemoval.headers['x-cache']).toBe('MISS');
    expect(afterRemoval.body.data).toEqual([]);
  });

  it('falls back to PostgreSQL when Redis is unavailable', async () => {
    const down = createRedis('redis://127.0.0.1:1');
    const app = createApp({ config, db: t.db, redis: down, oidc: fakeOidc, log: () => undefined });
    const res = await request(app).get('/api/leaderboard').expect(200);
    expect(res.headers['x-cache']).toBe('BYPASS');
    down.disconnect();
  });
});

describe('admin and reports', () => {
  it('returns 401 to visitors and 403 to ordinary users', async () => {
    await request(t.app).get('/api/admin/stats').expect(401);
    const u = await t.signIn('u');
    await u.agent.get('/api/admin/stats').expect(403);
    await u.agent.get('/api/admin/reports').expect(403);
    await u.send('delete', '/api/admin/excuses/00000000-0000-0000-0000-000000000000').expect(403);
    await u.send('patch', '/api/admin/reports/00000000-0000-0000-0000-000000000000')
      .send({ status: 'DISMISSED' }).expect(403);
  });

  it('lets a configured admin review, dismiss and remove', async () => {
    const { author, id } = await createExcuse();
    await author.send('post', `/api/excuses/${id}/report`).send({ reason: 'Too believable' }).expect(201);
    await author.send('post', `/api/excuses/${id}/report`).send({ reason: 'Again' }).expect(201);
    const admin = await t.signIn('boss');
    const reports = await admin.agent.get('/api/admin/reports').expect(200);
    expect(reports.body.data).toHaveLength(1);
    await admin.send('patch', `/api/admin/reports/${reports.body.data[0].id}`).send({ status: 'DISMISSED' }).expect(200);
    const stats = await admin.agent.get('/api/admin/stats').expect(200);
    expect(stats.body.data).toMatchObject({ excuses: 1, openReports: 0 });
    await admin.send('delete', `/api/admin/excuses/${id}`).expect(200);
    expect(await t.db.report.count()).toBe(0);
  });
});

describe('CSRF and CORS', () => {
  it('rejects a missing or wrong CSRF token', async () => {
    const u = await t.signIn('u');
    const post = () => u.agent.post('/api/excuses').set('Origin', ORIGIN);
    expect((await post().send(sample).expect(403)).body.error.code).toBe('CSRF_INVALID');
    await post().set('X-CSRF-Token', 'forged').send(sample).expect(403);
    const other = await t.signIn('other');
    await post().set('X-CSRF-Token', other.csrf).send(sample).expect(403);
    await u.agent.post('/api/auth/logout').set('Origin', ORIGIN).expect(403);
    await u.agent.post('/api/auth/refresh').set('Origin', ORIGIN).expect(403);
    expect(await t.db.excuse.count()).toBe(0);
  });

  it('rejects unauthorized or missing origins', async () => {
    const res = await request(t.app).get('/api/excuses').set('Origin', 'https://evil.example').expect(403);
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
    await request(t.app).options('/api/excuses').set('Origin', 'https://evil.example').expect(403);
    const u = await t.signIn('u');
    await u.agent.post('/api/excuses').set('X-CSRF-Token', u.csrf).send(sample).expect(403);
    const preflight = await request(t.app).options('/api/excuses').set('Origin', ORIGIN).expect(204);
    expect(preflight.headers['access-control-allow-origin']).toBe(ORIGIN);
    expect(preflight.headers['access-control-allow-credentials']).toBe('true');
  });
});
