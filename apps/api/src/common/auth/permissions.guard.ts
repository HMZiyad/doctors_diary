import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ERROR_CODES, hasPermission, type Permission } from '@dental-crm/shared';
import { AppException } from '../filters/http-exception.filter';
import { REQUIRED_PERMISSIONS_KEY } from './decorators';
import type { AuthContext } from './types';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredPermissions = this.reflector.getAllAndOverride<Permission[] | undefined>(
      REQUIRED_PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredPermissions || requiredPermissions.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<{ user?: AuthContext }>();
    const user = request.user;
    if (!user) {
      throw new AppException(
        ERROR_CODES.UNAUTHORIZED,
        'Please sign in to continue.',
        HttpStatus.UNAUTHORIZED,
      );
    }

    const allowed = requiredPermissions.every((perm) => hasPermission(user.role, perm));
    if (!allowed) {
      throw new AppException(
        ERROR_CODES.FORBIDDEN,
        "You don't have permission to perform this action. Ask your clinic owner if you need access.",
        HttpStatus.FORBIDDEN,
      );
    }

    return true;
  }
}
