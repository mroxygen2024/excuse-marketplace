import { Router } from 'express';
import { Prisma, type PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { categoryKeys, excuseSchema, reportSchema } from '../../shared.js';
import type { Config } from '../config.js';
import type { LeaderboardCache } from '../lib/cache.js';
import { queryExcuses } from '../lib/excuses.js';
import { HttpError, ok, param } from '../lib/http.js';
import { limiter, type Guards } from '../middleware.js';

const listQuery = z.object({
  sort: z.enum(['trending', 'top', 'latest']).default('trending'),
  category: z.enum(categoryKeys).optional(),
  period: z.enum(['today', 'week']).optional(),
  saved: z.literal('1').optional(),
  // eslint-disable-next-line no-control-regex
  q: z.string().trim().max(80).refine((s) => !/[\u0000-\u001f]/.test(s), 'Invalid characters').optional(),
  page: z.coerce.number().int().min(1).max(1000).default(1),
});
const PAGE = 24;

const isPrismaCode = (err: unknown, ...codes: string[]) =>
  err instanceof Prisma.PrismaClientKnownRequestError && codes.includes(err.code);

export function excuseRoutes(deps: { db: PrismaClient; config: Config; guards: Guards; cache: LeaderboardCache }) {
  const { db, config, guards, cache } = deps;
  const { identify, requireUser, csrf } = guards;
  const r = Router();
  const submitLimit = limiter(config, 5);
  const voteLimit = limiter(config, 60);
  const reportLimit = limiter(config, 10);

  async function find(id: string, viewerId?: string) {
    const [excuse] = await queryExcuses(db, { sort: 'latest', limit: 1, id, viewerId });
    if (!excuse) throw new HttpError(404, 'NOT_FOUND', 'Excuse not found');
    return excuse;
  }

  r.get('/', identify, async (req, res) => {
    const q = listQuery.parse(req.query);
    if (q.saved && !req.user) throw new HttpError(401, 'UNAUTHENTICATED', 'Please sign in');
    const rows = await queryExcuses(db, {
      sort: q.sort,
      category: q.category,
      search: q.q,
      days: q.period && { today: 1, week: 7 }[q.period],
      savedOnly: Boolean(q.saved),
      viewerId: req.user?.id,
      limit: PAGE + 1,
      offset: (q.page - 1) * PAGE,
    });
    ok(res, { items: rows.slice(0, PAGE), hasMore: rows.length > PAGE });
  });

  r.get('/:id', identify, async (req, res) => {
    ok(res, await find(param(req), req.user?.id));
  });

  r.post('/', submitLimit, identify, requireUser, csrf, async (req, res) => {
    const input = excuseSchema.parse(req.body);
    const created = await db.excuse.create({ data: { ...input, authorId: req.user!.id } });
    await cache.invalidate();
    ok(res, await find(created.id, req.user!.id), 201);
  });

  // PUT and DELETE are idempotent; the (userId, excuseId) unique index settles races.
  r.put('/:id/vote', voteLimit, identify, requireUser, csrf, async (req, res) => {
    const excuseId = param(req);
    try {
      await db.vote.createMany({ data: [{ userId: req.user!.id, excuseId }], skipDuplicates: true });
    } catch (err) {
      if (isPrismaCode(err, 'P2003')) throw new HttpError(404, 'NOT_FOUND', 'Excuse not found');
      throw err;
    }
    await cache.invalidate();
    ok(res, await find(excuseId, req.user!.id));
  });

  r.delete('/:id/vote', voteLimit, identify, requireUser, csrf, async (req, res) => {
    const excuseId = param(req);
    await db.vote.deleteMany({ where: { userId: req.user!.id, excuseId } });
    await cache.invalidate();
    ok(res, await find(excuseId, req.user!.id));
  });

  // Bookmarks are private, so the shared leaderboard cache is unaffected.
  r.put('/:id/save', voteLimit, identify, requireUser, csrf, async (req, res) => {
    const excuseId = param(req);
    try {
      await db.bookmark.createMany({ data: [{ userId: req.user!.id, excuseId }], skipDuplicates: true });
    } catch (err) {
      if (isPrismaCode(err, 'P2003')) throw new HttpError(404, 'NOT_FOUND', 'Excuse not found');
      throw err;
    }
    ok(res, await find(excuseId, req.user!.id));
  });

  r.delete('/:id/save', voteLimit, identify, requireUser, csrf, async (req, res) => {
    const excuseId = param(req);
    await db.bookmark.deleteMany({ where: { userId: req.user!.id, excuseId } });
    ok(res, await find(excuseId, req.user!.id));
  });

  r.post('/:id/report', reportLimit, identify, requireUser, csrf, async (req, res) => {
    const excuseId = param(req);
    const { reason } = reportSchema.parse(req.body);
    try {
      await db.report.create({ data: { userId: req.user!.id, excuseId, reason } });
    } catch (err) {
      if (isPrismaCode(err, 'P2003')) throw new HttpError(404, 'NOT_FOUND', 'Excuse not found');
      if (!isPrismaCode(err, 'P2002')) throw err;
    }
    ok(res, { reported: true }, 201);
  });

  return r;
}
