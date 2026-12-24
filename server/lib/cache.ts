import type { Redis } from 'ioredis';

export const LEADERBOARD_TTL = 60;
export type CacheStatus = 'HIT' | 'MISS' | 'BYPASS';
const VERSION_KEY = 'em:leaderboard:version';

/**
 * Cache-aside with a version counter: invalidation bumps the version, so a slow
 * reader that queried the database before a vote can only write to a dead key.
 */
export function createLeaderboardCache(redis: Redis, log: (msg: string) => void) {
  return {
    async read<T>(load: () => Promise<T>): Promise<{ status: CacheStatus; value: T }> {
      let key: string;
      try {
        // Bump v2 whenever the cached shape changes, so old entries are never read.
        key = `em:leaderboard:v2:${(await redis.get(VERSION_KEY)) ?? '0'}`;
        const hit = await redis.get(key);
        if (hit) {
          log('cache HIT leaderboard');
          return { status: 'HIT', value: JSON.parse(hit) as T };
        }
      } catch {
        log('cache BYPASS leaderboard (redis unavailable)');
        return { status: 'BYPASS', value: await load() };
      }
      log('cache MISS leaderboard');
      const value = await load();
      await redis.set(key, JSON.stringify(value), 'EX', LEADERBOARD_TTL).catch(() => undefined);
      return { status: 'MISS', value };
    },
    async invalidate() {
      try {
        await redis.incr(VERSION_KEY);
      } catch {
        log('cache invalidation skipped (redis unavailable); entry expires with its TTL');
      }
    },
  };
}
export type LeaderboardCache = ReturnType<typeof createLeaderboardCache>;
