import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { formatDocumentNumber, nextSequence, type Prisma } from '@vtp/database';
import {
  DISPATCH_STATUSES,
  DISPATCH_STATUS_LABELS,
  DISPATCH_TRANSITIONS,
  estimateRoadKm,
  estimateTransitHours,
  type DispatchStatus,
  type VehicleStatusChangedJob,
} from '@vtp/shared';
import { ActivityService } from '../activity/activity.service';
import type { AuthUser } from '../common/auth.decorators';
import { csvEnum, pageArgs, paginated } from '../common/pagination.dto';
import { PrismaService } from '../prisma/prisma.service';
import { QueueService } from '../queue/queue.service';
import { VehicleStatusService } from '../vehicles/vehicle-status.service';
import type { CheckCallDto, CreateDispatchDto, DispatchQueryDto, UpdateDispatchStatusDto } from './dispatches.dto';
import { computeTracking } from './tracking';

const HOUR = 3_600_000;

@Injectable()
export class DispatchesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly statuses: VehicleStatusService,
    private readonly activity: ActivityService,
    private readonly queue: QueueService,
  ) {}

  async list(query: DispatchQueryDto) {
    const statuses = csvEnum(query.status, DISPATCH_STATUSES);
    const where: Prisma.DispatchWhereInput = {
      ...(statuses ? { status: { in: statuses } } : {}),
      ...(query.driverId ? { driverId: query.driverId } : {}),
      ...(query.search
        ? {
            OR: [
              { dispatchNumber: { contains: query.search, mode: 'insensitive' } },
              { destinationCity: { contains: query.search, mode: 'insensitive' } },
              { transportOrder: { orderNumber: { contains: query.search, mode: 'insensitive' } } },
              { transportOrder: { customer: { name: { contains: query.search, mode: 'insensitive' } } } },
              { driver: { lastName: { contains: query.search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.dispatch.findMany({
        where,
        orderBy: [{ scheduledAt: query.sortOrder }],
        include: {
          driver: { select: { id: true, firstName: true, lastName: true, truckUnit: true, trailerType: true } },
          transportOrder: { select: { id: true, orderNumber: true, customer: { select: { name: true } } } },
          _count: { select: { vehicles: true } },
        },
        ...pageArgs(query),
      }),
      this.prisma.dispatch.count({ where }),
    ]);
    return paginated(rows.map((d) => ({ ...d, tracking: computeTracking(d) })), total, query);
  }

  async get(id: string) {
    const dispatch = await this.prisma.dispatch.findUnique({
      where: { id },
      include: {
        driver: true,
        transportOrder: { include: { customer: true, invoice: { select: { id: true, invoiceNumber: true, status: true, totalCents: true } } } },
        createdBy: { select: { firstName: true, lastName: true } },
        vehicles: {
          include: {
            vehicle: {
              select: { id: true, stockNumber: true, vin: true, make: true, model: true, year: true, color: true, status: true, conditionSummary: true },
            },
          },
        },
        activities: { orderBy: { createdAt: 'asc' }, include: { user: { select: { firstName: true, lastName: true } } } },
      },
    });
    if (!dispatch) throw new NotFoundException('Dispatch not found');
    return { ...dispatch, tracking: computeTracking(dispatch), allowedTransitions: DISPATCH_TRANSITIONS[dispatch.status] };
  }

  /** Assign ready vehicles from one transport order to an available driver. */
  async create(dto: CreateDispatchDto, user: AuthUser) {
    const events: VehicleStatusChangedJob[] = [];
    const { dispatchId, orderId, needsInvoice } = await this.prisma.$transaction(async (tx) => {
      const order = await tx.transportOrder.findUnique({ where: { id: dto.transportOrderId }, include: { invoice: { select: { id: true } } } });
      if (!order) throw new NotFoundException('Transport order not found');
      if (order.status === 'CANCELLED' || order.status === 'COMPLETED') throw new BadRequestException(`Order ${order.orderNumber} is closed`);

      const driver = await tx.driver.findUnique({ where: { id: dto.driverId } });
      if (!driver) throw new NotFoundException('Driver not found');
      if (driver.status !== 'AVAILABLE') throw new ConflictException(`${driver.firstName} ${driver.lastName} is not available`);
      if (dto.vehicleIds.length > driver.capacity) {
        throw new BadRequestException(`Trailer capacity exceeded: ${driver.trailerType} carries ${driver.capacity} vehicles`);
      }

      const vehicles = await tx.vehicle.findMany({ where: { id: { in: dto.vehicleIds } }, include: { warehouse: true } });
      if (vehicles.length !== dto.vehicleIds.length) throw new BadRequestException('One or more vehicles were not found');
      for (const v of vehicles) {
        if (v.transportOrderId !== order.id) throw new BadRequestException(`${v.stockNumber} does not belong to ${order.orderNumber}`);
        if (v.status !== 'READY_FOR_DISPATCH') throw new BadRequestException(`${v.stockNumber} is not ready for dispatch`);
      }
      const warehouse = vehicles[0]?.warehouse;
      if (!warehouse || vehicles.some((v) => v.warehouseId !== warehouse.id)) {
        throw new BadRequestException('All vehicles in a load must be picked up from the same terminal');
      }

      const scheduledAt = new Date(dto.scheduledAt);
      const destinationCity = dto.destinationCity ?? order.deliveryCity;
      const distanceKm = estimateRoadKm(warehouse.city, destinationCity);
      const year = new Date().getFullYear();
      const dispatch = await tx.dispatch.create({
        data: {
          dispatchNumber: formatDocumentNumber('DSP', await nextSequence(tx, `dispatch:${year}`), year),
          driverId: driver.id,
          transportOrderId: order.id,
          status: 'SCHEDULED',
          originName: warehouse.name,
          originAddress: `${warehouse.address}, ${warehouse.city}, ${warehouse.province} ${warehouse.postalCode}`,
          originCity: warehouse.city,
          originProvince: warehouse.province,
          destinationAddress: dto.destinationAddress ?? order.deliveryAddress,
          destinationCity,
          destinationProvince: dto.destinationProvince ?? order.deliveryProvince,
          distanceKm,
          scheduledAt,
          estimatedArrivalAt: new Date(scheduledAt.getTime() + estimateTransitHours(distanceKm) * HOUR),
          notes: dto.notes ?? null,
          createdById: user.id,
          vehicles: { create: vehicles.map((v) => ({ vehicleId: v.id })) },
        },
      });
      const driverName = `${driver.firstName} ${driver.lastName}`;
      for (const v of vehicles) {
        await this.statuses.transition(
          tx,
          v,
          'ASSIGNED_TO_DRIVER',
          { userId: user.id, message: `Assigned to ${driverName} on ${dispatch.dispatchNumber}`, metadata: { dispatchId: dispatch.id } },
          events,
        );
      }
      await tx.driver.update({ where: { id: driver.id }, data: { status: 'ASSIGNED' } });
      if (order.status === 'BOOKED') await tx.transportOrder.update({ where: { id: order.id }, data: { status: 'IN_PROGRESS' } });
      await this.activity.log(tx, {
        action: 'DISPATCH_CREATED',
        entityType: 'DISPATCH',
        entityId: dispatch.id,
        dispatchId: dispatch.id,
        transportOrderId: order.id,
        userId: user.id,
        message: `${dispatch.dispatchNumber} created — ${vehicles.length} vehicle${vehicles.length > 1 ? 's' : ''} assigned to ${driverName} (unit ${driver.truckUnit}), pickup ${scheduledAt.toLocaleString('en-CA', { timeZone: 'America/Toronto' })}`,
      });
      return { dispatchId: dispatch.id, orderId: order.id, needsInvoice: !order.invoice };
    });

    await this.statuses.publish(events);
    await this.queue.dispatchAssigned({ dispatchId, actorUserId: user.id });
    if (needsInvoice) await this.queue.generateInvoice({ transportOrderId: orderId, requestedByUserId: user.id, reason: 'DISPATCH_CREATED' });
    return this.get(dispatchId);
  }

  async updateStatus(id: string, dto: UpdateDispatchStatusDto, user: AuthUser) {
    const events: VehicleStatusChangedJob[] = [];
    let fromStatus: DispatchStatus = 'SCHEDULED';
    await this.prisma.$transaction(async (tx) => {
      const dispatch = await tx.dispatch.findUnique({
        where: { id },
        include: { driver: true, vehicles: { include: { vehicle: { include: { location: true } } } } },
      });
      if (!dispatch) throw new NotFoundException('Dispatch not found');
      fromStatus = dispatch.status;
      if (!DISPATCH_TRANSITIONS[dispatch.status].includes(dto.status)) {
        throw new BadRequestException(`Cannot move dispatch from ${DISPATCH_STATUS_LABELS[dispatch.status]} to ${DISPATCH_STATUS_LABELS[dto.status]}`);
      }
      const updated = await tx.dispatch.updateMany({ where: { id, status: dispatch.status }, data: this.dispatchData(dto.status, dispatch.distanceKm) });
      if (updated.count !== 1) throw new ConflictException('Dispatch was updated by someone else. Refresh and try again.');

      const vehicles = dispatch.vehicles.map((dv) => dv.vehicle);
      const suffix = dto.note ? ` — ${dto.note}` : '';
      if (dto.status === 'IN_TRANSIT') {
        for (const v of vehicles) {
          await this.statuses.transition(
            tx,
            v,
            'DISPATCHED',
            {
              userId: user.id,
              message: `Loaded on unit ${dispatch.driver.truckUnit} and departed ${dispatch.originName}${v.location ? ` (slot ${v.location.code} released)` : ''}`,
              data: { locationId: null, warehouseId: null },
            },
            events,
          );
        }
        await tx.driver.update({ where: { id: dispatch.driverId }, data: { status: 'ON_TRIP' } });
      } else if (dto.status === 'DELIVERED') {
        const now = new Date();
        for (const v of vehicles) {
          await this.statuses.transition(
            tx,
            v,
            'DELIVERED',
            { userId: user.id, message: `Delivered to ${dispatch.destinationCity}, ${dispatch.destinationProvince}${suffix}`, data: { deliveredAt: now } },
            events,
          );
        }
        await tx.driver.update({ where: { id: dispatch.driverId }, data: { status: 'AVAILABLE' } });
        const open = await tx.vehicle.count({ where: { transportOrderId: dispatch.transportOrderId, status: { not: 'DELIVERED' } } });
        if (open === 0) await tx.transportOrder.update({ where: { id: dispatch.transportOrderId }, data: { status: 'COMPLETED' } });
      } else {
        for (const v of vehicles) {
          await this.statuses.transition(
            tx,
            v,
            'READY_FOR_DISPATCH',
            { userId: user.id, message: `Unassigned — ${dispatch.dispatchNumber} cancelled${suffix}` },
            events,
          );
        }
        await tx.driver.update({ where: { id: dispatch.driverId }, data: { status: 'AVAILABLE' } });
        const active = await tx.dispatch.count({
          where: { transportOrderId: dispatch.transportOrderId, status: { in: ['SCHEDULED', 'IN_TRANSIT', 'DELIVERED'] } },
        });
        if (active === 0) await tx.transportOrder.update({ where: { id: dispatch.transportOrderId }, data: { status: 'BOOKED' } });
      }

      const messages: Record<string, string> = {
        IN_TRANSIT: `Departed ${dispatch.originName} for ${dispatch.destinationCity}, ${dispatch.destinationProvince}`,
        DELIVERED: `Delivered to ${dispatch.destinationAddress}, ${dispatch.destinationCity} — POD captured`,
        CANCELLED: 'Dispatch cancelled; vehicles returned to the ready queue',
      };
      await this.activity.log(tx, {
        action: `DISPATCH_${dto.status === 'IN_TRANSIT' ? 'DEPARTED' : dto.status}`,
        entityType: 'DISPATCH',
        entityId: id,
        dispatchId: id,
        transportOrderId: dispatch.transportOrderId,
        userId: user.id,
        fromStatus: dispatch.status,
        toStatus: dto.status,
        message: `${messages[dto.status]}${dto.status === 'DELIVERED' ? '' : suffix}`,
      });
    });

    await this.statuses.publish(events);
    await this.queue.dispatchStatusChanged({ dispatchId: id, fromStatus, toStatus: dto.status, actorUserId: user.id });
    return this.get(id);
  }

  /** Log a simulated driver check call using the interpolated route position. */
  async checkCall(id: string, dto: CheckCallDto, user: AuthUser) {
    const dispatch = await this.prisma.dispatch.findUnique({ where: { id } });
    if (!dispatch) throw new NotFoundException('Dispatch not found');
    if (dispatch.status !== 'IN_TRANSIT') throw new BadRequestException('Check calls can only be logged for loads in transit');
    const tracking = computeTracking(dispatch);
    await this.activity.log(this.prisma, {
      action: 'DISPATCH_CHECK_CALL',
      entityType: 'DISPATCH',
      entityId: id,
      dispatchId: id,
      transportOrderId: dispatch.transportOrderId,
      userId: user.id,
      message: `Driver check-in near ${tracking.nearestCity ?? 'route'} — ${Math.round(tracking.progress * 100)}% complete${dto.note ? `. ${dto.note}` : ''}`,
      metadata: tracking.position ? { lat: tracking.position.lat, lng: tracking.position.lng } : undefined,
    });
    return this.get(id);
  }

  private dispatchData(status: DispatchStatus, distanceKm: number): Prisma.DispatchUpdateManyMutationInput {
    const now = new Date();
    if (status === 'IN_TRANSIT') return { status, departedAt: now, estimatedArrivalAt: new Date(now.getTime() + estimateTransitHours(distanceKm) * HOUR) };
    if (status === 'DELIVERED') return { status, deliveredAt: now };
    return { status, cancelledAt: now };
  }
}
