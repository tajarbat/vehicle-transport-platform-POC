import { Controller, Get, Module } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { ActivityModule } from './activity/activity.module';
import { AuthModule } from './auth/auth.module';
import { Public } from './common/auth.decorators';
import { ConfigModule } from './config/config.module';
import { CustomersModule } from './customers/customers.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { DispatchesModule } from './dispatches/dispatches.module';
import { DriversModule } from './drivers/drivers.module';
import { HealthController } from './health/health.controller';
import { InspectionsModule } from './inspections/inspections.module';
import { InvoicesModule } from './invoices/invoices.module';
import { NotificationsModule } from './notifications/notifications.module';
import { OrdersModule } from './orders/orders.module';
import { PrismaModule } from './prisma/prisma.module';
import { QueueModule } from './queue/queue.module';
import { RedisModule } from './redis/redis.module';
import { SystemController } from './system/system.controller';
import { UsersModule } from './users/users.module';
import { VehiclesModule } from './vehicles/vehicles.module';
import { WarehousesModule } from './warehouses/warehouses.module';

@ApiExcludeController()
@Public()
@Controller()
class RootController {
  @Get()
  index() {
    return { service: 'VTP API', docs: '/api/docs', health: '/api/health', ready: '/api/health/ready' };
  }
}

@Module({
  imports: [
    ConfigModule,
    PrismaModule,
    RedisModule,
    QueueModule,
    ActivityModule,
    AuthModule,
    UsersModule,
    WarehousesModule,
    OrdersModule,
    CustomersModule,
    VehiclesModule,
    InspectionsModule,
    DriversModule,
    DispatchesModule,
    InvoicesModule,
    DashboardModule,
    NotificationsModule,
  ],
  controllers: [RootController, HealthController, SystemController],
})
export class AppModule {}
