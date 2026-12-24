import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import cookieParser from 'cookie-parser';
import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import type { PrismaClient } from '@prisma/client';
import type { Redis } from 'ioredis';
import { z } from 'zod';
import type { Config } from './config.js';
import { LEADERBOARD_TTL, createLeaderboardCache } from './lib/cache.js';
import { createCookies } from './lib/cookies.js';
import { queryExcuses } from './lib/excuses.js';
import { HttpError, ok } from './lib/http.js';
import type { OidcProvider } from './lib/oidc.js';
import { createSessions } from './lib/sessions.js';
import { createGuards, limiter, originGuard } from './middleware.js';
import { adminRoutes } from './routes/admin.js';
import { authRoutes } from './routes/auth.js';
import { excuseRoutes } from './routes/excuses.js';

export interface AppDeps {
  config: Config;
  db: PrismaClient;
  redis: Redis;
  oidc: OidcProvider | null;
  log?: (msg: string) => void;
  staticDir?: string;
}

export function createApp({ config, db, redis, oidc, log = console.log, staticDir }: AppDeps) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);

  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'"],
          fontSrc: ["'self'"],
          imgSrc: ["'self'", 'data:'],
          connectSrc: ["'self'"],
          objectSrc: ["'none'"],
          baseUri: ["'none'"],
          formAction: ["'self'"],
          frameAncestors: ["'none'"],
          ...(config.isProd ? { upgradeInsecureRequests: [] } : {}),
        },
      },
      strictTransportSecurity: config.isProd ? undefined : false,
    }),
  );

  const sessions = createSessions(db, config);
  const cookies = createCookies(config);
  const guards = createGuards(db, sessions, cookies);
  const cache = createLeaderboardCache(redis, log);

  const api = express.Router();
  api.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  api.use(originGuard(config));
  api.use(express.json({ limit: '10kb' }));
  api.use(cookieParser());

  api.get('/health', async (_req, res) => {
    const up = (p: Promise<unknown>) => p.then(() => 'up', () => 'down');
    const [database, cacheState] = await Promise.all([up(db.$queryRaw`SELECT 1`), up(redis.ping())]);
    res.status(database === 'up' ? 200 : 503).json({ data: { database, redis: cacheState } });
  });

  api.get('/leaderboard', limiter(config, 120), async (_req, res) => {
    const { status, value } = await cache.read(() => queryExcuses(db, { sort: 'top', limit: 10 }));
    res.set({ 'X-Cache': status, 'X-Cache-TTL': String(LEADERBOARD_TTL) });
    ok(res, value);
  });

  api.use('/auth', authRoutes({ db, config, sessions, cookies, guards, oidc, log }));
  api.use('/excuses', excuseRoutes({ db, config, guards, cache }));
  api.use('/admin', adminRoutes({ db, guards, cache }));
  api.use(() => {
    throw new HttpError(404, 'NOT_FOUND', 'Not found');
  });
  app.use('/api', api);

  if (staticDir && existsSync(staticDir)) {
    app.use(express.static(staticDir, { index: false }));
    app.get('/{*path}', (_req, res) => res.sendFile(resolve(staticDir, 'index.html')));
  } else {
    // API only: send anyone who opens this address to the site.
    app.get('/', (_req, res) => res.redirect(config.origins[0]!));
  }

  // Safe errors only: no stack traces, SQL, or configuration in responses.
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const send = (status: number, code: string, message: string, details?: unknown) =>
      res.status(status).json({ error: { code, message, details } });
    if (err instanceof HttpError) return send(err.status, err.code, err.message, err.details);
    if (err instanceof z.ZodError) {
      const fields = Object.fromEntries(err.issues.map((i) => [i.path.join('.') || 'body', i.message]));
      return send(400, 'VALIDATION', 'Please check the highlighted fields', fields);
    }
    const status = (err as { status?: number }).status;
    if (status && status >= 400 && status < 500) return send(status, 'BAD_REQUEST', 'Invalid request');
    log(`unhandled error: ${err instanceof Error ? err.stack : String(err)}`);
    return send(500, 'INTERNAL', 'Something went wrong');
  });

  return app;
}
