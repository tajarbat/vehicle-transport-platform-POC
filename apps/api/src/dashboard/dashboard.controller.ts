import { Controller, Get, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Roles } from '../common/auth.decorators';
import { DashboardService } from './dashboard.service';

@ApiTags('Dashboards')
@ApiBearerAuth()
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Roles('WAREHOUSE_MANAGER')
  @Get('warehouse')
  @ApiQuery({ name: 'warehouseId', required: false })
  warehouse(@Query('warehouseId', new ParseUUIDPipe({ optional: true })) warehouseId?: string) {
    return this.dashboard.warehouse(warehouseId);
  }

  @Roles('DISPATCHER')
  @Get('dispatch')
  dispatch() {
    return this.dashboard.dispatch();
  }

  @Roles('FINANCE_MANAGER')
  @Get('finance')
  finance() {
    return this.dashboard.finance();
  }

  @Roles('ADMIN')
  @Get('admin')
  admin() {
    return this.dashboard.admin();
  }
}
