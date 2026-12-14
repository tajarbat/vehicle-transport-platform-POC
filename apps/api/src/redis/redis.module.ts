import { Global, Inject, Injectable, Logger, Module, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';
import { APP_CONFIG, type AppConfig } from '../config/app-config';

export const REDIS = Symbol('REDIS');

/**
 * Small read-through cache. Keys are namespaced by a version counter so a single
 * INCR invalidates every cached entry of a namespace (e.g. all dashboards).
 * The worker bumps the same counter after background writes.
 */
@Injectable()
export class CacheService {
  private readonly logger = new Logger(CacheService.name);

  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async wrap<T>(namespace: string, key: string, ttlSeconds: number, load: () => Promise<T>): Promise<T> {
    try {
      const version = (await this.redis.get(`cache:v:${namespace}`)) ?? '0';
      const fullKey = `cache:${namespace}:${version}:${key}`;
      const hit = await this.redis.get(fullKey);
      if (hit) return JSON.parse(hit) as T;
      const value = await load();
      await this.redis.set(fullKey, JSON.stringify(value), 'EX', ttlSeconds);
      return value;
    } catch (err) {
      this.logger.warn(`Cache unavailable, loading directly: ${(err as Error).message}`);
      return load();
    }
  }

  async invalidate(...namespaces: string[]): Promise<void> {
    try {
      await Promise.all(namespaces.map((ns) => this.redis.incr(`cache:v:${ns}`)));
    } catch (err) {
      this.logger.warn(`Cache invalidation failed: ${(err as Error).message}`);
    }
  }

  async ping(): Promise<boolean> {
    return (await this.redis.ping()) === 'PONG';
  }
}

@Injectable()
class RedisLifecycle implements OnModuleDestroy {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}
  async onModuleDestroy(): Promise<void> {
    await this.redis.quit();
  }
}

@Global()
@Module({
  providers: [
    {
      provide: REDIS,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) =>
        new Redis(config.redisUrl, { maxRetriesPerRequest: 2, enableOfflineQueue: false, lazyConnect: false }),
    },
    CacheService,
    RedisLifecycle,
  ],
  exports: [REDIS, CacheService],
})
export class RedisModule {}
