import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { LEADERBOARD_TTL, type LeaderboardCache } from '../lib/cache.js';
import { HttpError, ok, param } from '../lib/http.js';
import type { Guards } from '../middleware.js';

export function adminRoutes({ db, guards, cache }: { db: PrismaClient; guards: Guards; cache: LeaderboardCache }) {
  const r = Router();
  // Every admin route is guarded here, server-side.
  r.use(guards.identify, guards.requireAdmin);

  r.get('/stats', async (_req, res) => {
    const [users, excuses, votes, openReports] = await Promise.all([
      db.user.count(),
      db.excuse.count(),
      db.vote.count(),
      db.report.count({ where: { status: 'OPEN' } }),
    ]);
    ok(res, { users, excuses, votes, openReports, cacheTtlSeconds: LEADERBOARD_TTL });
  });

  r.get('/reports', async (_req, res) => {
    const reports = await db.report.findMany({
      where: { status: 'OPEN' },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: {
        id: true,
        reason: true,
        status: true,
        createdAt: true,
        excuse: { select: { id: true, title: true, description: true, category: true } },
      },
    });
    ok(res, reports);
  });

  r.delete('/excuses/:id', guards.csrf, async (req, res) => {
    const { count } = await db.excuse.deleteMany({ where: { id: param(req) } });
    if (!count) throw new HttpError(404, 'NOT_FOUND', 'Excuse not found');
    await cache.invalidate();
    ok(res, { removed: true });
  });

  r.patch('/reports/:id', guards.csrf, async (req, res) => {
    z.strictObject({ status: z.literal('DISMISSED') }).parse(req.body);
    const { count } = await db.report.updateMany({ where: { id: param(req) }, data: { status: 'DISMISSED' } });
    if (!count) throw new HttpError(404, 'NOT_FOUND', 'Report not found');
    ok(res, { dismissed: true });
  });

  return r;
}
