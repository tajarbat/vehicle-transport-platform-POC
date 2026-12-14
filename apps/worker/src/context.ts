import type { Redis } from 'ioredis';
import type { PrismaClient } from '@vtp/database';

export interface WorkerContext {
  prisma: PrismaClient;
  redis: Redis;
  log: Logger;
  /** Probability (0–1) of a simulated transient failure, to demonstrate retries. */
  simulateFailureRate: number;
}

export interface Logger {
  info(msg: string, meta?: Record<string, unknown>): void;
  warn(msg: string, meta?: Record<string, unknown>): void;
  error(msg: string, meta?: Record<string, unknown>): void;
}

export function createLogger(scope: string): Logger {
  const write = (level: string, msg: string, meta?: Record<string, unknown>) =>
    console.log(JSON.stringify({ time: new Date().toISOString(), level, scope, msg, ...meta }));
  return {
    info: (msg, meta) => write('info', msg, meta),
    warn: (msg, meta) => write('warn', msg, meta),
    error: (msg, meta) => write('error', msg, meta),
  };
}

/** Invalidates API read caches after background writes (shared version counter). */
export async function invalidateDashboards(ctx: WorkerContext): Promise<void> {
  await ctx.redis.incr('cache:v:dashboard').catch(() => undefined);
}

export class TransientError extends Error {}

export function maybeFail(ctx: WorkerContext, label: string): void {
  if (ctx.simulateFailureRate > 0 && Math.random() < ctx.simulateFailureRate) {
    throw new TransientError(`Simulated transient failure in ${label} (notification gateway timeout)`);
  }
}
