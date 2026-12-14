/* eslint-disable no-console */
import { hash } from 'bcryptjs';
import {
  VEHICLE_STATUSES,
  VEHICLE_STATUS_LABELS,
  IN_YARD_STATUSES,
  STATUS_NOTIFY_ROLES,
  computeInvoiceTotals,
  estimateRoadKm,
  estimateTransitHours,
  interpolatePosition,
  nearestCity,
  vehicleRateCents,
  vinYearCode,
  withVinCheckDigit,
  type InvoiceLineItem,
  type ProvinceCode,
  type VehicleStatus,
} from '@vtp/shared';
import { Prisma, PrismaClient } from '../../generated/client';
import { formatDocumentNumber } from '../index';
import { CATALOG, COLORS, CUSTOMERS, DAMAGE_SAMPLES, DRIVERS, ORDERS, ROLES, USERS, WAREHOUSES, type WarehouseCode } from './data';

const SEED_VERSION = 1;
const SEED_MARKER = '__seed_version';

const prisma = new PrismaClient();
const NOW = Date.now();
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const YEAR = new Date(NOW).getFullYear();

const at = (msAgo: number) => new Date(NOW - msAgo);
const daysAgo = (d: number) => at(d * DAY);

/** Deterministic PRNG (mulberry32) so every fresh environment gets identical data. */
function createRng(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rng = createRng(20261214);
const pick = <T>(items: readonly T[]): T => items[Math.floor(rng() * items.length)] as T;
const int = (min: number, max: number) => Math.floor(rng() * (max - min + 1)) + min;

const ALL_TABLES = [
  'ActivityLog', 'Notification', 'Payment', 'Invoice', 'DispatchVehicle', 'Dispatch', 'InspectionPhoto',
  'VehicleInspection', 'Vehicle', 'TransportOrder', 'Driver', 'WarehouseLocation', 'User', 'Warehouse',
  'Customer', 'Role', 'Sequence',
];

async function alreadySeeded(): Promise<boolean> {
  const marker = await prisma.sequence.findUnique({ where: { key: SEED_MARKER } });
  return marker !== null && marker.value >= SEED_VERSION;
}

async function truncateAll() {
  const list = ALL_TABLES.map((t) => `"${t}"`).join(', ');
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
}

async function main() {
  const force = process.env.SEED_FORCE === 'true';
  if (!force && (await alreadySeeded())) {
    console.log('[seed] Database already seeded — skipping (set SEED_FORCE=true to reseed).');
    return;
  }
  const password = process.env.DEMO_USER_PASSWORD;
  if (!password || password.length < 8) {
    throw new Error('DEMO_USER_PASSWORD must be set (min 8 characters) to seed demo users.');
  }

  console.log(force ? '[seed] SEED_FORCE=true — resetting data…' : '[seed] Seeding fresh database…');
  await truncateAll();

  // ── Roles & warehouses ────────────────────────────────────────────────────
  const roleIds = new Map<string, string>();
  for (const role of ROLES) {
    const created = await prisma.role.create({ data: { name: role.name, label: role.label, description: role.description } });
    roleIds.set(role.name, created.id);
  }

  const warehouses = new Map<WarehouseCode, { id: string; name: string; city: string; province: string; address: string; postalCode: string }>();
  const freeSlots = new Map<string, Array<{ id: string; code: string; zone: string }>>();
  for (const wh of WAREHOUSES) {
    const created = await prisma.warehouse.create({
      data: { code: wh.code, name: wh.name, address: wh.address, city: wh.city, province: wh.province, postalCode: wh.postalCode, phone: wh.phone },
    });
    warehouses.set(wh.code, created);
    for (const zone of wh.zones) {
      for (let n = 1; n <= zone.count; n++) {
        const code = zone.zone === 'INS' ? `INS-${n}` : `${zone.zone}-${String(n).padStart(2, '0')}`;
        const loc = await prisma.warehouseLocation.create({ data: { warehouseId: created.id, code, zone: zone.zone, type: zone.type } });
        const key = `${wh.code}:${zone.zone}`;
        freeSlots.set(key, [...(freeSlots.get(key) ?? []), { id: loc.id, code: loc.code, zone: loc.zone }]);
      }
    }
  }
  const takeSlot = (wh: WarehouseCode, preferred: string[]) => {
    for (const zone of preferred) {
      const slots = freeSlots.get(`${wh}:${zone}`);
      if (slots && slots.length > 0) return slots.shift() ?? null;
    }
    return null;
  };

  // ── Users ─────────────────────────────────────────────────────────────────
  const passwordHash = await hash(password, 10);
  const users = new Map<string, string>();
  const terminalManager = new Map<WarehouseCode, string>();
  for (const u of USERS) {
    const created = await prisma.user.create({
      data: {
        email: u.email,
        passwordHash,
        firstName: u.firstName,
        lastName: u.lastName,
        title: u.title,
        phone: u.phone,
        roleId: roleIds.get(u.role) as string,
        warehouseId: u.warehouse ? warehouses.get(u.warehouse)?.id : null,
      },
    });
    users.set(u.role, users.get(u.role) ?? created.id);
    if (u.warehouse) terminalManager.set(u.warehouse, created.id);
  }
  const dispatcherId = users.get('DISPATCHER') as string;
  const financeId = users.get('FINANCE_MANAGER') as string;

  // ── Customers & drivers ───────────────────────────────────────────────────
  const customers = new Map<string, { id: string; name: string; paymentTermsDays: number }>();
  for (const c of CUSTOMERS) {
    const created = await prisma.customer.create({ data: { ...c, gstNumber: c.gstNumber ?? null } });
    customers.set(c.code, created);
  }
  const drivers = new Map<string, { id: string; firstName: string; lastName: string; truckUnit: string }>();
  for (const d of DRIVERS) {
    const created = await prisma.driver.create({
      data: { ...d, licenseExpiry: new Date(YEAR + int(1, 4), int(0, 11), int(1, 28)), status: 'AVAILABLE' },
    });
    drivers.set(d.employeeNumber, created);
  }

  // ── Orders, vehicles, inspections, dispatches ─────────────────────────────
  const activity: Prisma.ActivityLogCreateManyInput[] = [];
  const notifications: Prisma.NotificationCreateManyInput[] = [];
  const invoiceQueue: Array<{ orderId: string; customerId: string; issuedAt: Date; status: string; paidFraction?: number; terms: number; province: ProvinceCode; lines: InvoiceLineItem[]; route: string }> = [];
  const driverStatus = new Map<string, 'AVAILABLE' | 'ASSIGNED' | 'ON_TRIP'>();

  let orderSeq = 0;
  let stockSeq = 10000;
  let dispatchSeq = 0;
  const sortedOrders = [...ORDERS].sort((a, b) => b.bookedDaysAgo - a.bookedDaysAgo);

  for (const spec of sortedOrders) {
    const customer = customers.get(spec.customer);
    const wh = warehouses.get(spec.warehouse);
    if (!customer || !wh) throw new Error(`Invalid seed reference in order for ${spec.customer}`);
    const managerId = terminalManager.get(spec.warehouse) ?? null;
    const bookedAt = daysAgo(spec.bookedDaysAgo);
    const distanceKm = estimateRoadKm(spec.pickup.city, spec.delivery.city);
    const rate = vehicleRateCents(spec.service, distanceKm);
    const allDelivered = spec.vehicles.every((v) => v.status === 'DELIVERED');
    const orderStatus = allDelivered ? 'COMPLETED' : spec.dispatch ? 'IN_PROGRESS' : 'BOOKED';

    orderSeq += 1;
    const order = await prisma.transportOrder.create({
      data: {
        orderNumber: formatDocumentNumber('TO', orderSeq, YEAR),
        customerId: customer.id,
        status: orderStatus,
        serviceType: spec.service,
        pickupAddress: spec.pickup.address,
        pickupCity: spec.pickup.city,
        pickupProvince: spec.pickup.province,
        deliveryAddress: spec.delivery.address,
        deliveryCity: spec.delivery.city,
        deliveryProvince: spec.delivery.province,
        distanceKm,
        ratePerVehicleCents: rate,
        requestedPickupDate: new Date(bookedAt.getTime() + DAY),
        requestedDeliveryDate: new Date(bookedAt.getTime() + (3 + Math.ceil(distanceKm / 650)) * DAY),
        customerReference: spec.customerReference ?? null,
        notes: spec.notes ?? null,
        createdAt: bookedAt,
      },
    });
    activity.push({
      action: 'ORDER_CREATED', entityType: 'TRANSPORT_ORDER', entityId: order.id, transportOrderId: order.id, userId: dispatcherId,
      message: `Transport order ${order.orderNumber} booked for ${customer.name} — ${spec.pickup.city}, ${spec.pickup.province} → ${spec.delivery.city}, ${spec.delivery.province} (${spec.vehicles.length} vehicles)`,
      createdAt: bookedAt,
    });

    const dispatchVehicleIds: string[] = [];
    const invoiceLines: InvoiceLineItem[] = [];
    const ds = spec.dispatch;
    const assignedAt = ds ? daysAgo(ds.assignedDaysAgo) : null;
    const departedAt = ds?.departedDaysAgo !== undefined ? daysAgo(ds.departedDaysAgo) : null;
    const deliveredAt = ds?.deliveredDaysAgo !== undefined ? daysAgo(ds.deliveredDaysAgo) : null;

    for (const [i, v] of spec.vehicles.entries()) {
      const cat = CATALOG[v.catalog];
      if (!cat) throw new Error(`Unknown catalog entry ${v.catalog}`);
      const vin = withVinCheckDigit(`${cat.wmi}${cat.vds}0${vinYearCode(v.year)}${pick(['A', 'B', 'C', 'F', 'K', 'L', 'R'])}${String(int(100000, 999999))}`);
      stockSeq += 1;
      const finalIdx = VEHICLE_STATUSES.indexOf(v.status);
      const arrived = spec.arrivedDaysAgo >= 0 && finalIdx >= 1;
      const arrivedAt = arrived ? new Date(daysAgo(spec.arrivedDaysAgo).getTime() + i * 25 * MINUTE) : null;
      const isNew = v.year >= YEAR - 1;

      // Build a monotonic timeline for each lifecycle step reached.
      const times = new Map<VehicleStatus, Date>();
      let cursor = bookedAt.getTime() + HOUR + i * 5 * MINUTE;
      const stamp = (status: VehicleStatus, proposed: number) => {
        cursor = Math.min(Math.max(proposed, cursor + MINUTE), NOW - (VEHICLE_STATUSES.length - VEHICLE_STATUSES.indexOf(status)) * MINUTE);
        times.set(status, new Date(cursor));
      };
      stamp('EXPECTED', cursor);
      if (arrivedAt) {
        const arr = arrivedAt.getTime();
        const inspectStart = v.status === 'INSPECTION_IN_PROGRESS' ? NOW - (35 + i * 10) * MINUTE : arr + Math.min(18 * HOUR, (NOW - arr) * 0.45) + i * 35 * MINUTE;
        const steps: Array<[VehicleStatus, number]> = [
          ['ARRIVED', arr],
          ['AWAITING_INSPECTION', arr + 10 * MINUTE],
          ['INSPECTION_IN_PROGRESS', inspectStart],
          ['INSPECTION_COMPLETED', inspectStart + 50 * MINUTE],
          ['READY_FOR_DISPATCH', inspectStart + 65 * MINUTE],
          ['ASSIGNED_TO_DRIVER', assignedAt?.getTime() ?? NOW],
          ['DISPATCHED', departedAt?.getTime() ?? NOW],
          ['DELIVERED', deliveredAt?.getTime() ?? NOW],
        ];
        for (const [status, proposed] of steps) {
          if (VEHICLE_STATUSES.indexOf(status) > finalIdx) break;
          stamp(status, proposed);
        }
      }

      const inYard = IN_YARD_STATUSES.includes(v.status);
      const premium = ['Porsche', 'BMW', 'Mercedes-Benz'].includes(cat.make);
      const slot = inYard
        ? takeSlot(spec.warehouse, v.status === 'INSPECTION_IN_PROGRESS' ? ['INS', 'A'] : premium ? ['C', 'B', 'A'] : ['A', 'B', 'C'])
        : null;

      const vehicle = await prisma.vehicle.create({
        data: {
          stockNumber: `VH-${stockSeq}`,
          vin,
          make: cat.make,
          model: cat.model,
          year: v.year,
          color: pick(COLORS),
          trim: pick(cat.trims),
          odometerKm: isNew ? int(8, 85) : int(18_000, 96_000),
          status: v.status,
          transportOrderId: order.id,
          warehouseId: inYard ? wh.id : null,
          locationId: slot?.id ?? null,
          expectedAt: spec.arrivedDaysAgo < 0 ? daysAgo(spec.arrivedDaysAgo) : new Date((arrivedAt ?? bookedAt).getTime() - 2 * HOUR),
          arrivedAt,
          deliveredAt: v.status === 'DELIVERED' ? times.get('DELIVERED') ?? null : null,
          intakeNotes: arrived ? pick(['Received with 2 keys.', 'Received with 1 key — second key to follow from seller.', 'Unit delivered by auction shuttle.', 'Dropped by customer; plates removed.']) : null,
          createdAt: times.get('EXPECTED'),
        },
      });

      // Status history → audit trail
      let prev: VehicleStatus | null = null;
      for (const status of VEHICLE_STATUSES) {
        const time = times.get(status);
        if (!time) continue;
        const desc = `${v.year} ${cat.make} ${cat.model}`;
        const actor = ['ASSIGNED_TO_DRIVER', 'DISPATCHED', 'DELIVERED'].includes(status) ? dispatcherId : managerId;
        const message =
          status === 'EXPECTED'
            ? `Pre-alert created for ${desc} (${vehicle.stockNumber}) on ${order.orderNumber}`
            : status === 'ARRIVED'
              ? `${desc} received at ${wh.name}${slot ? ` — slot ${slot.code}` : ''}`
              : `Status changed from ${VEHICLE_STATUS_LABELS[prev as VehicleStatus]} to ${VEHICLE_STATUS_LABELS[status]}`;
        activity.push({
          action: status === 'EXPECTED' ? 'VEHICLE_REGISTERED' : status === 'ARRIVED' ? 'VEHICLE_RECEIVED' : 'STATUS_CHANGED',
          entityType: 'VEHICLE', entityId: vehicle.id, vehicleId: vehicle.id, transportOrderId: order.id,
          fromStatus: prev, toStatus: status, userId: actor, message, createdAt: time,
        });
        const roles = STATUS_NOTIFY_ROLES[status];
        if (roles && NOW - time.getTime() < 2 * DAY) {
          for (const role of roles) {
            notifications.push({
              type: 'VEHICLE_STATUS', targetRole: role, createdAt: time, link: `/warehouse/inventory/${vehicle.id}`,
              title: `${vehicle.stockNumber} · ${VEHICLE_STATUS_LABELS[status]}`,
              body: `${desc} (${order.orderNumber}) is now ${VEHICLE_STATUS_LABELS[status].toLowerCase()}.`,
              readAt: NOW - time.getTime() > 12 * HOUR ? time : null,
            });
          }
        }
        prev = status;
      }

      // Inspections
      if (arrivedAt) {
        const arrivalDamage = rng() < 0.3 ? [DAMAGE_SAMPLES[int(0, 2)]] : [];
        await prisma.vehicleInspection.create({
          data: {
            vehicleId: vehicle.id, kind: 'ARRIVAL', status: 'COMPLETED', inspectorId: managerId,
            exteriorCondition: arrivalDamage.length ? 'GOOD' : isNew ? 'EXCELLENT' : 'GOOD',
            odometerKm: vehicle.odometerKm, keysCount: int(1, 2), damages: arrivalDamage as unknown as Prisma.InputJsonValue,
            notes: 'Gate walk-around completed on arrival; photos on file with carrier BOL.',
            startedAt: arrivedAt, completedAt: new Date(arrivedAt.getTime() + 6 * MINUTE),
          },
        });
      }
      const started = times.get('INSPECTION_IN_PROGRESS');
      if (started) {
        const completed = times.get('INSPECTION_COMPLETED') ?? null;
        const damages = completed ? (rng() < 0.35 ? [pick(DAMAGE_SAMPLES), ...(rng() < 0.25 ? [pick(DAMAGE_SAMPLES)] : [])] : []) : [];
        const exterior = damages.some((d) => d.severity !== 'MINOR') ? 'FAIR' : damages.length ? 'GOOD' : isNew ? 'EXCELLENT' : 'GOOD';
        await prisma.vehicleInspection.create({
          data: {
            vehicleId: vehicle.id, kind: 'FULL', status: completed ? 'COMPLETED' : 'IN_PROGRESS', inspectorId: managerId,
            exteriorCondition: completed ? exterior : null,
            interiorCondition: completed ? (isNew ? 'EXCELLENT' : pick(['GOOD', 'GOOD', 'FAIR'] as const)) : null,
            odometerKm: vehicle.odometerKm, fuelLevelPct: completed ? pick([25, 40, 50, 75]) : null, keysCount: completed ? int(1, 2) : null,
            damages: damages as unknown as Prisma.InputJsonValue,
            missingAccessories: completed && !isNew && rng() < 0.4 ? [pick(['Owner’s manual', 'Floor mats', 'Spare key / fob', 'Cargo cover'])] : [],
            notes: completed
              ? damages.length
                ? 'Pre-existing damage documented and photographed. Cleared for transport.'
                : 'No new damage found. Cleared for transport.'
              : null,
            startedAt: started, completedAt: completed,
          },
        });
        if (completed) await prisma.vehicle.update({ where: { id: vehicle.id }, data: { conditionSummary: exterior } });
      }

      if (['ASSIGNED_TO_DRIVER', 'DISPATCHED', 'DELIVERED'].includes(v.status)) dispatchVehicleIds.push(vehicle.id);
      invoiceLines.push({
        description: `${v.year} ${cat.make} ${cat.model} — VIN ${vin}`,
        quantity: 1, unitCents: rate, amountCents: rate, vehicleId: vehicle.id,
      });
    }

    // Dispatch
    if (ds && assignedAt) {
      const driver = drivers.get(ds.driver);
      if (!driver) throw new Error(`Unknown driver ${ds.driver}`);
      dispatchSeq += 1;
      const legKm = estimateRoadKm(wh.city, spec.delivery.city);
      const scheduledAt = ds.scheduledInDays !== undefined ? new Date(NOW + ds.scheduledInDays * DAY) : (departedAt ?? assignedAt);
      const eta = departedAt ? new Date(departedAt.getTime() + estimateTransitHours(legKm) * HOUR) : new Date(scheduledAt.getTime() + estimateTransitHours(legKm) * HOUR);
      const dispatch = await prisma.dispatch.create({
        data: {
          dispatchNumber: formatDocumentNumber('DSP', dispatchSeq, YEAR),
          driverId: driver.id, transportOrderId: order.id, status: ds.status,
          originName: wh.name, originAddress: `${wh.address}, ${wh.city}, ${wh.province} ${wh.postalCode}`, originCity: wh.city, originProvince: wh.province,
          destinationAddress: spec.delivery.address, destinationCity: spec.delivery.city, destinationProvince: spec.delivery.province,
          distanceKm: legKm, scheduledAt, departedAt, estimatedArrivalAt: eta, deliveredAt,
          createdById: dispatcherId, createdAt: assignedAt,
          vehicles: { create: dispatchVehicleIds.map((vehicleId) => ({ vehicleId, createdAt: assignedAt })) },
        },
      });
      const driverName = `${driver.firstName} ${driver.lastName}`;
      const log = (action: string, message: string, createdAt: Date, metadata?: Prisma.InputJsonValue) =>
        activity.push({ action, entityType: 'DISPATCH', entityId: dispatch.id, dispatchId: dispatch.id, transportOrderId: order.id, userId: dispatcherId, message, createdAt, metadata });
      log('DISPATCH_CREATED', `${dispatch.dispatchNumber} created — ${dispatchVehicleIds.length} vehicles assigned to ${driverName} (unit ${driver.truckUnit})`, assignedAt);
      if (departedAt) {
        log('DISPATCH_DEPARTED', `Departed ${wh.name} for ${spec.delivery.city}, ${spec.delivery.province}`, departedAt);
        const end = deliveredAt ?? new Date(NOW);
        const span = end.getTime() - departedAt.getTime();
        const checkpoints = legKm > 1000 ? [0.25, 0.55, 0.8] : legKm > 300 ? [0.5] : [];
        for (const fraction of checkpoints) {
          const when = new Date(departedAt.getTime() + span * fraction);
          if (when.getTime() >= NOW) continue;
          const total = eta.getTime() - departedAt.getTime();
          const progress = deliveredAt ? fraction : Math.min(0.95, (when.getTime() - departedAt.getTime()) / total);
          const pos = interpolatePosition(wh.city, spec.delivery.city, progress);
          if (!pos) continue;
          const city = nearestCity(pos);
          log('DISPATCH_CHECK_CALL', `Driver check-in near ${city.name}, ${city.province} — on schedule`, when, { lat: pos.lat, lng: pos.lng });
        }
      }
      if (deliveredAt) log('DISPATCH_DELIVERED', `Delivered to ${spec.delivery.address}, ${spec.delivery.city} — POD signed`, deliveredAt);
      if (ds.status === 'SCHEDULED') driverStatus.set(driver.id, 'ASSIGNED');
      if (ds.status === 'IN_TRANSIT') driverStatus.set(driver.id, 'ON_TRIP');
      if (NOW - assignedAt.getTime() < 2 * DAY) {
        notifications.push({
          type: 'DISPATCH', targetRole: 'DISPATCHER', createdAt: assignedAt, link: `/dispatch/${dispatch.id}`,
          title: `${dispatch.dispatchNumber} assigned to ${driverName}`,
          body: `${dispatchVehicleIds.length} vehicles · ${wh.city} → ${spec.delivery.city}`,
        });
      }
    }

    if (spec.invoice) {
      invoiceQueue.push({
        orderId: order.id, customerId: customer.id, issuedAt: daysAgo(spec.invoice.issuedDaysAgo), status: spec.invoice.status,
        paidFraction: spec.invoice.paidFraction, terms: customer.paymentTermsDays, province: spec.pickup.province as ProvinceCode,
        lines: invoiceLines,
        route: `${spec.pickup.city}, ${spec.pickup.province} → ${spec.delivery.city}, ${spec.delivery.province} · ${distanceKm.toLocaleString('en-CA')} km`,
      });
    }
  }

  // Driver statuses
  for (const [id, status] of driverStatus) await prisma.driver.update({ where: { id }, data: { status } });
  const offDuty = drivers.get('DRV-0107');
  if (offDuty) await prisma.driver.update({ where: { id: offDuty.id }, data: { status: 'OFF_DUTY' } });

  // ── Invoices & payments (numbered in issue order) ─────────────────────────
  invoiceQueue.sort((a, b) => a.issuedAt.getTime() - b.issuedAt.getTime());
  let invoiceSeq = 0;
  for (const inv of invoiceQueue) {
    invoiceSeq += 1;
    const totals = computeInvoiceTotals(inv.lines, inv.province);
    const dueDate = new Date(inv.issuedAt.getTime() + inv.terms * DAY);
    const paidCents = inv.status === 'PAID' ? totals.totalCents : inv.paidFraction ? Math.round(totals.totalCents * inv.paidFraction) : 0;
    const invoice = await prisma.invoice.create({
      data: {
        invoiceNumber: formatDocumentNumber('INV', invoiceSeq, YEAR, 5),
        transportOrderId: inv.orderId, customerId: inv.customerId,
        status: inv.status as 'ISSUED' | 'PARTIALLY_PAID' | 'PAID' | 'OVERDUE',
        issueDate: inv.issuedAt, dueDate,
        lineItems: totals.lineItems as unknown as Prisma.InputJsonValue,
        subtotalCents: totals.subtotalCents, fuelSurchargeCents: totals.fuelSurchargeCents,
        taxLabel: totals.taxLabel, taxRateBps: totals.taxRateBps, taxCents: totals.taxCents, totalCents: totals.totalCents,
        paidCents, notes: inv.route, generatedBy: 'SYSTEM', createdAt: inv.issuedAt,
      },
    });
    activity.push({
      action: 'INVOICE_GENERATED', entityType: 'INVOICE', entityId: invoice.id, transportOrderId: inv.orderId,
      message: `Invoice ${invoice.invoiceNumber} generated — ${(totals.totalCents / 100).toLocaleString('en-CA', { style: 'currency', currency: 'CAD' })}`,
      createdAt: inv.issuedAt,
    });
    if (paidCents > 0) {
      const receivedAt = new Date(Math.min(NOW - HOUR, inv.issuedAt.getTime() + Math.min(12, Math.max(1, inv.terms - 3)) * DAY));
      await prisma.payment.create({
        data: {
          invoiceId: invoice.id, amountCents: paidCents, method: pick(['EFT', 'EFT', 'CHEQUE', 'WIRE'] as const),
          reference: `PMT-${int(100000, 999999)}`, receivedAt, recordedById: financeId, createdAt: receivedAt,
        },
      });
      activity.push({
        action: 'PAYMENT_RECORDED', entityType: 'INVOICE', entityId: invoice.id, transportOrderId: inv.orderId, userId: financeId,
        message: `Payment of ${(paidCents / 100).toLocaleString('en-CA', { style: 'currency', currency: 'CAD' })} applied to ${invoice.invoiceNumber}`,
        createdAt: receivedAt,
      });
    }
    if (inv.status === 'OVERDUE') {
      notifications.push({
        type: 'INVOICE', targetRole: 'FINANCE_MANAGER', createdAt: at(5 * HOUR), link: `/finance/invoices/${invoice.id}`,
        title: `${invoice.invoiceNumber} is overdue`, body: `Balance outstanding past due date of ${dueDate.toLocaleDateString('en-CA')}.`,
      });
    }
  }

  await prisma.activityLog.createMany({ data: activity });
  await prisma.notification.createMany({ data: notifications });

  // Sequences continue after seeded documents.
  const seqs: Array<[string, number]> = [
    [`order:${YEAR}`, orderSeq], ['vehicle', stockSeq], [`dispatch:${YEAR}`, dispatchSeq], [`invoice:${YEAR}`, invoiceSeq], [SEED_MARKER, SEED_VERSION],
  ];
  for (const [key, value] of seqs) await prisma.sequence.upsert({ where: { key }, create: { key, value }, update: { value } });

  const vehicleCount = await prisma.vehicle.count();
  console.log(
    `[seed] Done: ${ROLES.length} roles, ${USERS.length} users, ${WAREHOUSES.length} warehouses, ${CUSTOMERS.length} customers, ` +
      `${DRIVERS.length} drivers, ${orderSeq} orders, ${vehicleCount} vehicles, ${dispatchSeq} dispatches, ${invoiceSeq} invoices, ${activity.length} activity entries.`,
  );
}

main()
  .catch((err: unknown) => {
    console.error('[seed] Failed:', err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
