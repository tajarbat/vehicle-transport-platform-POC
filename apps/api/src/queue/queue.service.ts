import { Inject, Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { Queue, type JobType } from 'bullmq';
import {
  DEFAULT_JOB_OPTIONS,
  JOBS,
  QUEUES,
  type DispatchAssignedJob,
  type DispatchStatusChangedJob,
  type GenerateInvoiceJob,
  type QueueName,
  type VehicleStatusChangedJob,
} from '@vtp/shared';
import { APP_CONFIG, type AppConfig } from '../config/app-config';
import { CacheService } from '../redis/redis.module';

/**
 * Producer side of the background-job pipeline. Jobs are enqueued only after the
 * originating database transaction commits; a Redis outage never fails the request.
 */
@Injectable()
export class QueueService implements OnModuleDestroy {
  private readonly logger = new Logger(QueueService.name);
  private readonly queues: Record<QueueName, Queue>;

  constructor(
    @Inject(APP_CONFIG) config: AppConfig,
    private readonly cache: CacheService,
  ) {
    const url = new URL(config.redisUrl);
    const connection = {
      host: url.hostname,
      port: Number(url.port || 6379),
      password: url.password ? decodeURIComponent(url.password) : undefined,
      enableOfflineQueue: false,
      maxRetriesPerRequest: 2,
    };
    this.queues = {
      [QUEUES.NOTIFICATIONS]: new Queue(QUEUES.NOTIFICATIONS, { connection, defaultJobOptions: DEFAULT_JOB_OPTIONS }),
      [QUEUES.INVOICES]: new Queue(QUEUES.INVOICES, { connection, defaultJobOptions: DEFAULT_JOB_OPTIONS }),
    };
    for (const queue of Object.values(this.queues)) {
      queue.on('error', (err) => this.logger.warn(`Queue ${queue.name} error: ${err.message}`));
    }
  }

  async vehicleStatusChanged(events: VehicleStatusChangedJob[]): Promise<void> {
    await Promise.all(events.map((e) => this.add(QUEUES.NOTIFICATIONS, JOBS.VEHICLE_STATUS_CHANGED, e)));
    await this.cache.invalidate('dashboard');
  }

  async dispatchAssigned(payload: DispatchAssignedJob): Promise<void> {
    await this.add(QUEUES.NOTIFICATIONS, JOBS.DISPATCH_ASSIGNED, payload);
  }

  async dispatchStatusChanged(payload: DispatchStatusChangedJob): Promise<void> {
    await this.add(QUEUES.NOTIFICATIONS, JOBS.DISPATCH_STATUS_CHANGED, payload);
  }

  async generateInvoice(payload: GenerateInvoiceJob): Promise<string | undefined> {
    return this.add(QUEUES.INVOICES, JOBS.GENERATE_INVOICE, payload);
  }

  async stats() {
    const types: JobType[] = ['completed', 'failed', 'active', 'waiting', 'delayed'];
    return Promise.all(
      Object.values(this.queues).map(async (queue) => {
        const [counts, jobs] = await Promise.all([queue.getJobCounts(...types), queue.getJobs(types, 0, 14, false)]);
        const recent = await Promise.all(
          jobs.map(async (job) => ({
            id: job.id,
            name: job.name,
            state: await job.getState(),
            attemptsMade: job.attemptsMade,
            failedReason: job.failedReason || null,
            timestamp: job.timestamp,
            finishedOn: job.finishedOn ?? null,
            data: job.data as unknown,
          })),
        );
        recent.sort((a, b) => b.timestamp - a.timestamp);
        return { name: queue.name, counts, recent };
      }),
    );
  }

  async retryFailed(name: string): Promise<number> {
    const queue = this.queues[name as QueueName];
    if (!queue) return 0;
    const failed = await queue.getFailed(0, 100);
    await Promise.all(failed.map((job) => job.retry()));
    return failed.length;
  }

  private async add(queue: QueueName, name: string, data: object): Promise<string | undefined> {
    try {
      const job = await this.queues[queue].add(name, data);
      return job.id;
    } catch (err) {
      this.logger.error(`Failed to enqueue ${queue}/${name}: ${(err as Error).message}`);
      return undefined;
    }
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.all(Object.values(this.queues).map((q) => q.close()));
  }
}
