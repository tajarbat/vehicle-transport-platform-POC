import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Roles, type AuthUser } from '../common/auth.decorators';
import { CreateVehicleDto, ReceiveVehicleDto, RelocateVehicleDto, UpdateStatusDto, VehicleQueryDto } from './vehicles.dto';
import { VehiclesService } from './vehicles.service';

@ApiTags('Vehicles')
@ApiBearerAuth()
@Controller('vehicles')
export class VehiclesController {
  constructor(private readonly vehicles: VehiclesService) {}

  /** Searchable, filterable, paginated inventory. */
  @Get()
  list(@Query() query: VehicleQueryDto) {
    return this.vehicles.list(query);
  }

  /** Decode a VIN (make, model year, check digit) and check for duplicates. */
  @Get('vin/:vin')
  checkVin(@Param('vin') vin: string) {
    return this.vehicles.checkVin(vin);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.vehicles.get(id);
  }

  /** Register a vehicle (intake). Arrived vehicles are assigned a yard slot immediately. */
  @Roles('WAREHOUSE_MANAGER')
  @Post()
  create(@Body() dto: CreateVehicleDto, @CurrentUser() user: AuthUser) {
    return this.vehicles.create(dto, user);
  }

  /** Receive a pre-alerted (Expected) vehicle at a terminal. */
  @Roles('WAREHOUSE_MANAGER')
  @Post(':id/receive')
  receive(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ReceiveVehicleDto, @CurrentUser() user: AuthUser) {
    return this.vehicles.receive(id, dto, user);
  }

  /** Manual lifecycle change (validated against the status graph and role permissions). */
  @Roles('WAREHOUSE_MANAGER')
  @Patch(':id/status')
  updateStatus(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateStatusDto, @CurrentUser() user: AuthUser) {
    return this.vehicles.updateStatus(id, dto, user);
  }

  /** Move a vehicle to another free slot in the same terminal. */
  @Roles('WAREHOUSE_MANAGER')
  @Patch(':id/location')
  relocate(@Param('id', ParseUUIDPipe) id: string, @Body() dto: RelocateVehicleDto, @CurrentUser() user: AuthUser) {
    return this.vehicles.relocate(id, dto, user);
  }
}
