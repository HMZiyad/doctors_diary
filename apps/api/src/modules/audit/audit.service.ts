import { Injectable } from '@nestjs/common';
import type {
  AuditAction,
  AuditLogEntry,
  AuditLogListResponse,
  AuditLogQueryInput,
} from '@dental-crm/shared';
import { and, desc, eq, sql, type SQL } from 'drizzle-orm';
import type { RequestMetadata } from '../../common/auth/types';
import { DbService, type AppDatabase } from '../../db/db.service';
import { auditLog, users } from '../../db/schema';

export interface AuditWriteInput {
  clinicId: string;
  userId?: string | null;
  entity: string;
  entityId: string;
  action: AuditAction;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  meta?: RequestMetadata;
}

@Injectable()
export class AuditService {
  constructor(private readonly dbService: DbService) {}

  async writeInTx(tx: AppDatabase, input: AuditWriteInput): Promise<void> {
    await tx.insert(auditLog).values({
      clinicId: input.clinicId,
      userId: input.userId ?? null,
      entity: input.entity,
      entityId: input.entityId,
      action: input.action,
      before: input.before ?? null,
      after: input.after ?? null,
      ip: input.meta?.ip ?? null,
      userAgent: input.meta?.userAgent ?? null,
      requestId: input.meta?.requestId ?? null,
    });
  }

  async log(input: AuditWriteInput): Promise<void> {
    await this.dbService.withClinic(input.clinicId, async (tx) => {
      await this.writeInTx(tx, input);
    });
  }

  async list(clinicId: string, query: AuditLogQueryInput): Promise<AuditLogListResponse> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const conditions: SQL[] = [eq(auditLog.clinicId, clinicId)];

      if (query.entity) {
        conditions.push(eq(auditLog.entity, query.entity));
      }
      if (query.action) {
        conditions.push(eq(auditLog.action, query.action));
      }
      if (query.userId) {
        conditions.push(eq(auditLog.userId, query.userId));
      }

      const whereClause = and(...conditions);

      const [rows, countRows] = await Promise.all([
        tx
          .select({
            id: auditLog.id,
            clinicId: auditLog.clinicId,
            userId: auditLog.userId,
            userName: users.name,
            userEmail: users.email,
            entity: auditLog.entity,
            entityId: auditLog.entityId,
            action: auditLog.action,
            before: auditLog.before,
            after: auditLog.after,
            ip: auditLog.ip,
            userAgent: auditLog.userAgent,
            requestId: auditLog.requestId,
            createdAt: auditLog.createdAt,
          })
          .from(auditLog)
          .leftJoin(users, eq(users.id, auditLog.userId))
          .where(whereClause)
          .orderBy(desc(auditLog.createdAt))
          .limit(query.limit)
          .offset(query.offset),
        tx
          .select({ count: sql<number>`count(*)::int` })
          .from(auditLog)
          .where(whereClause),
      ]);

      const items: AuditLogEntry[] = rows.map((row) => ({
        id: row.id,
        clinicId: row.clinicId,
        userId: row.userId,
        userName: row.userName ?? null,
        userEmail: row.userEmail ?? null,
        entity: row.entity,
        entityId: row.entityId,
        action: row.action,
        before: row.before ?? null,
        after: row.after ?? null,
        ip: row.ip,
        userAgent: row.userAgent,
        requestId: row.requestId,
        createdAt: row.createdAt.toISOString(),
      }));

      return {
        items,
        total: countRows[0]?.count ?? 0,
        limit: query.limit,
        offset: query.offset,
      };
    });
  }
}
