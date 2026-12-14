import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Roles, type AuthUser } from '../common/auth.decorators';
import { CheckCallDto, CreateDispatchDto, DispatchQueryDto, UpdateDispatchStatusDto } from './dispatches.dto';
import { DispatchesService } from './dispatches.service';

@ApiTags('Dispatches')
@ApiBearerAuth()
@Controller('dispatches')
export class DispatchesController {
  constructor(private readonly dispatches: DispatchesService) {}

  @Get()
  list(@Query() query: DispatchQueryDto) {
    return this.dispatches.list(query);
  }

  /** Dispatch detail with vehicles, timeline and simulated tracking. */
  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.dispatches.get(id);
  }

  /** Assign ready vehicles to an available driver (queues notifications and invoice generation). */
  @Roles('DISPATCHER')
  @Post()
  create(@Body() dto: CreateDispatchDto, @CurrentUser() user: AuthUser) {
    return this.dispatches.create(dto, user);
  }

  /** Scheduled → In transit → Delivered, or Scheduled → Cancelled. */
  @Roles('DISPATCHER')
  @Patch(':id/status')
  updateStatus(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateDispatchStatusDto, @CurrentUser() user: AuthUser) {
    return this.dispatches.updateStatus(id, dto, user);
  }

  @Roles('DISPATCHER')
  @Post(':id/check-calls')
  checkCall(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CheckCallDto, @CurrentUser() user: AuthUser) {
    return this.dispatches.checkCall(id, dto, user);
  }
}
