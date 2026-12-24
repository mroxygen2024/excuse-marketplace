import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { createDb, createRedis } from './lib/clients.js';
import { googleProvider } from './lib/oidc.js';

const config = loadConfig();
const db = createDb(config.databaseUrl);
const redis = createRedis(config.redisUrl);
const oidc = googleProvider(config);
if (!oidc) console.warn('Google OAuth is not configured; browsing works, sign-in returns 503.');

// Compiled to dist/server/index.js, so the built frontend is in dist/web.
// Run from source, ../web would be the unbuilt frontend, which must not be served.
const compiled = import.meta.url.endsWith('.js');
const staticDir = compiled ? fileURLToPath(new URL('../web', import.meta.url)) : undefined;
const server = createApp({ config, db, redis, oidc, staticDir }).listen(config.port, () =>
  console.log(`API listening on :${config.port}`),
);

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    server.close(async () => {
      redis.disconnect();
      await db.$disconnect();
      process.exit(0);
    });
  });
}
