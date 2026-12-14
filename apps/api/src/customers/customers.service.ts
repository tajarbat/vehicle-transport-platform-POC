import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@vtp/database';
import { pageArgs, paginated, type PaginationQueryDto } from '../common/pagination.dto';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class CustomersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: PaginationQueryDto) {
    const where: Prisma.CustomerWhereInput = query.search
      ? {
          OR: [
            { name: { contains: query.search, mode: 'insensitive' } },
            { code: { contains: query.search, mode: 'insensitive' } },
            { contactName: { contains: query.search, mode: 'insensitive' } },
            { city: { contains: query.search, mode: 'insensitive' } },
          ],
        }
      : {};
    const [rows, total] = await Promise.all([
      this.prisma.customer.findMany({
        where,
        orderBy: { name: 'asc' },
        include: {
          invoices: { where: { status: { in: ['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'] } }, select: { totalCents: true, paidCents: true, status: true } },
          _count: { select: { orders: true } },
        },
        ...pageArgs(query),
      }),
      this.prisma.customer.count({ where }),
    ]);
    const data = rows.map(({ invoices, ...c }) => ({
      ...c,
      outstandingCents: invoices.reduce((s, i) => s + i.totalCents - i.paidCents, 0),
      overdueInvoices: invoices.filter((i) => i.status === 'OVERDUE').length,
    }));
    return paginated(data, total, query);
  }

  async get(id: string) {
    const customer = await this.prisma.customer.findUnique({
      where: { id },
      include: {
        orders: { orderBy: { createdAt: 'desc' }, take: 25, include: { _count: { select: { vehicles: true } } } },
        invoices: { orderBy: { issueDate: 'desc' }, take: 25 },
      },
    });
    if (!customer) throw new NotFoundException('Customer not found');
    return customer;
  }
}
