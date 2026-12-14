import { Injectable } from '@nestjs/common';
import type { Prisma } from '@vtp/database';
import type { AuthUser } from '../common/auth.decorators';
import { PrismaService } from '../prisma/prisma.service';

/**
 * In-app notifications produced by the BullMQ worker. They are addressed to a role;
 * administrators see every role's feed.
 */
@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  private scope(user: AuthUser): Prisma.NotificationWhereInput {
    return user.role === 'ADMIN' ? {} : { targetRole: user.role };
  }

  async list(user: AuthUser, limit = 20) {
    const where = this.scope(user);
    const [items, unread] = await Promise.all([
      this.prisma.notification.findMany({ where, orderBy: { createdAt: 'desc' }, take: Math.min(limit, 50) }),
      this.prisma.notification.count({ where: { ...where, readAt: null } }),
    ]);
    return { items, unread };
  }

  async markRead(user: AuthUser, id: string) {
    await this.prisma.notification.updateMany({ where: { ...this.scope(user), id, readAt: null }, data: { readAt: new Date() } });
    return { ok: true };
  }

  async markAllRead(user: AuthUser) {
    const result = await this.prisma.notification.updateMany({ where: { ...this.scope(user), readAt: null }, data: { readAt: new Date() } });
    return { updated: result.count };
  }
}
