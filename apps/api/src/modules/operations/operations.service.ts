import { HttpStatus, Injectable } from '@nestjs/common';
import {
  ERROR_CODES,
  EXPENSE_CATEGORIES,
  addMoney,
  assertMinorUnits,
  type CreateEquipmentInput,
  type CreateExpenseInput,
  type CreateInventoryItemInput,
  type CreateLabCaseInput,
  type CreateMaintenanceLogInput,
  type EquipmentMaintenanceLogRecord,
  type EquipmentRecord,
  type ExpenseCategory,
  type ExpenseListResponse,
  type ExpenseQueryInput,
  type ExpenseRecord,
  type ExpenseSummaryResponse,
  type InventoryItemRecord,
  type LabCaseRecord,
  type OperationsAlertsSummary,
  type RecordStockMovementInput,
  type StockMovementRecord,
  type UpdateEquipmentInput,
  type UpdateInventoryItemInput,
  type UpdateLabCaseInput,
} from '@dental-crm/shared';
import {
  and,
  asc,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  isNull,
  lte,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import type { RequestMetadata } from '../../common/auth/types';
import { AppException } from '../../common/filters/http-exception.filter';
import { DbService, type AppDatabase } from '../../db/db.service';
import {
  clinics,
  equipment,
  equipmentMaintenanceLogs,
  expenses,
  inventoryItems,
  labCases,
  patients,
  stockMovements,
  users,
  type EquipmentRow,
  type ExpenseRow,
  type InventoryItemRow,
  type LabCaseRow,
} from '../../db/schema';
import { AuditService } from '../audit/audit.service';

function todayYmd(): string {
  return new Date().toISOString().slice(0, 10);
}

function addDaysToYmd(baseYmd: string, days: number): string {
  const d = new Date(`${baseYmd}T12:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function mapEquipment(row: EquipmentRow, today: string, plus30: string): EquipmentRecord {
  const warrantyExpired = Boolean(row.warrantyExpiry && row.warrantyExpiry < today);
  const warrantyExpiringSoon = Boolean(
    row.warrantyExpiry && row.warrantyExpiry >= today && row.warrantyExpiry <= plus30,
  );
  const maintenanceOverdue = Boolean(
    row.status !== 'retired' &&
    ((row.nextMaintenanceDate && row.nextMaintenanceDate < today) ||
      row.status === 'maintenance_due'),
  );
  return {
    id: row.id,
    clinicId: row.clinicId,
    name: row.name,
    model: row.model,
    serialNumber: row.serialNumber,
    supplier: row.supplier,
    chairId: row.chairId,
    purchaseDate: row.purchaseDate,
    purchaseCost: row.purchaseCost,
    warrantyExpiry: row.warrantyExpiry,
    maintenanceIntervalDays: row.maintenanceIntervalDays,
    nextMaintenanceDate: row.nextMaintenanceDate,
    status: row.status,
    warrantyExpired,
    warrantyExpiringSoon,
    maintenanceOverdue,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapExpense(row: ExpenseRow, recorderName: string | null): ExpenseRecord {
  return {
    id: row.id,
    clinicId: row.clinicId,
    category: row.category,
    amount: row.amount,
    expenseDate: row.expenseDate,
    vendorName: row.vendorName,
    description: row.description,
    paymentMethod: row.paymentMethod,
    reference: row.reference,
    receiptFileId: row.receiptFileId,
    recurrence: row.recurrence,
    notes: row.notes,
    recordedBy: row.recordedBy,
    recordedByName: recorderName,
    createdAt: row.createdAt.toISOString(),
  };
}

function mapLabCase(
  row: LabCaseRow,
  patientInfo: { name: string; chartNumber: string } | null,
  today: string,
): LabCaseRecord {
  const isOverdue = Boolean(
    row.dueDate && row.dueDate < today && row.status !== 'received' && row.status !== 'fitted',
  );
  return {
    id: row.id,
    clinicId: row.clinicId,
    patientId: row.patientId,
    patientName: patientInfo?.name ?? null,
    patientChartNumber: patientInfo?.chartNumber ?? null,
    labVendorName: row.labVendorName,
    caseType: row.caseType,
    toothCodes: row.toothCodes ?? [],
    shade: row.shade,
    instructions: row.instructions,
    cost: row.cost,
    status: row.status,
    sentDate: row.sentDate,
    dueDate: row.dueDate,
    receivedDate: row.receivedDate,
    fittedDate: row.fittedDate,
    remakeReason: row.remakeReason,
    isOverdue,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

@Injectable()
export class OperationsService {
  constructor(
    private readonly dbService: DbService,
    private readonly auditService: AuditService,
  ) {}

  async getAlertsSummary(clinicId: string): Promise<OperationsAlertsSummary> {
    const [items, equipList, labList] = await Promise.all([
      this.listInventory(clinicId),
      this.listEquipment(clinicId),
      this.listLabCases(clinicId),
    ]);

    return {
      lowStockCount: items.filter((i) => i.isActive && i.isLowStock).length,
      expiringInventoryCount: items.filter((i) => i.isActive && i.hasExpiringSoon).length,
      overdueMaintenanceCount: equipList.filter((e) => e.maintenanceOverdue).length,
      overdueLabCasesCount: labList.filter((l) => l.isOverdue).length,
    };
  }

  // ---- Expenses ----

  async getExpenseSummary(clinicId: string): Promise<ExpenseSummaryResponse> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const [clinicRow] = await tx
        .select({ currency: clinics.currency })
        .from(clinics)
        .where(eq(clinics.id, clinicId))
        .limit(1);

      const monthPrefix = `${todayYmd().slice(0, 7)}-`;
      const rows = await tx
        .select({
          category: expenses.category,
          amount: expenses.amount,
        })
        .from(expenses)
        .where(
          and(
            eq(expenses.clinicId, clinicId),
            isNull(expenses.deletedAt),
            ilike(expenses.expenseDate, `${monthPrefix}%`),
          ),
        );

      const byCat = new Map<ExpenseCategory, number>();
      for (const cat of EXPENSE_CATEGORIES) {
        byCat.set(cat, 0);
      }
      for (const r of rows) {
        byCat.set(r.category, addMoney(byCat.get(r.category) ?? 0, r.amount));
      }

      const byCategory = [...byCat.entries()]
        .map(([category, total]) => ({ category, total }))
        .filter((entry) => entry.total > 0);

      return {
        currency: clinicRow?.currency ?? 'USD',
        monthTotal: addMoney(...rows.map((r) => r.amount)),
        byCategory,
      };
    });
  }

  async listExpenses(clinicId: string, query: ExpenseQueryInput): Promise<ExpenseListResponse> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const conditions: SQL[] = [eq(expenses.clinicId, clinicId), isNull(expenses.deletedAt)];

      if (query.category) {
        conditions.push(eq(expenses.category, query.category));
      }
      if (query.from) {
        conditions.push(gte(expenses.expenseDate, query.from));
      }
      if (query.to) {
        conditions.push(lte(expenses.expenseDate, query.to));
      }
      if (query.query?.trim()) {
        const pattern = `%${query.query.trim()}%`;
        const searchCond = or(
          ilike(expenses.vendorName, pattern),
          ilike(expenses.description, pattern),
          ilike(expenses.reference, pattern),
        );
        if (searchCond) conditions.push(searchCond);
      }

      const whereClause = and(...conditions);

      const [rows, countRows] = await Promise.all([
        tx
          .select({
            expense: expenses,
            recorderName: users.name,
          })
          .from(expenses)
          .leftJoin(users, eq(users.id, expenses.recordedBy))
          .where(whereClause)
          .orderBy(desc(expenses.expenseDate), desc(expenses.createdAt))
          .limit(query.limit)
          .offset(query.offset),
        tx
          .select({ count: sql<number>`count(*)::int` })
          .from(expenses)
          .where(whereClause),
      ]);

      return {
        items: rows.map((r) => mapExpense(r.expense, r.recorderName ?? null)),
        total: countRows[0]?.count ?? 0,
        limit: query.limit,
        offset: query.offset,
      };
    });
  }

  async createExpense(
    clinicId: string,
    actorUserId: string,
    input: CreateExpenseInput,
    meta: RequestMetadata,
  ): Promise<ExpenseRecord> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const amount = assertMinorUnits(input.amount, 'amount');
      const [created] = await tx
        .insert(expenses)
        .values({
          clinicId,
          category: input.category,
          amount,
          expenseDate: input.expenseDate,
          vendorName: input.vendorName ?? null,
          description: input.description ?? null,
          paymentMethod: input.paymentMethod,
          reference: input.reference ?? null,
          receiptFileId: input.receiptFileId ?? null,
          recurrence: input.recurrence,
          notes: input.notes ?? null,
          recordedBy: actorUserId,
        })
        .returning();

      if (!created) {
        throw new AppException(
          ERROR_CODES.INTERNAL_ERROR,
          'Could not record expense.',
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'expense',
        entityId: created.id,
        action: 'create',
        after: {
          category: input.category,
          amount,
          expenseDate: input.expenseDate,
          vendorName: input.vendorName ?? null,
        },
        meta,
      });

      const [actor] = await tx
        .select({ name: users.name })
        .from(users)
        .where(eq(users.id, actorUserId))
        .limit(1);

      return mapExpense(created, actor?.name ?? null);
    });
  }

  async deleteExpense(
    clinicId: string,
    actorUserId: string,
    id: string,
    meta: RequestMetadata,
  ): Promise<void> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const [row] = await tx
        .select()
        .from(expenses)
        .where(
          and(eq(expenses.id, id), eq(expenses.clinicId, clinicId), isNull(expenses.deletedAt)),
        )
        .limit(1);

      if (!row) {
        throw new AppException(ERROR_CODES.NOT_FOUND, 'Expense not found.', HttpStatus.NOT_FOUND);
      }

      await tx
        .update(expenses)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(and(eq(expenses.id, id), eq(expenses.clinicId, clinicId)));

      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'expense',
        entityId: id,
        action: 'delete',
        before: { category: row.category, amount: row.amount, expenseDate: row.expenseDate },
        meta,
      });
    });
  }

  // ---- Equipment & Maintenance ----

  async listEquipment(clinicId: string): Promise<EquipmentRecord[]> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const rows = await tx
        .select()
        .from(equipment)
        .where(eq(equipment.clinicId, clinicId))
        .orderBy(asc(equipment.name));

      const today = todayYmd();
      const plus30 = addDaysToYmd(today, 30);
      return rows.map((r) => mapEquipment(r, today, plus30));
    });
  }

  async createEquipment(
    clinicId: string,
    actorUserId: string,
    input: CreateEquipmentInput,
    meta: RequestMetadata,
  ): Promise<EquipmentRecord> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const [created] = await tx
        .insert(equipment)
        .values({
          clinicId,
          name: input.name,
          model: input.model ?? null,
          serialNumber: input.serialNumber ?? null,
          supplier: input.supplier ?? null,
          chairId: input.chairId ?? null,
          purchaseDate: input.purchaseDate ?? null,
          purchaseCost: assertMinorUnits(input.purchaseCost ?? 0, 'purchaseCost'),
          warrantyExpiry: input.warrantyExpiry ?? null,
          maintenanceIntervalDays: input.maintenanceIntervalDays ?? null,
          nextMaintenanceDate: input.nextMaintenanceDate ?? null,
          status: input.status,
          notes: input.notes ?? null,
        })
        .returning();

      if (!created) {
        throw new AppException(
          ERROR_CODES.INTERNAL_ERROR,
          'Could not create equipment record.',
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'equipment',
        entityId: created.id,
        action: 'create',
        after: { name: created.name, serialNumber: created.serialNumber },
        meta,
      });

      const today = todayYmd();
      return mapEquipment(created, today, addDaysToYmd(today, 30));
    });
  }

  async updateEquipment(
    clinicId: string,
    actorUserId: string,
    id: string,
    input: UpdateEquipmentInput,
    meta: RequestMetadata,
  ): Promise<EquipmentRecord> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const [existing] = await tx
        .select()
        .from(equipment)
        .where(and(eq(equipment.id, id), eq(equipment.clinicId, clinicId)))
        .limit(1);

      if (!existing) {
        throw new AppException(ERROR_CODES.NOT_FOUND, 'Equipment not found.', HttpStatus.NOT_FOUND);
      }

      const [updated] = await tx
        .update(equipment)
        .set({
          name: input.name ?? existing.name,
          model: input.model !== undefined ? input.model : existing.model,
          serialNumber:
            input.serialNumber !== undefined ? input.serialNumber : existing.serialNumber,
          supplier: input.supplier !== undefined ? input.supplier : existing.supplier,
          chairId: input.chairId !== undefined ? input.chairId : existing.chairId,
          purchaseDate:
            input.purchaseDate !== undefined ? input.purchaseDate : existing.purchaseDate,
          purchaseCost:
            input.purchaseCost !== undefined
              ? assertMinorUnits(input.purchaseCost, 'purchaseCost')
              : existing.purchaseCost,
          warrantyExpiry:
            input.warrantyExpiry !== undefined ? input.warrantyExpiry : existing.warrantyExpiry,
          maintenanceIntervalDays:
            input.maintenanceIntervalDays !== undefined
              ? input.maintenanceIntervalDays
              : existing.maintenanceIntervalDays,
          nextMaintenanceDate:
            input.nextMaintenanceDate !== undefined
              ? input.nextMaintenanceDate
              : existing.nextMaintenanceDate,
          status: input.status ?? existing.status,
          notes: input.notes !== undefined ? input.notes : existing.notes,
          updatedAt: new Date(),
        })
        .where(and(eq(equipment.id, id), eq(equipment.clinicId, clinicId)))
        .returning();

      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'equipment',
        entityId: id,
        action: 'update',
        after: { status: updated?.status },
        meta,
      });

      const today = todayYmd();
      return mapEquipment(updated ?? existing, today, addDaysToYmd(today, 30));
    });
  }

  async listMaintenanceLogs(
    clinicId: string,
    equipmentId: string,
  ): Promise<EquipmentMaintenanceLogRecord[]> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      await this.ensureEquipmentExists(tx, clinicId, equipmentId);

      const rows = await tx
        .select({
          log: equipmentMaintenanceLogs,
          recorderName: users.name,
        })
        .from(equipmentMaintenanceLogs)
        .leftJoin(users, eq(users.id, equipmentMaintenanceLogs.recordedBy))
        .where(
          and(
            eq(equipmentMaintenanceLogs.clinicId, clinicId),
            eq(equipmentMaintenanceLogs.equipmentId, equipmentId),
          ),
        )
        .orderBy(
          desc(equipmentMaintenanceLogs.serviceDate),
          desc(equipmentMaintenanceLogs.createdAt),
        );

      return rows.map((r) => ({
        id: r.log.id,
        clinicId: r.log.clinicId,
        equipmentId: r.log.equipmentId,
        serviceDate: r.log.serviceDate,
        technician: r.log.technician,
        cost: r.log.cost,
        summary: r.log.summary,
        recordedBy: r.log.recordedBy,
        recordedByName: r.recorderName ?? null,
        createdAt: r.log.createdAt.toISOString(),
      }));
    });
  }

  async recordMaintenance(
    clinicId: string,
    actorUserId: string,
    equipmentId: string,
    input: CreateMaintenanceLogInput,
    meta: RequestMetadata,
  ): Promise<{ equipment: EquipmentRecord; log: EquipmentMaintenanceLogRecord }> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const equip = await this.ensureEquipmentExists(tx, clinicId, equipmentId);

      const cost = assertMinorUnits(input.cost ?? 0, 'cost');
      const [createdLog] = await tx
        .insert(equipmentMaintenanceLogs)
        .values({
          clinicId,
          equipmentId,
          serviceDate: input.serviceDate,
          technician: input.technician ?? null,
          cost,
          summary: input.summary,
          recordedBy: actorUserId,
        })
        .returning();

      if (!createdLog) {
        throw new AppException(
          ERROR_CODES.INTERNAL_ERROR,
          'Could not record maintenance log.',
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      const computedNext =
        input.nextMaintenanceDate ??
        (equip.maintenanceIntervalDays
          ? addDaysToYmd(input.serviceDate, equip.maintenanceIntervalDays)
          : equip.nextMaintenanceDate);

      const [updatedEquip] = await tx
        .update(equipment)
        .set({
          nextMaintenanceDate: computedNext,
          status: equip.status === 'retired' ? 'retired' : 'active',
          updatedAt: new Date(),
        })
        .where(and(eq(equipment.id, equipmentId), eq(equipment.clinicId, clinicId)))
        .returning();

      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'equipment_maintenance',
        entityId: createdLog.id,
        action: 'create',
        after: {
          equipmentId,
          serviceDate: input.serviceDate,
          nextMaintenanceDate: computedNext,
          cost,
        },
        meta,
      });

      const [actor] = await tx
        .select({ name: users.name })
        .from(users)
        .where(eq(users.id, actorUserId))
        .limit(1);

      const today = todayYmd();
      return {
        equipment: mapEquipment(updatedEquip ?? equip, today, addDaysToYmd(today, 30)),
        log: {
          id: createdLog.id,
          clinicId: createdLog.clinicId,
          equipmentId: createdLog.equipmentId,
          serviceDate: createdLog.serviceDate,
          technician: createdLog.technician,
          cost: createdLog.cost,
          summary: createdLog.summary,
          recordedBy: createdLog.recordedBy,
          recordedByName: actor?.name ?? null,
          createdAt: createdLog.createdAt.toISOString(),
        },
      };
    });
  }

  // ---- Inventory & Consumables ----

  async listInventory(clinicId: string): Promise<InventoryItemRecord[]> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const items = await tx
        .select()
        .from(inventoryItems)
        .where(eq(inventoryItems.clinicId, clinicId))
        .orderBy(asc(inventoryItems.name));

      const hydrated = await this.hydrateInventoryInTx(tx, clinicId, items);
      // Surface low-stock items first per UI/UX Doc §6.8
      return hydrated.sort((a, b) => {
        if (a.isLowStock !== b.isLowStock) return a.isLowStock ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
    });
  }

  async createInventoryItem(
    clinicId: string,
    actorUserId: string,
    input: CreateInventoryItemInput,
    meta: RequestMetadata,
  ): Promise<InventoryItemRecord> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const unitCost = assertMinorUnits(input.unitCost ?? 0, 'unitCost');
      const [created] = await tx
        .insert(inventoryItems)
        .values({
          clinicId,
          sku: input.sku ?? null,
          name: input.name,
          category: input.category,
          unit: input.unit,
          currentQty: input.currentQty,
          reorderThreshold: input.reorderThreshold,
          unitCost,
          supplier: input.supplier ?? null,
          notes: input.notes ?? null,
          isActive: true,
        })
        .returning();

      if (!created) {
        throw new AppException(
          ERROR_CODES.INTERNAL_ERROR,
          'Could not create inventory item.',
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      if (input.currentQty > 0) {
        await tx.insert(stockMovements).values({
          clinicId,
          itemId: created.id,
          type: 'in',
          qtyChange: input.currentQty,
          balanceAfter: input.currentQty,
          unitCost,
          reason: 'Initial stock balance',
          recordedBy: actorUserId,
        });
      }

      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'inventory_item',
        entityId: created.id,
        action: 'create',
        after: { name: created.name, currentQty: created.currentQty },
        meta,
      });

      const list = await this.hydrateInventoryInTx(tx, clinicId, [created]);
      return list[0] ?? this.fallbackInventoryMap(created, null);
    });
  }

  async updateInventoryItem(
    clinicId: string,
    actorUserId: string,
    id: string,
    input: UpdateInventoryItemInput,
    meta: RequestMetadata,
  ): Promise<InventoryItemRecord> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const existing = await this.ensureInventoryExists(tx, clinicId, id);

      const [updated] = await tx
        .update(inventoryItems)
        .set({
          sku: input.sku !== undefined ? input.sku : existing.sku,
          name: input.name ?? existing.name,
          category: input.category ?? existing.category,
          unit: input.unit ?? existing.unit,
          reorderThreshold: input.reorderThreshold ?? existing.reorderThreshold,
          unitCost:
            input.unitCost !== undefined
              ? assertMinorUnits(input.unitCost, 'unitCost')
              : existing.unitCost,
          supplier: input.supplier !== undefined ? input.supplier : existing.supplier,
          notes: input.notes !== undefined ? input.notes : existing.notes,
          isActive: input.isActive !== undefined ? input.isActive : existing.isActive,
          updatedAt: new Date(),
        })
        .where(and(eq(inventoryItems.id, id), eq(inventoryItems.clinicId, clinicId)))
        .returning();

      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'inventory_item',
        entityId: id,
        action: 'update',
        after: { name: updated?.name, reorderThreshold: updated?.reorderThreshold },
        meta,
      });

      const target = updated ?? existing;
      const list = await this.hydrateInventoryInTx(tx, clinicId, [target]);
      return list[0] ?? this.fallbackInventoryMap(target, null);
    });
  }

  async listStockMovements(clinicId: string, itemId: string): Promise<StockMovementRecord[]> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      await this.ensureInventoryExists(tx, clinicId, itemId);

      const rows = await tx
        .select({
          movement: stockMovements,
          recorderName: users.name,
        })
        .from(stockMovements)
        .leftJoin(users, eq(users.id, stockMovements.recordedBy))
        .where(and(eq(stockMovements.clinicId, clinicId), eq(stockMovements.itemId, itemId)))
        .orderBy(desc(stockMovements.createdAt));

      return rows.map((r) => ({
        id: r.movement.id,
        clinicId: r.movement.clinicId,
        itemId: r.movement.itemId,
        type: r.movement.type,
        qtyChange: r.movement.qtyChange,
        balanceAfter: r.movement.balanceAfter,
        batchNumber: r.movement.batchNumber,
        expiryDate: r.movement.expiryDate,
        unitCost: r.movement.unitCost,
        reason: r.movement.reason,
        recordedBy: r.movement.recordedBy,
        recordedByName: r.recorderName ?? null,
        createdAt: r.movement.createdAt.toISOString(),
      }));
    });
  }

  async recordStockMovement(
    clinicId: string,
    actorUserId: string,
    itemId: string,
    input: RecordStockMovementInput,
    meta: RequestMetadata,
  ): Promise<{ item: InventoryItemRecord; movement: StockMovementRecord }> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const existing = await this.ensureInventoryExists(tx, clinicId, itemId);

      const signedChange =
        input.type === 'in'
          ? Math.abs(input.qtyChange)
          : input.type === 'out'
            ? -Math.abs(input.qtyChange)
            : input.qtyChange;

      const balanceAfter = existing.currentQty + signedChange;
      if (balanceAfter < 0) {
        throw new AppException(
          ERROR_CODES.CONFLICT,
          `Insufficient stock for ${existing.name}: only ${existing.currentQty} ${existing.unit} available.`,
          HttpStatus.CONFLICT,
        );
      }

      const [updatedItem] = await tx
        .update(inventoryItems)
        .set({
          currentQty: balanceAfter,
          ...(input.unitCost !== null && input.unitCost !== undefined
            ? { unitCost: assertMinorUnits(input.unitCost, 'unitCost') }
            : {}),
          updatedAt: new Date(),
        })
        .where(and(eq(inventoryItems.id, itemId), eq(inventoryItems.clinicId, clinicId)))
        .returning();

      const [createdMovement] = await tx
        .insert(stockMovements)
        .values({
          clinicId,
          itemId,
          type: input.type,
          qtyChange: signedChange,
          balanceAfter,
          batchNumber: input.batchNumber ?? null,
          expiryDate: input.expiryDate ?? null,
          unitCost:
            input.unitCost !== null && input.unitCost !== undefined
              ? assertMinorUnits(input.unitCost, 'unitCost')
              : null,
          reason: input.reason ?? null,
          recordedBy: actorUserId,
        })
        .returning();

      if (!createdMovement) {
        throw new AppException(
          ERROR_CODES.INTERNAL_ERROR,
          'Could not record stock movement.',
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'stock_movement',
        entityId: createdMovement.id,
        action: 'create',
        after: {
          itemId,
          type: input.type,
          qtyChange: signedChange,
          balanceAfter,
        },
        meta,
      });

      const [actor] = await tx
        .select({ name: users.name })
        .from(users)
        .where(eq(users.id, actorUserId))
        .limit(1);

      const target = updatedItem ?? existing;
      const hydrated = await this.hydrateInventoryInTx(tx, clinicId, [target]);

      return {
        item: hydrated[0] ?? this.fallbackInventoryMap(target, null),
        movement: {
          id: createdMovement.id,
          clinicId: createdMovement.clinicId,
          itemId: createdMovement.itemId,
          type: createdMovement.type,
          qtyChange: createdMovement.qtyChange,
          balanceAfter: createdMovement.balanceAfter,
          batchNumber: createdMovement.batchNumber,
          expiryDate: createdMovement.expiryDate,
          unitCost: createdMovement.unitCost,
          reason: createdMovement.reason,
          recordedBy: createdMovement.recordedBy,
          recordedByName: actor?.name ?? null,
          createdAt: createdMovement.createdAt.toISOString(),
        },
      };
    });
  }

  // ---- Dental Lab Cases ----

  async listLabCases(clinicId: string): Promise<LabCaseRecord[]> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const rows = await tx
        .select({
          lab: labCases,
          patientName: patients.name,
          patientChartNumber: patients.chartNumber,
        })
        .from(labCases)
        .leftJoin(patients, eq(patients.id, labCases.patientId))
        .where(eq(labCases.clinicId, clinicId))
        .orderBy(desc(labCases.sentDate), desc(labCases.createdAt));

      const today = todayYmd();
      return rows.map((r) =>
        mapLabCase(
          r.lab,
          r.patientName && r.patientChartNumber
            ? { name: r.patientName, chartNumber: r.patientChartNumber }
            : null,
          today,
        ),
      );
    });
  }

  async createLabCase(
    clinicId: string,
    actorUserId: string,
    input: CreateLabCaseInput,
    meta: RequestMetadata,
  ): Promise<LabCaseRecord> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      let patientInfo: { name: string; chartNumber: string } | null = null;
      if (input.patientId) {
        const [p] = await tx
          .select({ name: patients.name, chartNumber: patients.chartNumber })
          .from(patients)
          .where(and(eq(patients.id, input.patientId), eq(patients.clinicId, clinicId)))
          .limit(1);
        if (!p) {
          throw new AppException(ERROR_CODES.NOT_FOUND, 'Patient not found.', HttpStatus.NOT_FOUND);
        }
        patientInfo = p;
      }

      const [created] = await tx
        .insert(labCases)
        .values({
          clinicId,
          patientId: input.patientId ?? null,
          labVendorName: input.labVendorName,
          caseType: input.caseType,
          toothCodes: input.toothCodes ?? [],
          shade: input.shade ?? null,
          instructions: input.instructions ?? null,
          cost: assertMinorUnits(input.cost ?? 0, 'cost'),
          status: 'sent',
          sentDate: input.sentDate,
          dueDate: input.dueDate ?? null,
          createdBy: actorUserId,
        })
        .returning();

      if (!created) {
        throw new AppException(
          ERROR_CODES.INTERNAL_ERROR,
          'Could not create lab case.',
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'lab_case',
        entityId: created.id,
        action: 'create',
        after: {
          labVendorName: created.labVendorName,
          caseType: created.caseType,
          cost: created.cost,
        },
        meta,
      });

      return mapLabCase(created, patientInfo, todayYmd());
    });
  }

  async updateLabCase(
    clinicId: string,
    actorUserId: string,
    id: string,
    input: UpdateLabCaseInput,
    meta: RequestMetadata,
  ): Promise<LabCaseRecord> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const [existing] = await tx
        .select()
        .from(labCases)
        .where(and(eq(labCases.id, id), eq(labCases.clinicId, clinicId)))
        .limit(1);

      if (!existing) {
        throw new AppException(ERROR_CODES.NOT_FOUND, 'Lab case not found.', HttpStatus.NOT_FOUND);
      }

      const today = todayYmd();
      const nextStatus = input.status ?? existing.status;
      const receivedDate =
        input.receivedDate !== undefined
          ? input.receivedDate
          : nextStatus === 'received' && !existing.receivedDate
            ? today
            : existing.receivedDate;
      const fittedDate =
        input.fittedDate !== undefined
          ? input.fittedDate
          : nextStatus === 'fitted' && !existing.fittedDate
            ? today
            : existing.fittedDate;

      const [updated] = await tx
        .update(labCases)
        .set({
          status: nextStatus,
          labVendorName: input.labVendorName ?? existing.labVendorName,
          caseType: input.caseType ?? existing.caseType,
          shade: input.shade !== undefined ? input.shade : existing.shade,
          instructions:
            input.instructions !== undefined ? input.instructions : existing.instructions,
          cost: input.cost !== undefined ? assertMinorUnits(input.cost, 'cost') : existing.cost,
          dueDate: input.dueDate !== undefined ? input.dueDate : existing.dueDate,
          receivedDate,
          fittedDate,
          remakeReason:
            input.remakeReason !== undefined ? input.remakeReason : existing.remakeReason,
          updatedAt: new Date(),
        })
        .where(and(eq(labCases.id, id), eq(labCases.clinicId, clinicId)))
        .returning();

      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'lab_case',
        entityId: id,
        action: 'update',
        before: { status: existing.status },
        after: { status: nextStatus },
        meta,
      });

      const target = updated ?? existing;
      let patientInfo: { name: string; chartNumber: string } | null = null;
      if (target.patientId) {
        const [p] = await tx
          .select({ name: patients.name, chartNumber: patients.chartNumber })
          .from(patients)
          .where(and(eq(patients.id, target.patientId), eq(patients.clinicId, clinicId)))
          .limit(1);
        if (p) patientInfo = p;
      }

      return mapLabCase(target, patientInfo, today);
    });
  }

  // ---- Helpers ----

  private async ensureEquipmentExists(
    tx: AppDatabase,
    clinicId: string,
    id: string,
  ): Promise<EquipmentRow> {
    const [row] = await tx
      .select()
      .from(equipment)
      .where(and(eq(equipment.id, id), eq(equipment.clinicId, clinicId)))
      .limit(1);
    if (!row) {
      throw new AppException(ERROR_CODES.NOT_FOUND, 'Equipment not found.', HttpStatus.NOT_FOUND);
    }
    return row;
  }

  private async ensureInventoryExists(
    tx: AppDatabase,
    clinicId: string,
    id: string,
  ): Promise<InventoryItemRow> {
    const [row] = await tx
      .select()
      .from(inventoryItems)
      .where(and(eq(inventoryItems.id, id), eq(inventoryItems.clinicId, clinicId)))
      .limit(1);
    if (!row) {
      throw new AppException(
        ERROR_CODES.NOT_FOUND,
        'Inventory item not found.',
        HttpStatus.NOT_FOUND,
      );
    }
    return row;
  }

  private fallbackInventoryMap(
    item: InventoryItemRow,
    nearestExpiryDate: string | null,
  ): InventoryItemRecord {
    const today = todayYmd();
    const plus30 = addDaysToYmd(today, 30);
    return {
      id: item.id,
      clinicId: item.clinicId,
      sku: item.sku,
      name: item.name,
      category: item.category,
      unit: item.unit,
      currentQty: item.currentQty,
      reorderThreshold: item.reorderThreshold,
      unitCost: item.unitCost,
      supplier: item.supplier,
      notes: item.notes,
      isActive: item.isActive,
      isLowStock: item.currentQty <= item.reorderThreshold,
      nearestExpiryDate,
      hasExpiringSoon: Boolean(nearestExpiryDate && nearestExpiryDate <= plus30),
      createdAt: item.createdAt.toISOString(),
      updatedAt: item.updatedAt.toISOString(),
    };
  }

  private async hydrateInventoryInTx(
    tx: AppDatabase,
    clinicId: string,
    items: InventoryItemRow[],
  ): Promise<InventoryItemRecord[]> {
    if (items.length === 0) return [];

    const itemIds = items.map((i) => i.id);
    const expiryRows = await tx
      .select({
        itemId: stockMovements.itemId,
        minExpiry: sql<string | null>`min(${stockMovements.expiryDate})`,
      })
      .from(stockMovements)
      .where(
        and(
          eq(stockMovements.clinicId, clinicId),
          inArray(stockMovements.itemId, itemIds),
          eq(stockMovements.type, 'in'),
        ),
      )
      .groupBy(stockMovements.itemId);

    const expiryMap = new Map(expiryRows.map((r) => [r.itemId, r.minExpiry]));
    return items.map((item) => this.fallbackInventoryMap(item, expiryMap.get(item.id) ?? null));
  }
}
