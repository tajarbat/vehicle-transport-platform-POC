import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ActivityService } from './activity.service';
import { ActivityQueryDto } from './activity.dto';

@ApiTags('Activity log')
@ApiBearerAuth()
@Controller('activity')
export class ActivityController {
  constructor(private readonly activity: ActivityService) {}

  /** Audit trail across vehicles, inspections, dispatches, orders and invoices. */
  @Get()
  list(@Query() query: ActivityQueryDto) {
    return this.activity.list(query);
  }
}
