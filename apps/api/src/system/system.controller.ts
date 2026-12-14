import { Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Roles } from '../common/auth.decorators';
import { QueueService } from '../queue/queue.service';

@ApiTags('System')
@ApiBearerAuth()
@Roles('ADMIN')
@Controller('system')
export class SystemController {
  constructor(private readonly queue: QueueService) {}

  /** BullMQ queue counts and the most recent jobs. */
  @Get('queues')
  queues() {
    return this.queue.stats();
  }

  /** Re-run every failed job in a queue. */
  @Post('queues/:name/retry-failed')
  @HttpCode(200)
  async retry(@Param('name') name: string) {
    return { retried: await this.queue.retryFailed(name) };
  }
}
