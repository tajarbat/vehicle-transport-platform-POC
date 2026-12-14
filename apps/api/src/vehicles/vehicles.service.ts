import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { nextSequence, type Prisma } from '@vtp/database';
import {
  IN_YARD_STATUSES,
  MANUAL_STATUS_ROLES,
  VEHICLE_STATUSES,
  VEHICLE_STATUS_LABELS,
  VEHICLE_STATUS_TRANSITIONS,
  WORKFLOW_ONLY_STATUSES,
  decodeVin,
  type VehicleStatus,
  type VehicleStatusChangedJob,
} from '@vtp/shared';
import type { AuthUser } from '../common/auth.decorators';
import { csvEnum, pageArgs, paginated, sortArg } from '../common/pagination.dto';
import { ActivityService } from '../activity/activity.service';
import { OrdersService } from '../orders/orders.service';
import { PrismaService } from '../prisma/prisma.service';
import { WarehousesService } from '../warehouses/warehouses.service';
import type { CreateVehicleDto, ReceiveVehicleDto, RelocateVehicleDto, UpdateStatusDto, VehicleQueryDto } from './vehicles.dto';
import { VehicleStatusService } from './vehicle-status.service';

const INSPECTION_FILTER: Record<'PENDING' | 'IN_PROGRESS' | 'COMPLETED', VehicleStatus[]> = {
  PENDING: ['ARRIVED', 'AWAITING_INSPECTION'],
  IN_PROGRESS: ['INSPECTION_IN_PROGRESS'],
  COMPLETED: ['INSPECTION_COMPLETED', 'READY_FOR_DISPATCH', 'ASSIGNED_TO_DRIVER', 'DISPATCHED', 'DELIVERED'],
};

const SORTABLE = ['arrivedAt', 'createdAt', 'updatedAt', 'stockNumber', 'status', 'make', 'year'] as const;

export type InspectionState = 'NOT_ARRIVED' | 'PENDING' | 'IN_PROGRESS' | 'COMPLETED';

export function inspectionState(status: VehicleStatus): InspectionState {
  if (status === 'EXPECTED') return 'NOT_ARRIVED';
  if (INSPECTION_FILTER.PENDING.includes(status)) return 'PENDING';
  if (status === 'INSPECTION_IN_PROGRESS') return 'IN_PROGRESS';
  return 'COMPLETED';
}

