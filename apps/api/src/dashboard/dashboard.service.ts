import { Injectable } from '@nestjs/common';
import type { Prisma } from '@vtp/database';
import { IN_YARD_STATUSES, VEHICLE_STATUSES, type VehicleStatus } from '@vtp/shared';
import { computeTracking } from '../dispatches/tracking';
import { InvoicesService } from '../invoices/invoices.service';
import { PrismaService } from '../prisma/prisma.service';
import { QueueService } from '../queue/queue.service';
import { CacheService } from '../redis/redis.module';

const DAY = 86_400_000;
const TTL = 60;

const ACTIVITY_INCLUDE = {
  user: { select: { firstName: true, lastName: true } },
  vehicle: { select: { id: true, stockNumber: true, year: true, make: true, model: true } },
} satisfies Prisma.ActivityLogInclude;

function dayKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function lastNDays(n: number): string[] {
  const days: string[] = [];
  for (let i = n - 1; i >= 0; i--) days.push(dayKey(new Date(Date.now() - i * DAY)));
  return days;
}

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
    private readonly invoices: InvoicesService,
    private readonly queue: QueueService,
  ) {}

  warehouse(warehouseId?: string) {
    return this.cache.wrap('dashboard', `warehouse:${warehouseId ?? 'all'}`, TTL, async () => {
      const yardFilter: Prisma.VehicleWhereInput = warehouseId ? { warehouseId } : {};
      const since = new Date(Date.now() - 13 * DAY);
      since.setUTCHours(0, 0, 0, 0);
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);

      const [grouped, expected, arrivals, departures, recentArrivals, pendingPickup, inspectionQueue, warehouses, activity, receivedToday] =
        await Promise.all([
          this.prisma.vehicle.groupBy({ by: ['status'], where: { ...yardFilter, status: { in: [...IN_YARD_STATUSES] } }, _count: { _all: true } }),
          this.prisma.vehicle.count({ where: { status: 'EXPECTED' } }),
          this.prisma.vehicle.findMany({ where: { arrivedAt: { gte: since } }, select: { arrivedAt: true } }),
          this.prisma.activityLog.findMany({ where: { action: 'DISPATCH_DEPARTED', createdAt: { gte: since } }, select: { createdAt: true, dispatch: { select: { _count: { select: { vehicles: true } } } } } }),
          this.prisma.vehicle.findMany({
            where: { ...yardFilter, arrivedAt: { not: null }, status: { in: [...IN_YARD_STATUSES] } },
            orderBy: { arrivedAt: 'desc' },
            take: 8,
            include: {
              transportOrder: { select: { orderNumber: true, customer: { select: { name: true } } } },
              warehouse: { select: { code: true } },
              location: { select: { code: true } },
            },
          }),
          this.prisma.vehicle.findMany({
            where: { ...yardFilter, status: 'ASSIGNED_TO_DRIVER' },
            take: 8,
            include: {
              location: { select: { code: true } },
              warehouse: { select: { code: true } },
              dispatches: {
                orderBy: { createdAt: 'desc' },
                take: 1,
                include: { dispatch: { select: { id: true, dispatchNumber: true, scheduledAt: true, destinationCity: true, driver: { select: { firstName: true, lastName: true, truckUnit: true } } } } },
              },
            },
          }),
          this.prisma.vehicle.findMany({
            where: { ...yardFilter, status: { in: ['AWAITING_INSPECTION', 'INSPECTION_IN_PROGRESS'] } },
            orderBy: { arrivedAt: 'asc' },
            take: 6,
            include: { location: { select: { code: true } }, warehouse: { select: { code: true } } },
          }),
          this.prisma.warehouse.findMany({
            orderBy: { code: 'asc' },
            include: { locations: { where: { isActive: true }, select: { vehicle: { select: { id: true } } } } },
          }),
          this.prisma.activityLog.findMany({
            where: { entityType: { in: ['VEHICLE', 'INSPECTION'] }, ...(warehouseId ? { vehicle: { warehouseId } } : {}) },
            orderBy: { createdAt: 'desc' },
            take: 14,
            include: ACTIVITY_INCLUDE,
          }),
          this.prisma.vehicle.count({ where: { ...yardFilter, arrivedAt: { gte: todayStart } } }),
        ]);

      const counts = Object.fromEntries(VEHICLE_STATUSES.map((s) => [s, 0])) as Record<VehicleStatus, number>;
      for (const g of grouped) counts[g.status] = g._count._all;
      counts.EXPECTED = expected;

      const throughput = new Map(lastNDays(14).map((d) => [d, { date: d, inbound: 0, outbound: 0 }]));
      for (const a of arrivals) if (a.arrivedAt) throughput.get(dayKey(a.arrivedAt))!.inbound += 1;
      for (const d of departures) {
        const row = throughput.get(dayKey(d.createdAt));
        if (row) row.outbound += d.dispatch?._count.vehicles ?? 0;
      }

      return {
        cards: {
          inWarehouse: IN_YARD_STATUSES.reduce((s, st) => s + counts[st], 0),
          awaitingInspection: counts.AWAITING_INSPECTION + counts.INSPECTION_IN_PROGRESS + counts.ARRIVED,
          readyForDispatch: counts.READY_FOR_DISPATCH,
          pendingPickup: counts.ASSIGNED_TO_DRIVER,
          expectedInbound: counts.EXPECTED,
          receivedToday,
        },
        statusCounts: counts,
        throughput: [...throughput.values()],
        recentArrivals,
        pendingPickup: pendingPickup.map(({ dispatches, ...v }) => ({ ...v, dispatch: dispatches[0]?.dispatch ?? null })),
        inspectionQueue,
        occupancy: warehouses.map((w) => ({
          id: w.id,
          code: w.code,
          name: w.name,
          city: w.city,
          capacity: w.locations.length,
          occupied: w.locations.filter((l) => l.vehicle).length,
        })),
        activity,
      };
    });
  }

  dispatch() {
    return this.cache.wrap('dashboard', 'dispatch', TTL, async () => {
      const [ready, drivers, active, deliveredLast7, activity] = await Promise.all([
        this.prisma.vehicle.findMany({
          where: { status: 'READY_FOR_DISPATCH' },
          include: {
            transportOrder: { select: { id: true, orderNumber: true, deliveryCity: true, deliveryProvince: true, serviceType: true, customer: { select: { name: true } } } },
            warehouse: { select: { id: true, code: true, name: true, city: true } },
          },
        }),
        this.prisma.driver.groupBy({ by: ['status'], _count: { _all: true } }),
        this.prisma.dispatch.findMany({
          where: { status: { in: ['SCHEDULED', 'IN_TRANSIT'] } },
          orderBy: { scheduledAt: 'asc' },
          include: {
            driver: { select: { id: true, firstName: true, lastName: true, truckUnit: true } },
            transportOrder: { select: { orderNumber: true, customer: { select: { name: true } } } },
            _count: { select: { vehicles: true } },
          },
        }),
        this.prisma.dispatch.count({ where: { status: 'DELIVERED', deliveredAt: { gte: new Date(Date.now() - 7 * DAY) } } }),
        this.prisma.activityLog.findMany({ where: { entityType: 'DISPATCH' }, orderBy: { createdAt: 'desc' }, take: 12, include: ACTIVITY_INCLUDE }),
      ]);

      // Group ready vehicles into loads by order + origin terminal.
      const loads = new Map<string, { orderId: string; orderNumber: string; customer: string; destination: string; serviceType: string; warehouse: { id: string; code: string; city: string } | null; vehicles: number }>();
      for (const v of ready) {
        const key = `${v.transportOrderId}:${v.warehouseId}`;
        const load = loads.get(key) ?? {
          orderId: v.transportOrder.id,
          orderNumber: v.transportOrder.orderNumber,
          customer: v.transportOrder.customer.name,
          destination: `${v.transportOrder.deliveryCity}, ${v.transportOrder.deliveryProvince}`,
          serviceType: v.transportOrder.serviceType,
          warehouse: v.warehouse ? { id: v.warehouse.id, code: v.warehouse.code, city: v.warehouse.city } : null,
          vehicles: 0,
        };
        load.vehicles += 1;
        loads.set(key, load);
      }
      const driverCounts = Object.fromEntries(drivers.map((d) => [d.status, d._count._all]));
      return {
        cards: {
          readyForDispatch: ready.length,
          availableDrivers: driverCounts.AVAILABLE ?? 0,
          scheduled: active.filter((d) => d.status === 'SCHEDULED').length,
          inTransit: active.filter((d) => d.status === 'IN_TRANSIT').length,
          deliveredLast7,
        },
        driverCounts,
        readyLoads: [...loads.values()].sort((a, b) => b.vehicles - a.vehicles),
        activeDispatches: active.map((d) => ({ ...d, tracking: computeTracking(d) })),
        activity,
      };
    });
  }

  async finance() {
    const [summary, recent] = await Promise.all([
      this.invoices.summary(),
      this.prisma.invoice.findMany({
        orderBy: { issueDate: 'desc' },
        take: 6,
        include: { customer: { select: { name: true } }, transportOrder: { select: { orderNumber: true } } },
      }),
    ]);
    const customers = await this.prisma.invoice.groupBy({
      by: ['customerId'],
      where: { status: { in: ['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'] } },
      _sum: { totalCents: true, paidCents: true },
    });
    const names = await this.prisma.customer.findMany({ where: { id: { in: customers.map((c) => c.customerId) } }, select: { id: true, name: true } });
    const topCustomers = customers
      .map((c) => ({
        customerId: c.customerId,
        name: names.find((n) => n.id === c.customerId)?.name ?? '—',
        outstandingCents: (c._sum.totalCents ?? 0) - (c._sum.paidCents ?? 0),
      }))
      .sort((a, b) => b.outstandingCents - a.outstandingCents)
      .slice(0, 5);
    return { summary, recentInvoices: recent.map((i) => ({ ...i, balanceCents: i.totalCents - i.paidCents })), topCustomers };
  }

  async admin() {
    const [users, vehicles, statusGroups, activeOrders, activeDispatches, finance, queues, activity] = await Promise.all([
      this.prisma.user.groupBy({ by: ['roleId'], _count: { _all: true } }),
      this.prisma.vehicle.count(),
      this.prisma.vehicle.groupBy({ by: ['status'], _count: { _all: true } }),
      this.prisma.transportOrder.count({ where: { status: { in: ['BOOKED', 'IN_PROGRESS'] } } }),
      this.prisma.dispatch.count({ where: { status: { in: ['SCHEDULED', 'IN_TRANSIT'] } } }),
      this.invoices.summary(),
      this.queue.stats().catch(() => []),
      this.prisma.activityLog.findMany({ orderBy: { createdAt: 'desc' }, take: 15, include: ACTIVITY_INCLUDE }),
    ]);
    const counts = Object.fromEntries(VEHICLE_STATUSES.map((s) => [s, 0])) as Record<VehicleStatus, number>;
    for (const g of statusGroups) counts[g.status] = g._count._all;
    return {
      cards: {
        users: users.reduce((s, u) => s + u._count._all, 0),
        vehicles,
        inWarehouse: IN_YARD_STATUSES.reduce((s, st) => s + counts[st], 0),
        activeOrders,
        activeDispatches,
        outstandingCents: finance.outstandingCents,
      },
      statusCounts: counts,
      queues: queues.map((q) => ({ name: q.name, counts: q.counts })),
      activity,
    };
  }
}
