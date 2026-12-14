import { Queue, Worker, type Job } from 'bullmq';
import { Redis } from 'ioredis';
import { PrismaClient } from '@vtp/database';
import { JOBS, QUEUES } from '@vtp/shared';
import { createLogger, type WorkerContext } from './context';
import { processInvoice } from './processors/invoices';
import { processNotification } from './processors/notifications';

export const HEARTBEAT_KEY = 'worker:heartbeat';

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable ${name}`);
  return value;
}

async function main() {
  const log = createLogger('worker');
  const redisUrl = required('REDIS_URL');
  required('DATABASE_URL');
  const concurrency = Number(process.env.WORKER_CONCURRENCY ?? 5);

  // BullMQ workers need blocking connections without a per-request retry limit.
  const connection = new Redis(redisUrl, { maxRetriesPerRequest: null });
  const redis = new Redis(redisUrl, { maxRetriesPerRequest: 2 });
  const prisma = new PrismaClient();
  await prisma.$connect();

  const ctx: WorkerContext = {
    prisma,
    redis,
    log,
    simulateFailureRate: Math.min(1, Math.max(0, Number(process.env.WORKER_SIMULATE_FAILURE_RATE ?? 0))),
  };

  const handlers: Record<string, (job: Job) => Promise<unknown>> = {
    [QUEUES.NOTIFICATIONS]: (job) => processNotification(ctx, job),
    [QUEUES.INVOICES]: (job) => processInvoice(ctx, job),
  };

  const workers = Object.entries(handlers).map(([queueName, handler]) => {
    const worker = new Worker(queueName, handler, { connection, concurrency, autorun: true });
    worker.on('completed', (job, result) =>
      log.info('Job completed', { queue: queueName, job: job.name, id: job.id, attempts: job.attemptsMade, result: result as unknown }),
    );
    worker.on('failed', (job, err) => {
      if (!job) return;
      const final = job.attemptsMade >= (job.opts.attempts ?? 1);
      log[final ? 'error' : 'warn'](final ? 'Job failed permanently' : 'Job failed, will retry', {
        queue: queueName,
        job: job.name,
        id: job.id,
        attempt: job.attemptsMade,
        error: err.message,
      });
      if (final) {
        // Dead-letter handling: surface the failure to administrators in-app.
        prisma.notification
          .create({
            data: {
              type: 'SYSTEM',
              targetRole: 'ADMIN',
              title: `Background job failed: ${job.name}`,
              body: `${queueName} job ${job.id} failed after ${job.attemptsMade} attempts — ${err.message}`,
              link: '/admin/system',
            },
          })
          .catch((e: unknown) => log.error('Could not record failure notification', { error: (e as Error).message }));
      }
    });
    worker.on('error', (err) => log.error('Worker error', { queue: queueName, error: err.message }));
    return worker;
  });

  // Repeatable job: hourly sweep for overdue invoices (and once at startup).
  const invoiceQueue = new Queue(QUEUES.INVOICES, { connection });
  await invoiceQueue.upsertJobScheduler('overdue-sweep', { every: 60 * 60 * 1000, immediately: true }, { name: JOBS.MARK_OVERDUE_INVOICES });

  // Heartbeat used by the container health check.
  const beat = () => redis.set(HEARTBEAT_KEY, String(Date.now()), 'EX', 120).catch(() => undefined);
  await beat();
  const heartbeat = setInterval(beat, 15_000);

  log.info('Worker started', { queues: Object.keys(handlers), concurrency, simulateFailureRate: ctx.simulateFailureRate });

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    log.info('Shutting down gracefully', { signal });
    clearInterval(heartbeat);
    const timer = setTimeout(() => {
      log.error('Forced exit after shutdown timeout');
      process.exit(1);
    }, 25_000);
    // Let in-flight jobs finish; unfinished jobs stay in Redis and resume on restart.
    await Promise.allSettled(workers.map((w) => w.close()));
    await Promise.allSettled([invoiceQueue.close(), prisma.$disconnect()]);
    await Promise.allSettled([connection.quit(), redis.quit()]);
    clearTimeout(timer);
    log.info('Worker stopped');
    process.exit(0);
  };
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

main().catch((err: unknown) => {
  console.error('Worker failed to start', err);
  process.exit(1);
});
