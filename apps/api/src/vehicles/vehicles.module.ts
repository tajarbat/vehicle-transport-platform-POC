import { Module } from '@nestjs/common';
import { OrdersModule } from '../orders/orders.module';
import { WarehousesModule } from '../warehouses/warehouses.module';
import { VehicleStatusService } from './vehicle-status.service';
import { VehiclesController } from './vehicles.controller';
import { VehiclesService } from './vehicles.service';

@Module({
  imports: [OrdersModule, WarehousesModule],
  controllers: [VehiclesController],
  providers: [VehiclesService, VehicleStatusService],
  exports: [VehicleStatusService],
})
export class VehiclesModule {}
