import { Controller, Get, HttpException, HttpStatus } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../common/auth.decorators';
import { PrismaService } from '../prisma/prisma.service';
import { CacheService } from '../redis/redis.module';

async function check(fn: () => Promise<unknown>): Promise<{ status: 'up' | 'down'; latencyMs: number; error?: string }> {
  const started = Date.now();
  try {
    await Promise.race([fn(), new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 2_000))]);
    return { status: 'up', latencyMs: Date.now() - started };
  } catch (err) {
    return { status: 'down', latencyMs: Date.now() - started, error: (err as Error).message };
  }
}

@ApiTags('Health')
@Public()
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
  ) {}

  /** Liveness: the process is up and serving requests. */
  @Get()
  live() {
    return { status: 'ok', service: 'api', uptimeSeconds: Math.round(process.uptime()), timestamp: new Date().toISOString() };
  }

  /** Readiness: PostgreSQL and Redis are reachable. Returns 503 otherwise. */
  @Get('ready')
  async ready() {
    const [database, redis] = await Promise.all([check(() => this.prisma.$queryRaw`SELECT 1`), check(() => this.cache.ping())]);
    const body = { status: database.status === 'up' && redis.status === 'up' ? 'ready' : 'degraded', checks: { database, redis } };
    if (body.status !== 'ready') throw new HttpException(body, HttpStatus.SERVICE_UNAVAILABLE);
    return body;
  }
}