@Injectable()
export class VehiclesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly statuses: VehicleStatusService,
    private readonly orders: OrdersService,
    private readonly warehouses: WarehousesService,
    private readonly activity: ActivityService,
  ) {}

  async list(query: VehicleQueryDto) {
    let statuses = csvEnum(query.status, VEHICLE_STATUSES);
    if (query.inspection) {
      const allowed = INSPECTION_FILTER[query.inspection];
      statuses = statuses ? statuses.filter((s) => allowed.includes(s)) : allowed;
    }
    if (query.inYard) {
      statuses = (statuses ?? [...IN_YARD_STATUSES]).filter((s) => IN_YARD_STATUSES.includes(s));
    }
    const search = query.search?.trim();
    const where: Prisma.VehicleWhereInput = {
      ...(statuses ? { status: { in: statuses } } : {}),
      ...(query.warehouseId ? { warehouseId: query.warehouseId } : {}),
      ...(query.transportOrderId ? { transportOrderId: query.transportOrderId } : {}),
      ...(query.customerId ? { transportOrder: { customerId: query.customerId } } : {}),
      ...(query.arrivedFrom || query.arrivedTo
        ? {
            arrivedAt: {
              ...(query.arrivedFrom ? { gte: new Date(query.arrivedFrom) } : {}),
              ...(query.arrivedTo ? { lte: new Date(query.arrivedTo) } : {}),
            },
          }
        : {}),
      ...(search
        ? {
            OR: [
              { vin: { contains: search, mode: 'insensitive' } },
              { stockNumber: { contains: search, mode: 'insensitive' } },
              { make: { contains: search, mode: 'insensitive' } },
              { model: { contains: search, mode: 'insensitive' } },
              { transportOrder: { orderNumber: { contains: search, mode: 'insensitive' } } },
              { transportOrder: { customer: { name: { contains: search, mode: 'insensitive' } } } },
            ],
          }
        : {}),
    };
    const key = sortArg(query.sortBy, SORTABLE, 'arrivedAt');
    const orderBy = (key === 'arrivedAt'
      ? { arrivedAt: { sort: query.sortOrder, nulls: 'last' } }
      : { [key]: query.sortOrder }) as Prisma.VehicleOrderByWithRelationInput;

    const [rows, total] = await Promise.all([
      this.prisma.vehicle.findMany({
        where,
        orderBy: [orderBy, { stockNumber: 'desc' }],
        include: {
          transportOrder: { select: { id: true, orderNumber: true, deliveryCity: true, deliveryProvince: true, customer: { select: { id: true, name: true } } } },
          warehouse: { select: { id: true, code: true, name: true } },
          location: { select: { id: true, code: true, zone: true } },
        },
        ...pageArgs(query),
      }),
      this.prisma.vehicle.count({ where }),
    ]);
    return paginated(rows.map((v) => ({ ...v, inspectionStatus: inspectionState(v.status) })), total, query);
  }

  async get(id: string) {
    const vehicle = await this.prisma.vehicle.findUnique({
      where: { id },
      include: {
        transportOrder: { include: { customer: true, invoice: { select: { id: true, invoiceNumber: true, status: true } } } },
        warehouse: true,
        location: true,
        inspections: {
          orderBy: { startedAt: 'desc' },
          include: { photos: { orderBy: { createdAt: 'asc' } }, inspector: { select: { id: true, firstName: true, lastName: true } } },
        },
        dispatches: {
          orderBy: { createdAt: 'desc' },
          include: { dispatch: { include: { driver: { select: { id: true, firstName: true, lastName: true, truckUnit: true, phone: true } } } } },
        },
        activities: {
          orderBy: { createdAt: 'desc' },
          include: { user: { select: { id: true, firstName: true, lastName: true, role: { select: { label: true } } } } },
        },
      },
    });
    if (!vehicle) throw new NotFoundException('Vehicle not found');
    return { ...vehicle, inspectionStatus: inspectionState(vehicle.status), allowedTransitions: this.allowedManualTransitions(vehicle.status) };
  }

  /** VIN decode + duplicate check for the intake form. */
  async checkVin(vin: string) {
    const upper = vin.trim().toUpperCase();
    const existing = await this.prisma.vehicle.findUnique({ where: { vin: upper }, select: { id: true, stockNumber: true, status: true } });
    return { vin: upper, ...decodeVin(upper), existing };
  }

  async create(dto: CreateVehicleDto, user: AuthUser) {
    if (!dto.transportOrderId && !dto.newOrder) throw new BadRequestException('Select a transport order or create a new one');
    if (await this.prisma.vehicle.findUnique({ where: { vin: dto.vin }, select: { id: true } })) {
      throw new ConflictException(`A vehicle with VIN ${dto.vin} is already registered`);
    }
    const events: VehicleStatusChangedJob[] = [];

    const result = await this.prisma.$transaction(async (tx) => {
      const order = dto.newOrder
        ? await this.orders.createInTx(tx, dto.newOrder, user.id)
        : await tx.transportOrder.findUnique({ where: { id: dto.transportOrderId } });
      if (!order) throw new BadRequestException('Transport order not found');
      if (order.status === 'COMPLETED' || order.status === 'CANCELLED') {
        throw new BadRequestException(`Transport order ${order.orderNumber} is ${order.status.toLowerCase()}`);
      }

      let warehouseName: string | null = null;
      let locationCode: string | null = null;
      if (dto.arrived) {
        const location = await this.warehouses.assertLocationAvailable(tx, dto.warehouseId as string, dto.locationId as string);
        locationCode = location.code;
        warehouseName = (await tx.warehouse.findUniqueOrThrow({ where: { id: location.warehouseId } })).name;
      }

      const stockNumber = `VH-${await nextSequence(tx, 'vehicle')}`;
      const status: VehicleStatus = dto.arrived ? 'ARRIVED' : 'EXPECTED';
      const vehicle = await tx.vehicle.create({
        data: {
          stockNumber,
          vin: dto.vin,
          make: dto.make,
          model: dto.model,
          year: dto.year,
          color: dto.color,
          trim: dto.trim ?? null,
          odometerKm: dto.odometerKm ?? null,
          status,
          transportOrderId: order.id,
          warehouseId: dto.arrived ? dto.warehouseId : null,
          locationId: dto.arrived ? dto.locationId : null,
          arrivedAt: dto.arrived ? new Date(dto.arrivedAt ?? Date.now()) : null,
          expectedAt: dto.expectedAt ? new Date(dto.expectedAt) : null,
          conditionSummary: dto.conditionSummary ?? null,
          intakeNotes: dto.intakeNotes ?? null,
        },
      });
      const desc = `${vehicle.year} ${vehicle.make} ${vehicle.model}`;
      await this.activity.log(tx, {
        action: dto.arrived ? 'VEHICLE_RECEIVED' : 'VEHICLE_REGISTERED',
        entityType: 'VEHICLE',
        entityId: vehicle.id,
        vehicleId: vehicle.id,
        transportOrderId: order.id,
        userId: user.id,
        toStatus: status,
        message: dto.arrived
          ? `${desc} registered and received at ${warehouseName} — slot ${locationCode}`
          : `Pre-alert created for ${desc} (${stockNumber}) on ${order.orderNumber}`,
      });
      this.statuses.recordInitial(vehicle.id, status, user.id, events);

      // Arrival walk-around: captures condition, damage and photos taken at the gate.
      let arrivalInspectionId: string | null = null;
      if (dto.arrived) {
        const inspection = await tx.vehicleInspection.create({
          data: {
            vehicleId: vehicle.id,
            kind: 'ARRIVAL',
            status: 'COMPLETED',
            inspectorId: user.id,
            exteriorCondition: dto.conditionSummary ?? null,
            odometerKm: dto.odometerKm ?? null,
            keysCount: dto.keysCount ?? null,
            damages: (dto.damages ?? []) as unknown as Prisma.InputJsonValue,
            notes: dto.intakeNotes ?? null,
            completedAt: new Date(),
          },
        });
        arrivalInspectionId = inspection.id;
        if (dto.queueForInspection) {
          await this.statuses.transition(tx, vehicle, 'AWAITING_INSPECTION', { userId: user.id, message: 'Queued for pre-dispatch inspection' }, events);
        }
      }
      return { id: vehicle.id, stockNumber, transportOrderId: order.id, orderNumber: order.orderNumber, arrivalInspectionId, status: vehicle.status };
    });

    await this.statuses.publish(events);
    return result;
  }

  /** Receive a pre-alerted vehicle: Expected → Arrived (+ optional queue for inspection). */
  async receive(id: string, dto: ReceiveVehicleDto, user: AuthUser) {
    const events: VehicleStatusChangedJob[] = [];
    const result = await this.prisma.$transaction(async (tx) => {
      const vehicle = await tx.vehicle.findUnique({ where: { id } });
      if (!vehicle) throw new NotFoundException('Vehicle not found');
      if (vehicle.status !== 'EXPECTED') throw new BadRequestException('Only expected vehicles can be received');
      const location = await this.warehouses.assertLocationAvailable(tx, dto.warehouseId, dto.locationId);
      const warehouse = await tx.warehouse.findUniqueOrThrow({ where: { id: dto.warehouseId } });
      await this.statuses.transition(
        tx,
        vehicle,
        'ARRIVED',
        {
          userId: user.id,
          action: 'VEHICLE_RECEIVED',
          message: `${vehicle.year} ${vehicle.make} ${vehicle.model} received at ${warehouse.name} — slot ${location.code}`,
          data: {
            warehouseId: dto.warehouseId,
            locationId: dto.locationId,
            arrivedAt: new Date(dto.arrivedAt ?? Date.now()),
            ...(dto.conditionSummary ? { conditionSummary: dto.conditionSummary } : {}),
            ...(dto.notes ? { intakeNotes: dto.notes } : {}),
          },
        },
        events,
      );
      const inspection = await tx.vehicleInspection.create({
        data: {
          vehicleId: id,
          kind: 'ARRIVAL',
          status: 'COMPLETED',
          inspectorId: user.id,
          exteriorCondition: dto.conditionSummary ?? null,
          notes: dto.notes ?? null,
          completedAt: new Date(),
        },
      });
      if (dto.queueForInspection) {
        await this.statuses.transition(tx, vehicle, 'AWAITING_INSPECTION', { userId: user.id, message: 'Queued for pre-dispatch inspection' }, events);
      }
      return { id, status: vehicle.status, arrivalInspectionId: inspection.id };
    });
    await this.statuses.publish(events);
    return result;
  }

  /** Generic manual status change, restricted to the non-workflow transitions. */
  async updateStatus(id: string, dto: UpdateStatusDto, user: AuthUser) {
    const workflowHint = WORKFLOW_ONLY_STATUSES[dto.status];
    if (workflowHint) throw new BadRequestException(workflowHint);
    const roles = MANUAL_STATUS_ROLES[dto.status];
    if (roles && user.role !== 'ADMIN' && !roles.includes(user.role)) {
      throw new ForbiddenException(`Your role cannot set status to ${VEHICLE_STATUS_LABELS[dto.status]}`);
    }

    const events: VehicleStatusChangedJob[] = [];
    await this.prisma.$transaction(async (tx) => {
      const vehicle = await tx.vehicle.findUnique({
        where: { id },
        include: { inspections: { where: { kind: 'FULL' }, orderBy: { startedAt: 'desc' }, take: 1 } },
      });
      if (!vehicle) throw new NotFoundException('Vehicle not found');
      if (dto.status === 'READY_FOR_DISPATCH' && vehicle.inspections[0]?.status !== 'COMPLETED') {
        throw new BadRequestException('A completed pre-dispatch inspection is required before release');
      }
      const reinspect = dto.status === 'AWAITING_INSPECTION' && vehicle.status !== 'ARRIVED';
      await this.statuses.transition(
        tx,
        vehicle,
        dto.status,
        {
          userId: user.id,
          message: dto.note
            ? `${reinspect ? 'Sent back for re-inspection' : `Status changed to ${VEHICLE_STATUS_LABELS[dto.status]}`} — ${dto.note}`
            : reinspect
              ? 'Sent back for re-inspection'
              : undefined,
        },
        events,
      );
    });
    await this.statuses.publish(events);
    return this.get(id);
  }

  async relocate(id: string, dto: RelocateVehicleDto, user: AuthUser) {
    await this.prisma.$transaction(async (tx) => {
      const vehicle = await tx.vehicle.findUnique({ where: { id }, include: { location: true } });
      if (!vehicle) throw new NotFoundException('Vehicle not found');
      if (!vehicle.warehouseId || !IN_YARD_STATUSES.includes(vehicle.status)) {
        throw new BadRequestException('Only vehicles on a terminal lot can be relocated');
      }
      const target = await this.warehouses.assertLocationAvailable(tx, vehicle.warehouseId, dto.locationId, vehicle.id);
      await tx.vehicle.update({ where: { id }, data: { locationId: target.id } });
      await this.activity.log(tx, {
        action: 'VEHICLE_RELOCATED',
        entityType: 'VEHICLE',
        entityId: id,
        vehicleId: id,
        transportOrderId: vehicle.transportOrderId,
        userId: user.id,
        message: `Moved from slot ${vehicle.location?.code ?? '—'} to ${target.code}`,
      });
    });
    return this.get(id);
  }

  private allowedManualTransitions(status: VehicleStatus): VehicleStatus[] {
    return VEHICLE_STATUSES.filter(
      (to) => !WORKFLOW_ONLY_STATUSES[to] && MANUAL_STATUS_ROLES[to] && VEHICLE_STATUS_TRANSITIONS[status].includes(to),
    );
  }
}
