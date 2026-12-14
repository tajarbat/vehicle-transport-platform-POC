import { Injectable } from '@nestjs/common';
import type { Prisma } from '@vtp/database';
import { PrismaService } from '../prisma/prisma.service';
import { pageArgs, paginated } from '../common/pagination.dto';
import type { ActivityQueryDto } from './activity.dto';

type Db = PrismaService | Prisma.TransactionClient;

export interface ActivityEntry {
  action: string;
  entityType: 'VEHICLE' | 'INSPECTION' | 'DISPATCH' | 'TRANSPORT_ORDER' | 'INVOICE' | 'DRIVER' | 'USER';
  entityId: string;
  message: string;
  userId?: string | null;
  vehicleId?: string | null;
  dispatchId?: string | null;
  transportOrderId?: string | null;
  fromStatus?: string | null;
  toStatus?: string | null;
  metadata?: Prisma.InputJsonValue;
}

/** Append-only audit trail shared by every module. */
@Injectable()
export class ActivityService {
  constructor(private readonly prisma: PrismaService) {}

  log(db: Db, entry: ActivityEntry) {
    return db.activityLog.create({ data: entry });
  }

  async list(query: ActivityQueryDto) {
    const where: Prisma.ActivityLogWhereInput = {
      ...(query.entityType ? { entityType: query.entityType } : {}),
      ...(query.vehicleId ? { vehicleId: query.vehicleId } : {}),
      ...(query.dispatchId ? { dispatchId: query.dispatchId } : {}),
      ...(query.transportOrderId ? { transportOrderId: query.transportOrderId } : {}),
      ...(query.search ? { message: { contains: query.search, mode: 'insensitive' } } : {}),
    };
    const [data, total] = await Promise.all([
      this.prisma.activityLog.findMany({
        where,
        orderBy: { createdAt: query.sortOrder },
        include: {
          user: { select: { id: true, firstName: true, lastName: true, role: { select: { name: true } } } },
          vehicle: { select: { id: true, stockNumber: true, make: true, model: true, year: true } },
        },
        ...pageArgs(query),
      }),
      this.prisma.activityLog.count({ where }),
    ]);
    return paginated(data, total, query);
  }
}
