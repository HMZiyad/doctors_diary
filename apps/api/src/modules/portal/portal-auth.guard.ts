import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { ERROR_CODES } from '@dental-crm/shared';
import { and, eq, gt, isNull } from 'drizzle-orm';
import type { Request } from 'express';
import type { PortalAuthContext } from '../../common/auth/types';
import { AppException } from '../../common/filters/http-exception.filter';
import { verifyPortalToken } from '../../common/security/jwt';
import { getEnv } from '../../config/env';
import { DbService } from '../../db/db.service';
import { patientPortalSessions, patients } from '../../db/schema';

@Injectable()
export class PortalAuthGuard implements CanActivate {
  constructor(private readonly dbService: DbService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<Request & { portalUser?: PortalAuthContext }>();
    const authHeader = request.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppException(
        ERROR_CODES.UNAUTHORIZED,
        'Please sign in to the Patient Portal.',
        HttpStatus.UNAUTHORIZED,
      );
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      throw new AppException(
        ERROR_CODES.UNAUTHORIZED,
        'Please sign in to the Patient Portal.',
        HttpStatus.UNAUTHORIZED,
      );
    }

    let payload;
    try {
      payload = verifyPortalToken(token, getEnv().JWT_ACCESS_SECRET);
    } catch {
      throw new AppException(
        ERROR_CODES.UNAUTHORIZED,
        'Your portal session has expired. Please request a new code.',
        HttpStatus.UNAUTHORIZED,
      );
    }

    const active = await this.dbService.withClinic(payload.clinicId, async (tx) => {
      const [row] = await tx
        .select({
          sessionId: patientPortalSessions.id,
          patientId: patients.id,
          clinicId: patients.clinicId,
        })
        .from(patientPortalSessions)
        .innerJoin(
          patients,
          and(
            eq(patients.id, patientPortalSessions.patientId),
            eq(patients.clinicId, patientPortalSessions.clinicId),
          ),
        )
        .where(
          and(
            eq(patientPortalSessions.id, payload.sessionId),
            eq(patientPortalSessions.clinicId, payload.clinicId),
            eq(patientPortalSessions.patientId, payload.sub),
            isNull(patientPortalSessions.revokedAt),
            gt(patientPortalSessions.expiresAt, new Date()),
            isNull(patients.deletedAt),
          ),
        )
        .limit(1);
      return row ?? null;
    });

    if (!active) {
      throw new AppException(
        ERROR_CODES.UNAUTHORIZED,
        'Your portal session has expired or been revoked.',
        HttpStatus.UNAUTHORIZED,
      );
    }

    request.portalUser = {
      patientId: active.patientId,
      clinicId: active.clinicId,
      sessionId: active.sessionId,
    };
    return true;
  }
}
