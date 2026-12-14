import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { hash } from 'bcryptjs';
import { ActivityService } from '../activity/activity.service';
import type { AuthUser } from '../common/auth.decorators';
import { PrismaService } from '../prisma/prisma.service';
import type { CreateUserDto, UpdateUserDto } from './users.dto';

const SAFE_SELECT = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  title: true,
  phone: true,
  isActive: true,
  lastLoginAt: true,
  createdAt: true,
  role: { select: { name: true, label: true } },
  warehouse: { select: { id: true, code: true, name: true } },
} as const;

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityService,
  ) {}

  list() {
    return this.prisma.user.findMany({ orderBy: [{ role: { name: 'asc' } }, { lastName: 'asc' }], select: SAFE_SELECT });
  }

  roles() {
    return this.prisma.role.findMany({ orderBy: { name: 'asc' }, include: { _count: { select: { users: true } } } });
  }

  async create(dto: CreateUserDto, actor: AuthUser) {
    if (await this.prisma.user.findUnique({ where: { email: dto.email } })) throw new ConflictException('Email is already in use');
    const role = await this.prisma.role.findUniqueOrThrow({ where: { name: dto.role } });
    const user = await this.prisma.user.create({
      data: {
        email: dto.email,
        firstName: dto.firstName,
        lastName: dto.lastName,
        title: dto.title ?? null,
        roleId: role.id,
        warehouseId: dto.warehouseId ?? null,
        passwordHash: await hash(dto.password, 12),
      },
      select: SAFE_SELECT,
    });
    await this.activity.log(this.prisma, {
      action: 'USER_CREATED',
      entityType: 'USER',
      entityId: user.id,
      userId: actor.id,
      message: `User ${user.email} created with role ${role.label}`,
    });
    return user;
  }

  async update(id: string, dto: UpdateUserDto, actor: AuthUser) {
    const existing = await this.prisma.user.findUnique({ where: { id }, include: { role: true } });
    if (!existing) throw new NotFoundException('User not found');
    if (id === actor.id && (dto.isActive === false || (dto.role && dto.role !== 'ADMIN'))) {
      throw new BadRequestException('You cannot deactivate or demote your own account');
    }
    const role = dto.role ? await this.prisma.role.findUniqueOrThrow({ where: { name: dto.role } }) : null;
    const user = await this.prisma.user.update({
      where: { id },
      data: {
        ...(role ? { roleId: role.id } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        ...(dto.title !== undefined ? { title: dto.title } : {}),
        ...(dto.warehouseId !== undefined ? { warehouseId: dto.warehouseId } : {}),
        ...(dto.password ? { passwordHash: await hash(dto.password, 12) } : {}),
      },
      select: SAFE_SELECT,
    });
    const changes = [
      role && role.name !== existing.role.name ? `role → ${role.label}` : null,
      dto.isActive !== undefined && dto.isActive !== existing.isActive ? (dto.isActive ? 'reactivated' : 'deactivated') : null,
      dto.password ? 'password reset' : null,
    ].filter(Boolean);
    if (changes.length) {
      await this.activity.log(this.prisma, {
        action: 'USER_UPDATED',
        entityType: 'USER',
        entityId: id,
        userId: actor.id,
        message: `User ${user.email} updated: ${changes.join(', ')}`,
      });
    }
    return user;
  }
}
