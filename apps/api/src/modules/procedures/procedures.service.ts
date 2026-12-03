import { HttpStatus, Injectable } from '@nestjs/common';
import {
  ERROR_CODES,
  type CreateProcedureInput,
  type ProcedureCatalogItem,
  type ProcedureQueryInput,
  type UpdateProcedureInput,
} from '@dental-crm/shared';
import { and, asc, eq, ilike, or, sql, type SQL } from 'drizzle-orm';
import type { RequestMetadata } from '../../common/auth/types';
import { AppException } from '../../common/filters/http-exception.filter';
import { DbService } from '../../db/db.service';
import { proceduresCatalog, type ProcedureCatalogRow } from '../../db/schema';
import { AuditService } from '../audit/audit.service';

function mapProcedure(row: ProcedureCatalogRow): ProcedureCatalogItem {
  return {
    id: row.id,
    clinicId: row.clinicId,
    code: row.code,
    name: row.name,
    category: row.category,
    description: row.description,
    defaultPrice: row.defaultPrice,
    estMaterialCost: row.estMaterialCost,
    estDurationMin: row.estDurationMin,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

@Injectable()
export class ProceduresService {
  constructor(
    private readonly dbService: DbService,
    private readonly auditService: AuditService,
  ) {}

  async list(clinicId: string, query: ProcedureQueryInput): Promise<ProcedureCatalogItem[]> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const conditions: SQL[] = [eq(proceduresCatalog.clinicId, clinicId)];

      if (!query.includeInactive) {
        conditions.push(eq(proceduresCatalog.isActive, true));
      }
      if (query.category) {
        conditions.push(eq(proceduresCatalog.category, query.category));
      }
      if (query.query) {
        const pattern = `%${query.query}%`;
        const searchCond = or(
          ilike(proceduresCatalog.code, pattern),
          ilike(proceduresCatalog.name, pattern),
        );
        if (searchCond) conditions.push(searchCond);
      }

      const rows = await tx
        .select()
        .from(proceduresCatalog)
        .where(and(...conditions))
        .orderBy(asc(proceduresCatalog.category), asc(proceduresCatalog.code));

      return rows.map(mapProcedure);
    });
  }

  async create(
    clinicId: string,
    actorUserId: string,
    input: CreateProcedureInput,
    meta: RequestMetadata,
  ): Promise<ProcedureCatalogItem> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const [existing] = await tx
        .select({ id: proceduresCatalog.id })
        .from(proceduresCatalog)
        .where(
          and(eq(proceduresCatalog.clinicId, clinicId), eq(proceduresCatalog.code, input.code)),
        )
        .limit(1);

      if (existing) {
        throw new AppException(
          ERROR_CODES.CONFLICT,
          `A procedure with code "${input.code}" already exists.`,
          HttpStatus.CONFLICT,
        );
      }

      const [created] = await tx
        .insert(proceduresCatalog)
        .values({
          clinicId,
          code: input.code,
          name: input.name,
          category: input.category,
          description: input.description ?? null,
          defaultPrice: input.defaultPrice,
          estMaterialCost: input.estMaterialCost,
          estDurationMin: input.estDurationMin,
          isActive: input.isActive,
        })
        .returning();

      if (!created) {
        throw new AppException(
          ERROR_CODES.INTERNAL_ERROR,
          'Unable to create procedure.',
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      const mapped = mapProcedure(created);
      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'procedure',
        entityId: created.id,
        action: 'create',
        after: mapped as unknown as Record<string, unknown>,
        meta,
      });

      return mapped;
    });
  }

  async update(
    clinicId: string,
    actorUserId: string,
    id: string,
    input: UpdateProcedureInput,
    meta: RequestMetadata,
  ): Promise<ProcedureCatalogItem> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const [existing] = await tx
        .select()
        .from(proceduresCatalog)
        .where(and(eq(proceduresCatalog.id, id), eq(proceduresCatalog.clinicId, clinicId)))
        .limit(1);

      if (!existing) {
        throw new AppException(ERROR_CODES.NOT_FOUND, 'Procedure not found.', HttpStatus.NOT_FOUND);
      }

      if (input.code && input.code !== existing.code) {
        const [dup] = await tx
          .select({ id: proceduresCatalog.id })
          .from(proceduresCatalog)
          .where(
            and(
              eq(proceduresCatalog.clinicId, clinicId),
              eq(proceduresCatalog.code, input.code),
              sql`${proceduresCatalog.id} <> ${id}`,
            ),
          )
          .limit(1);

        if (dup) {
          throw new AppException(
            ERROR_CODES.CONFLICT,
            `Procedure code "${input.code}" is already in use.`,
            HttpStatus.CONFLICT,
          );
        }
      }

      const [updated] = await tx
        .update(proceduresCatalog)
        .set({
          ...(input.code !== undefined ? { code: input.code } : {}),
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.category !== undefined ? { category: input.category } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(input.defaultPrice !== undefined ? { defaultPrice: input.defaultPrice } : {}),
          ...(input.estMaterialCost !== undefined
            ? { estMaterialCost: input.estMaterialCost }
            : {}),
          ...(input.estDurationMin !== undefined ? { estDurationMin: input.estDurationMin } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          updatedAt: new Date(),
        })
        .where(and(eq(proceduresCatalog.id, id), eq(proceduresCatalog.clinicId, clinicId)))
        .returning();

      if (!updated) {
        throw new AppException(ERROR_CODES.NOT_FOUND, 'Procedure not found.', HttpStatus.NOT_FOUND);
      }

      const mapped = mapProcedure(updated);
      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'procedure',
        entityId: id,
        action: 'update',
        before: mapProcedure(existing) as unknown as Record<string, unknown>,
        after: mapped as unknown as Record<string, unknown>,
        meta,
      });

      return mapped;
    });
  }

  async archive(
    clinicId: string,
    actorUserId: string,
    id: string,
    meta: RequestMetadata,
  ): Promise<void> {
    await this.dbService.withClinic(clinicId, async (tx) => {
      const [existing] = await tx
        .select()
        .from(proceduresCatalog)
        .where(and(eq(proceduresCatalog.id, id), eq(proceduresCatalog.clinicId, clinicId)))
        .limit(1);

      if (!existing) {
        throw new AppException(ERROR_CODES.NOT_FOUND, 'Procedure not found.', HttpStatus.NOT_FOUND);
      }

      await tx
        .update(proceduresCatalog)
        .set({ isActive: false, updatedAt: new Date() })
        .where(and(eq(proceduresCatalog.id, id), eq(proceduresCatalog.clinicId, clinicId)));

      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'procedure',
        entityId: id,
        action: 'delete',
        before: mapProcedure(existing) as unknown as Record<string, unknown>,
        meta,
      });
    });
  }
}
