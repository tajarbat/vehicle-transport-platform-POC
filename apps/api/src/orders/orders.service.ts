import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { formatDocumentNumber, nextSequence, type Prisma } from '@vtp/database';
import { ORDER_STATUSES, estimateRoadKm, vehicleRateCents, type ServiceType } from '@vtp/shared';
import { ActivityService } from '../activity/activity.service';
import { csvEnum, pageArgs, paginated, sortArg } from '../common/pagination.dto';
import { PrismaService } from '../prisma/prisma.service';
import type { CreateOrderDto, OrderQueryDto } from './orders.dto';

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityService,
  ) {}

  quote(pickupCity: string, deliveryCity: string, serviceType: ServiceType, vehicles = 1) {
    const distanceKm = estimateRoadKm(pickupCity, deliveryCity);
    const ratePerVehicleCents = vehicleRateCents(serviceType, distanceKm);
    return { distanceKm, ratePerVehicleCents, estimatedSubtotalCents: ratePerVehicleCents * Math.max(1, vehicles) };
  }

  async list(query: OrderQueryDto) {
    const statuses = csvEnum(query.status, ORDER_STATUSES);
    const where: Prisma.TransportOrderWhereInput = {
      ...(statuses ? { status: { in: statuses } } : {}),
      ...(query.customerId ? { customerId: query.customerId } : {}),
      ...(query.uninvoiced ? { invoice: { is: null } } : {}),
      ...(query.search
        ? {
            OR: [
              { orderNumber: { contains: query.search, mode: 'insensitive' } },
              { customerReference: { contains: query.search, mode: 'insensitive' } },
              { customer: { name: { contains: query.search, mode: 'insensitive' } } },
              { pickupCity: { contains: query.search, mode: 'insensitive' } },
              { deliveryCity: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const sortBy = sortArg(query.sortBy, ['createdAt', 'orderNumber', 'status', 'distanceKm'] as const, 'createdAt');
    const [rows, total] = await Promise.all([
      this.prisma.transportOrder.findMany({
        where,
        orderBy: { [sortBy]: query.sortOrder },
        include: {
          customer: { select: { id: true, name: true, code: true, type: true } },
          invoice: { select: { id: true, invoiceNumber: true, status: true, totalCents: true, paidCents: true } },
          vehicles: { select: { status: true } },
          _count: { select: { dispatches: true } },
        },
        ...pageArgs(query),
      }),
      this.prisma.transportOrder.count({ where }),
    ]);
    const data = rows.map(({ vehicles, ...order }) => ({
      ...order,
      vehicleCount: vehicles.length,
      deliveredCount: vehicles.filter((v) => v.status === 'DELIVERED').length,
      readyCount: vehicles.filter((v) => v.status === 'READY_FOR_DISPATCH').length,
      estimatedValueCents: order.ratePerVehicleCents * vehicles.length,
    }));
    return paginated(data, total, query);
  }

  async get(id: string) {
    const order = await this.prisma.transportOrder.findUnique({
      where: { id },
      include: {
        customer: true,
        vehicles: {
          orderBy: { stockNumber: 'asc' },
          include: { warehouse: { select: { code: true, name: true } }, location: { select: { code: true } } },
        },
        dispatches: { orderBy: { createdAt: 'desc' }, include: { driver: true, _count: { select: { vehicles: true } } } },
        invoice: { include: { payments: { orderBy: { receivedAt: 'desc' } } } },
        activities: { orderBy: { createdAt: 'desc' }, take: 40, include: { user: { select: { firstName: true, lastName: true } } } },
      },
    });
    if (!order) throw new NotFoundException('Transport order not found');
    return order;
  }

  async create(dto: CreateOrderDto, userId: string) {
    return this.prisma.$transaction((tx) => this.createInTx(tx, dto, userId));
  }

  /** Creates an order inside an existing transaction (used by vehicle intake). */
  async createInTx(tx: Prisma.TransactionClient, dto: CreateOrderDto, userId: string) {
    const customer = await tx.customer.findUnique({ where: { id: dto.customerId } });
    if (!customer) throw new BadRequestException('Customer not found');
    const year = new Date().getFullYear();
    const { distanceKm, ratePerVehicleCents } = this.quote(dto.pickupCity, dto.deliveryCity, dto.serviceType);
    const order = await tx.transportOrder.create({
      data: {
        orderNumber: formatDocumentNumber('TO', await nextSequence(tx, `order:${year}`), year),
        customerId: dto.customerId,
        serviceType: dto.serviceType,
        pickupAddress: dto.pickupAddress,
        pickupCity: dto.pickupCity,
        pickupProvince: dto.pickupProvince,
        deliveryAddress: dto.deliveryAddress,
        deliveryCity: dto.deliveryCity,
        deliveryProvince: dto.deliveryProvince,
        distanceKm,
        ratePerVehicleCents,
        requestedPickupDate: dto.requestedPickupDate ? new Date(dto.requestedPickupDate) : null,
        requestedDeliveryDate: dto.requestedDeliveryDate ? new Date(dto.requestedDeliveryDate) : null,
        customerReference: dto.customerReference ?? null,
        notes: dto.notes ?? null,
      },
    });
    await this.activity.log(tx, {
      action: 'ORDER_CREATED',
      entityType: 'TRANSPORT_ORDER',
      entityId: order.id,
      transportOrderId: order.id,
      userId,
      message: `Transport order ${order.orderNumber} booked for ${customer.name} — ${order.pickupCity}, ${order.pickupProvince} → ${order.deliveryCity}, ${order.deliveryProvince}`,
    });
    return order;
  }
}
