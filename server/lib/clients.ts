import { PrismaClient } from '@prisma/client';
import { Redis } from 'ioredis';

export const createDb = (url: string) => new PrismaClient({ datasourceUrl: url });

export function createRedis(url: string) {
  // Fail fast so requests fall back to PostgreSQL instead of queueing.
  const redis = new Redis(url, {
    enableOfflineQueue: false,
    maxRetriesPerRequest: 1,
    commandTimeout: 500,
    retryStrategy: (n) => Math.min(n * 200, 5000),
  });
  redis.on('error', () => undefined);
  return redis;
}
