/**
 * Container health probe: healthy when the worker refreshed its Redis heartbeat
 * within the last 60 seconds.
 */
import { Redis } from 'ioredis';

const redis = new Redis(process.env.REDIS_URL ?? 'redis://redis:6379', { maxRetriesPerRequest: 1, connectTimeout: 3_000 });

redis
  .get('worker:heartbeat')
  .then((value) => {
    const age = value ? Date.now() - Number(value) : Number.POSITIVE_INFINITY;
    process.exitCode = age < 60_000 ? 0 : 1;
  })
  .catch(() => {
    process.exitCode = 1;
  })
  .finally(() => redis.disconnect());
