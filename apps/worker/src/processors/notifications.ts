import type { Job } from 'bullmq';
import type { Prisma } from '@vtp/database';
import {
  DISPATCH_STATUS_LABELS,
  JOBS,
  STATUS_NOTIFY_ROLES,
  VEHICLE_STATUS_LABELS,
  type DispatchAssignedJob,
  type DispatchStatusChangedJob,
  type RoleName,
  type VehicleStatusChangedJob,
} from '@vtp/shared';
import { invalidateDashboards, maybeFail, type WorkerContext } from '../context';

type NotificationInput = Prisma.NotificationCreateManyInput;

/**
 * Simulated outbound channels. In production these would call an email / SMS
 * provider; here they are structured log lines so the flow is observable.
 */
function simulateEmail(ctx: WorkerContext, to: string, subject: string) {
  ctx.log.info('Simulated email sent', { channel: 'email', to, subject });
}
function simulateSms(ctx: WorkerContext, to: string, body: string) {
  ctx.log.info('Simulated SMS sent', { channel: 'sms', to, body });
}

async function vehicleStatusChanged(ctx: WorkerContext, data: VehicleStatusChangedJob) {
  const vehicle = await ctx.prisma.vehicle.findUnique({
    where: { id: data.vehicleId },
    include: { transportOrder: { include: { customer: true } }, warehouse: true },
  });
  if (!vehicle) return { skipped: 'vehicle not found' };

  const label = VEHICLE_STATUS_LABELS[data.toStatus];
  const desc = `${vehicle.year} ${vehicle.make} ${vehicle.model}`;
  const roles: readonly RoleName[] = STATUS_NOTIFY_ROLES[data.toStatus] ?? [];
  maybeFail(ctx, 'vehicle-status notification');

  const rows: NotificationInput[] = roles.map((targetRole) => ({
    type: 'VEHICLE_STATUS',
    targetRole,
    title: `${vehicle.stockNumber} · ${label}`,
    body: `${desc} (${vehicle.transportOrder.orderNumber}) is now ${label.toLowerCase()}${vehicle.warehouse ? ` at ${vehicle.warehouse.name}` : ''}.`,
    link: targetRole === 'DISPATCHER' && data.toStatus === 'READY_FOR_DISPATCH' ? '/dispatch/new' : `/warehouse/inventory/${vehicle.id}`,
  }));
  if (rows.length) await ctx.prisma.notification.createMany({ data: rows });

  // Customer-facing milestones.
  const customer = vehicle.transportOrder.customer;
  if (data.toStatus === 'ARRIVED') simulateEmail(ctx, customer.email, `Your ${desc} has arrived at our ${vehicle.warehouse?.city ?? ''} terminal`);
  if (data.toStatus === 'DISPATCHED') simulateEmail(ctx, customer.email, `Your ${desc} is on its way (${vehicle.transportOrder.orderNumber})`);
  if (data.toStatus === 'DELIVERED') simulateEmail(ctx, customer.email, `Delivered: ${desc} — proof of delivery attached`);

  await invalidateDashboards(ctx);
  return { notifications: rows.length };
}

async function loadDispatch(ctx: WorkerContext, id: string) {
  return ctx.prisma.dispatch.findUnique({
    where: { id },
    include: { driver: true, transportOrder: { include: { customer: true } }, _count: { select: { vehicles: true } } },
  });
}

async function dispatchAssigned(ctx: WorkerContext, data: DispatchAssignedJob) {
  const dispatch = await loadDispatch(ctx, data.dispatchId);
  if (!dispatch) return { skipped: 'dispatch not found' };
  maybeFail(ctx, 'dispatch notification');
  const driver = `${dispatch.driver.firstName} ${dispatch.driver.lastName}`;
  const when = dispatch.scheduledAt.toLocaleString('en-CA', { timeZone: 'America/Toronto', dateStyle: 'medium', timeStyle: 'short' });
  const n = dispatch._count.vehicles;
  await ctx.prisma.notification.createMany({
    data: [
      {
        type: 'DISPATCH',
        targetRole: 'DISPATCHER',
        title: `${dispatch.dispatchNumber} assigned to ${driver}`,
        body: `${n} vehicle${n > 1 ? 's' : ''} · ${dispatch.originCity} → ${dispatch.destinationCity} · pickup ${when}`,
        link: `/dispatch/${dispatch.id}`,
      },
      {
        type: 'DISPATCH',
        targetRole: 'WAREHOUSE_MANAGER',
        title: `Prepare ${n} vehicle${n > 1 ? 's' : ''} for pickup`,
        body: `${driver} (unit ${dispatch.driver.truckUnit}) arrives at ${dispatch.originName} ${when} for ${dispatch.dispatchNumber}.`,
        link: `/dispatch/${dispatch.id}`,
      },
    ],
  });
  simulateSms(ctx, dispatch.driver.phone, `New load ${dispatch.dispatchNumber}: ${n} units, ${dispatch.originName} → ${dispatch.destinationCity}. Pickup ${when}.`);
  await invalidateDashboards(ctx);
  return { notifications: 2 };
}

async function dispatchStatusChanged(ctx: WorkerContext, data: DispatchStatusChangedJob) {
  const dispatch = await loadDispatch(ctx, data.dispatchId);
  if (!dispatch) return { skipped: 'dispatch not found' };
  maybeFail(ctx, 'dispatch status notification');
  const label = DISPATCH_STATUS_LABELS[data.toStatus];
  const roles: RoleName[] = data.toStatus === 'DELIVERED' ? ['DISPATCHER', 'FINANCE_MANAGER'] : ['DISPATCHER', 'WAREHOUSE_MANAGER'];
  await ctx.prisma.notification.createMany({
    data: roles.map((targetRole) => ({
      type: 'DISPATCH' as const,
      targetRole,
      title: `${dispatch.dispatchNumber} · ${label}`,
      body: `${dispatch.transportOrder.customer.name} — ${dispatch.originCity} → ${dispatch.destinationCity} (${dispatch._count.vehicles} vehicles).`,
      link: targetRole === 'FINANCE_MANAGER' ? `/finance/orders/${dispatch.transportOrderId}` : `/dispatch/${dispatch.id}`,
    })),
  });
  if (data.toStatus === 'IN_TRANSIT') {
    simulateEmail(ctx, dispatch.transportOrder.customer.email, `${dispatch.dispatchNumber} departed — ETA ${dispatch.estimatedArrivalAt?.toLocaleDateString('en-CA') ?? 'TBD'}`);
  }
  await invalidateDashboards(ctx);
  return { notifications: roles.length };
}

export async function processNotification(ctx: WorkerContext, job: Job) {
  switch (job.name) {
    case JOBS.VEHICLE_STATUS_CHANGED:
      return vehicleStatusChanged(ctx, job.data as VehicleStatusChangedJob);
    case JOBS.DISPATCH_ASSIGNED:
      return dispatchAssigned(ctx, job.data as DispatchAssignedJob);
    case JOBS.DISPATCH_STATUS_CHANGED:
      return dispatchStatusChanged(ctx, job.data as DispatchStatusChangedJob);
    default:
      throw new Error(`Unknown notification job "${job.name}"`);
  }
}
