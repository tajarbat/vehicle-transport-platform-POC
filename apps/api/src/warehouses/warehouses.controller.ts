import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { WarehousesService } from './warehouses.service';

@ApiTags('Warehouses')
@ApiBearerAuth()
@Controller('warehouses')
export class WarehousesController {
  constructor(private readonly warehouses: WarehousesService) {}

  /** Terminals with capacity and occupancy by zone. */
  @Get()
  list() {
    return this.warehouses.list();
  }

  /** Yard map for one terminal. */
  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.warehouses.get(id);
  }

  /** Free parking slots, for intake and relocation forms. */
  @Get(':id/available-locations')
  available(@Param('id', ParseUUIDPipe) id: string) {
    return this.warehouses.availableLocations(id);
  }
}
