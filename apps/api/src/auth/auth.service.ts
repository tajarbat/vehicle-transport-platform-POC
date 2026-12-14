import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { compare } from 'bcryptjs';
import { ROLE_HOME } from '@vtp/shared';
import { PrismaService } from '../prisma/prisma.service';
import type { LoginDto } from './auth.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase().trim() },
      include: { role: true },
    });
    // Same error for unknown user and bad password to avoid account enumeration.
    const valid = user ? await compare(dto.password, user.passwordHash) : false;
    if (!user || !valid || !user.isActive) throw new UnauthorizedException('Invalid email or password');

    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    const accessToken = await this.jwt.signAsync({ sub: user.id, role: user.role.name });
    return { accessToken, user: await this.me(user.id) };
  }

  async me(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        title: true,
        phone: true,
        lastLoginAt: true,
        role: { select: { name: true, label: true } },
        warehouse: { select: { id: true, code: true, name: true } },
      },
    });
    return { ...user, home: ROLE_HOME[user.role.name] };
  }
}
