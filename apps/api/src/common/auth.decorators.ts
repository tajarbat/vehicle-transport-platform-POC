import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { RoleName } from '@vtp/shared';

export interface AuthUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: RoleName;
  warehouseId: string | null;
}

export const IS_PUBLIC = 'isPublic';
export const ROLES_KEY = 'roles';

/** Opt a route out of JWT authentication. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** Restrict a controller or route to the given roles. Administrators are always allowed. */
export const Roles = (...roles: RoleName[]) => SetMetadata(ROLES_KEY, roles);

export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext): AuthUser => {
  const request = ctx.switchToHttp().getRequest<{ user: AuthUser }>();
  return request.user;
});
