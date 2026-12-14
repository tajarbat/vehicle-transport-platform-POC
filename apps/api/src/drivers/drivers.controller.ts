import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Roles, type AuthUser } from '../common/auth.decorators';
import { DriverQueryDto, UpdateDriverStatusDto } from './drivers.dto';
import { DriversService } from './drivers.service';

@ApiTags('Drivers')
@ApiBearerAuth()
@Roles('DISPATCHER', 'WAREHOUSE_MANAGER')
@Controller('drivers')
export class DriversController {
  constructor(private readonly drivers: DriversService) {}

  @Get()
  list(@Query() query: DriverQueryDto) {
    return this.drivers.list(query);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.drivers.get(id);
  }

  @Roles('DISPATCHER')
  @Patch(':id/status')
  updateStatus(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateDriverStatusDto, @CurrentUser() user: AuthUser) {
    return this.drivers.updateStatus(id, dto, user);
  }
}
