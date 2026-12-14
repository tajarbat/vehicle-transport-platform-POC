import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@vtp/database';
import { DRIVER_STATUSES } from '@vtp/shared';
import { ActivityService } from '../activity/activity.service';
import type { AuthUser } from '../common/auth.decorators';
import { csvEnum, pageArgs, paginated } from '../common/pagination.dto';
import { PrismaService } from '../prisma/prisma.service';
import { CacheService } from '../redis/redis.module';
import type { DriverQueryDto, UpdateDriverStatusDto } from './drivers.dto';

const ACTIVE_DISPATCH = {
  where: { status: { in: ['SCHEDULED', 'IN_TRANSIT'] } },
  orderBy: { scheduledAt: 'asc' },
  take: 1,
  select: {
    id: true,
    dispatchNumber: true,
    status: true,
    originCity: true,
    destinationCity: true,
    destinationProvince: true,
    scheduledAt: true,
    estimatedArrivalAt: true,
    _count: { select: { vehicles: true } },
  },
} satisfies Prisma.Driver$dispatchesArgs;

@Injectable()
export class DriversService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityService,
    private readonly cache: CacheService,
  ) {}

  async list(query: DriverQueryDto) {
    const statuses = csvEnum(query.status, DRIVER_STATUSES);
    const where: Prisma.DriverWhereInput = {
      ...(statuses ? { status: { in: statuses } } : {}),
      ...(query.search
        ? {
            OR: [
              { firstName: { contains: query.search, mode: 'insensitive' } },
              { lastName: { contains: query.search, mode: 'insensitive' } },
              { truckUnit: { contains: query.search, mode: 'insensitive' } },
              { homeBase: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const since = new Date(Date.now() - 30 * 24 * 3600 * 1000);
    const [rows, total] = await Promise.all([
      this.prisma.driver.findMany({
        where,
        orderBy: [{ status: 'asc' }, { lastName: 'asc' }],
        include: {
          dispatches: ACTIVE_DISPATCH,
          _count: { select: { dispatches: { where: { status: 'DELIVERED', deliveredAt: { gte: since } } } } },
        },
        ...pageArgs(query),
      }),
      this.prisma.driver.count({ where }),
    ]);
    const data = rows.map(({ dispatches, _count, ...d }) => ({ ...d, activeDispatch: dispatches[0] ?? null, deliveredLast30Days: _count.dispatches }));
    return paginated(data, total, query);
  }

  async get(id: string) {
    const driver = await this.prisma.driver.findUnique({
      where: { id },
      include: {
        dispatches: {
          orderBy: { scheduledAt: 'desc' },
          take: 25,
          include: { transportOrder: { select: { orderNumber: true, customer: { select: { name: true } } } }, _count: { select: { vehicles: true } } },
        },
      },
    });
    if (!driver) throw new NotFoundException('Driver not found');
    return driver;
  }

  async updateStatus(id: string, dto: UpdateDriverStatusDto, user: AuthUser) {
    const driver = await this.prisma.driver.findUnique({ where: { id } });
    if (!driver) throw new NotFoundException('Driver not found');
    if (driver.status === 'ASSIGNED' || driver.status === 'ON_TRIP') {
      throw new BadRequestException('Driver has an active dispatch; complete or cancel it first');
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.driver.update({ where: { id }, data: { status: dto.status } });
      await this.activity.log(tx, {
        action: 'DRIVER_STATUS_CHANGED',
        entityType: 'DRIVER',
        entityId: id,
        userId: user.id,
        fromStatus: driver.status,
        toStatus: dto.status,
        message: `${driver.firstName} ${driver.lastName} marked ${dto.status === 'AVAILABLE' ? 'available' : 'off duty'}`,
      });
    });
    await this.cache.invalidate('dashboard');
    return this.get(id);
  }
}
