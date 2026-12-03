import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ERROR_CODES } from '@dental-crm/shared';
import { and, eq, gt, isNull } from 'drizzle-orm';
import type { Request } from 'express';
import { getEnv } from '../../config/env';
import { DbService } from '../../db/db.service';
import { userSessions, users } from '../../db/schema';
import { AppException } from '../filters/http-exception.filter';
import { verifyAccessToken } from '../security/jwt';
import { IS_PUBLIC_KEY } from './decorators';
import type { AuthContext } from './types';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly dbService: DbService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request & { user?: AuthContext }>();
    const authHeader = request.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppException(
        ERROR_CODES.UNAUTHORIZED,
        'Please sign in to continue.',
        HttpStatus.UNAUTHORIZED,
      );
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      throw new AppException(
        ERROR_CODES.UNAUTHORIZED,
        'Please sign in to continue.',
        HttpStatus.UNAUTHORIZED,
      );
    }

    let payload;
    try {
      payload = verifyAccessToken(token, getEnv().JWT_ACCESS_SECRET);
    } catch {
      throw new AppException(
        ERROR_CODES.UNAUTHORIZED,
        'Your session has expired. Please sign in again.',
        HttpStatus.UNAUTHORIZED,
      );
    }

    const activeUser = await this.dbService.withClinic(payload.clinicId, async (tx) => {
      const rows = await tx
        .select({
          userId: users.id,
          clinicId: users.clinicId,
          role: users.role,
          email: users.email,
          sessionId: userSessions.id,
        })
        .from(userSessions)
        .innerJoin(users, eq(users.id, userSessions.userId))
        .where(
          and(
            eq(userSessions.id, payload.sessionId),
            eq(userSessions.userId, payload.sub),
            eq(userSessions.clinicId, payload.clinicId),
            isNull(userSessions.revokedAt),
            gt(userSessions.expiresAt, new Date()),
            eq(users.isActive, true),
            isNull(users.deletedAt),
          ),
        )
        .limit(1);
      return rows[0] ?? null;
    });

    if (!activeUser) {
      throw new AppException(
        ERROR_CODES.SESSION_REVOKED,
        'Your session is no longer active. Please sign in again.',
        HttpStatus.UNAUTHORIZED,
      );
    }

    request.user = {
      userId: activeUser.userId,
      clinicId: activeUser.clinicId,
      role: activeUser.role,
      email: activeUser.email,
      sessionId: activeUser.sessionId,
    };

    return true;
  }
}
