import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@vtp/database';
import { INVOICE_STATUSES, computeInvoiceTotals, formatCad, type InvoiceLineItem, type ProvinceCode } from '@vtp/shared';
import { ActivityService } from '../activity/activity.service';
import type { AuthUser } from '../common/auth.decorators';
import { csvEnum, pageArgs, paginated, sortArg } from '../common/pagination.dto';
import { PrismaService } from '../prisma/prisma.service';
import { QueueService } from '../queue/queue.service';
import { CacheService } from '../redis/redis.module';
import type { InvoiceQueryDto, RecordPaymentDto } from './invoices.dto';

const DAY = 86_400_000;
const OPEN_STATUSES = ['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'] as const;

@Injectable()
export class InvoicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityService,
    private readonly queue: QueueService,
    private readonly cache: CacheService,
  ) {}

  async list(query: InvoiceQueryDto) {
    const statuses = csvEnum(query.status, INVOICE_STATUSES);
    const where: Prisma.InvoiceWhereInput = {
      ...(statuses ? { status: { in: statuses } } : query.unpaid ? { status: { in: [...OPEN_STATUSES] } } : {}),
      ...(query.customerId ? { customerId: query.customerId } : {}),
      ...(query.search
        ? {
            OR: [
              { invoiceNumber: { contains: query.search, mode: 'insensitive' } },
              { customer: { name: { contains: query.search, mode: 'insensitive' } } },
              { transportOrder: { orderNumber: { contains: query.search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };
    const sortBy = sortArg(query.sortBy, ['issueDate', 'dueDate', 'totalCents', 'invoiceNumber'] as const, 'issueDate');
    const [rows, total] = await Promise.all([
      this.prisma.invoice.findMany({
        where,
        orderBy: { [sortBy]: query.sortOrder },
        include: {
          customer: { select: { id: true, name: true, code: true } },
          transportOrder: { select: { id: true, orderNumber: true, pickupCity: true, deliveryCity: true } },
        },
        ...pageArgs(query),
      }),
      this.prisma.invoice.count({ where }),
    ]);
    return paginated(rows.map((i) => this.withBalance(i)), total, query);
  }

  async get(id: string) {
    const invoice = await this.prisma.invoice.findUnique({
      where: { id },
      include: {
        customer: true,
        transportOrder: { include: { vehicles: { select: { id: true, stockNumber: true, vin: true, year: true, make: true, model: true, status: true } } } },
        payments: { orderBy: { receivedAt: 'desc' }, include: { recordedBy: { select: { firstName: true, lastName: true } } } },
      },
    });
    if (!invoice) throw new NotFoundException('Invoice not found');
    return this.withBalance(invoice);
  }

  /** Receivables dashboard: balances, aging buckets and monthly billing. */
  summary() {
    return this.cache.wrap('dashboard', 'finance-summary', 60, async () => {
      const now = Date.now();
      const [open, all, recentPayments] = await Promise.all([
        this.prisma.invoice.findMany({
          where: { status: { in: [...OPEN_STATUSES] } },
          select: { totalCents: true, paidCents: true, dueDate: true, status: true },
        }),
        this.prisma.invoice.findMany({
          where: { status: { not: 'VOID' }, issueDate: { gte: new Date(now - 180 * DAY) } },
          select: { totalCents: true, paidCents: true, issueDate: true },
        }),
        this.prisma.payment.aggregate({ where: { receivedAt: { gte: new Date(now - 30 * DAY) } }, _sum: { amountCents: true } }),
      ]);
      const aging = { current: 0, d1_30: 0, d31_60: 0, d61_90: 0, d90plus: 0 };
      let outstanding = 0;
      let overdue = 0;
      for (const inv of open) {
        const balance = inv.totalCents - inv.paidCents;
        outstanding += balance;
        const daysLate = Math.floor((now - inv.dueDate.getTime()) / DAY);
        if (daysLate <= 0) aging.current += balance;
        else {
          overdue += balance;
          if (daysLate <= 30) aging.d1_30 += balance;
          else if (daysLate <= 60) aging.d31_60 += balance;
          else if (daysLate <= 90) aging.d61_90 += balance;
          else aging.d90plus += balance;
        }
      }
      const months = new Map<string, { month: string; invoicedCents: number; collectedCents: number }>();
      for (let i = 5; i >= 0; i--) {
        const d = new Date();
        d.setUTCDate(1);
        d.setUTCMonth(d.getUTCMonth() - i);
        const key = d.toISOString().slice(0, 7);
        months.set(key, { month: key, invoicedCents: 0, collectedCents: 0 });
      }
      for (const inv of all) {
        const m = months.get(inv.issueDate.toISOString().slice(0, 7));
        if (m) {
          m.invoicedCents += inv.totalCents;
          m.collectedCents += inv.paidCents;
        }
      }
      const counts = await this.prisma.invoice.groupBy({ by: ['status'], _count: { _all: true }, _sum: { totalCents: true } });
      const uninvoicedOrders = await this.prisma.transportOrder.count({ where: { invoice: { is: null }, status: { in: ['IN_PROGRESS', 'COMPLETED'] } } });
      return {
        outstandingCents: outstanding,
        overdueCents: overdue,
        collectedLast30Cents: recentPayments._sum.amountCents ?? 0,
        openInvoices: open.length,
        uninvoicedOrders,
        aging,
        monthly: [...months.values()],
        byStatus: counts.map((c) => ({ status: c.status, count: c._count._all, totalCents: c._sum.totalCents ?? 0 })),
      };
    });
  }

  /** Invoice generation preview — computes totals without persisting anything. */
  async preview(transportOrderId: string) {
    const order = await this.prisma.transportOrder.findUnique({
      where: { id: transportOrderId },
      include: { customer: true, vehicles: { orderBy: { stockNumber: 'asc' } }, invoice: { select: { id: true, invoiceNumber: true } } },
    });
    if (!order) throw new NotFoundException('Transport order not found');
    const lines: InvoiceLineItem[] = order.vehicles.map((v) => ({
      description: `${v.year} ${v.make} ${v.model} — VIN ${v.vin}`,
      quantity: 1,
      unitCents: order.ratePerVehicleCents,
      amountCents: order.ratePerVehicleCents,
      vehicleId: v.id,
    }));
    const totals = computeInvoiceTotals(lines, order.pickupProvince as ProvinceCode);
    const issueDate = new Date();
    return {
      order: {
        id: order.id,
        orderNumber: order.orderNumber,
        serviceType: order.serviceType,
        route: `${order.pickupCity}, ${order.pickupProvince} → ${order.deliveryCity}, ${order.deliveryProvince}`,
        distanceKm: order.distanceKm,
        customerReference: order.customerReference,
      },
      customer: order.customer,
      existingInvoice: order.invoice,
      issueDate,
      dueDate: new Date(issueDate.getTime() + order.customer.paymentTermsDays * DAY),
      ...totals,
    };
  }

  /** Queue background generation (BullMQ worker creates the invoice). */
  async generate(transportOrderId: string, user: AuthUser) {
    const order = await this.prisma.transportOrder.findUnique({ where: { id: transportOrderId }, include: { invoice: true, _count: { select: { vehicles: true } } } });
    if (!order) throw new NotFoundException('Transport order not found');
    if (order.invoice) throw new ConflictException(`Order already invoiced (${order.invoice.invoiceNumber})`);
    if (order._count.vehicles === 0) throw new BadRequestException('Order has no vehicles to bill');
    const jobId = await this.queue.generateInvoice({ transportOrderId, requestedByUserId: user.id, reason: 'MANUAL' });
    if (!jobId) throw new BadRequestException('Background job queue is unavailable; try again shortly');
    return { queued: true, jobId };
  }

  async recordPayment(id: string, dto: RecordPaymentDto, user: AuthUser) {
    await this.prisma.$transaction(async (tx) => {
      const invoice = await tx.invoice.findUnique({ where: { id } });
      if (!invoice) throw new NotFoundException('Invoice not found');
      if (!(OPEN_STATUSES as readonly string[]).includes(invoice.status)) throw new BadRequestException(`Cannot record a payment on a ${invoice.status.toLowerCase()} invoice`);
      const balance = invoice.totalCents - invoice.paidCents;
      if (dto.amountCents > balance) throw new BadRequestException(`Payment exceeds the outstanding balance of ${formatCad(balance)}`);
      const paidCents = invoice.paidCents + dto.amountCents;
      const status = paidCents >= invoice.totalCents ? 'PAID' : invoice.dueDate.getTime() < Date.now() ? 'OVERDUE' : 'PARTIALLY_PAID';
      await tx.payment.create({
        data: {
          invoiceId: id,
          amountCents: dto.amountCents,
          method: dto.method,
          reference: dto.reference,
          receivedAt: dto.receivedAt ? new Date(dto.receivedAt) : new Date(),
          notes: dto.notes ?? null,
          recordedById: user.id,
        },
      });
      await tx.invoice.update({ where: { id }, data: { paidCents, status } });
      await this.activity.log(tx, {
        action: 'PAYMENT_RECORDED',
        entityType: 'INVOICE',
        entityId: id,
        transportOrderId: invoice.transportOrderId,
        userId: user.id,
        fromStatus: invoice.status,
        toStatus: status,
        message: `Payment of ${formatCad(dto.amountCents)} (${dto.method}, ref ${dto.reference}) applied to ${invoice.invoiceNumber}`,
      });
    });
    await this.cache.invalidate('dashboard');
    return this.get(id);
  }

  async void(id: string, user: AuthUser) {
    await this.prisma.$transaction(async (tx) => {
      const invoice = await tx.invoice.findUnique({ where: { id } });
      if (!invoice) throw new NotFoundException('Invoice not found');
      if (invoice.paidCents > 0) throw new BadRequestException('Invoices with payments cannot be voided');
      if (invoice.status === 'VOID') return;
      await tx.invoice.update({ where: { id }, data: { status: 'VOID' } });
      await this.activity.log(tx, {
        action: 'INVOICE_VOIDED',
        entityType: 'INVOICE',
        entityId: id,
        transportOrderId: invoice.transportOrderId,
        userId: user.id,
        fromStatus: invoice.status,
        toStatus: 'VOID',
        message: `Invoice ${invoice.invoiceNumber} voided`,
      });
    });
    await this.cache.invalidate('dashboard');
    return this.get(id);
  }

  private withBalance<T extends { totalCents: number; paidCents: number; dueDate: Date; status: string }>(invoice: T) {
    const balanceCents = invoice.totalCents - invoice.paidCents;
    const daysOverdue = balanceCents > 0 && invoice.status !== 'VOID' ? Math.max(0, Math.floor((Date.now() - invoice.dueDate.getTime()) / DAY)) : 0;
    return { ...invoice, balanceCents, daysOverdue };
  }
}
