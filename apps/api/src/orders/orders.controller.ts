import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Roles, type AuthUser } from '../common/auth.decorators';
import { CreateOrderDto, OrderQueryDto, QuoteQueryDto } from './orders.dto';
import { OrdersService } from './orders.service';

@ApiTags('Transport orders')
@ApiBearerAuth()
@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get()
  list(@Query() query: OrderQueryDto) {
    return this.orders.list(query);
  }

  /** Price estimate for a route (distance-based line-haul rate per vehicle). */
  @Get('quote')
  quote(@Query() query: QuoteQueryDto) {
    return this.orders.quote(query.pickupCity, query.deliveryCity, query.serviceType, query.vehicles);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.orders.get(id);
  }

  @Roles('WAREHOUSE_MANAGER', 'DISPATCHER')
  @Post()
  create(@Body() dto: CreateOrderDto, @CurrentUser() user: AuthUser) {
    return this.orders.create(dto, user.id);
  }
}
