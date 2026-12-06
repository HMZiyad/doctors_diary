import { z } from 'zod';

export const EXPENSE_CATEGORIES = [
  'rent',
  'salaries',
  'utilities',
  'materials',
  'lab_fees',
  'marketing',
  'maintenance',
  'other',
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  rent: 'Rent & Facility',
  salaries: 'Staff Salaries',
  utilities: 'Utilities',
  materials: 'Dental Materials',
  lab_fees: 'Lab Fees',
  marketing: 'Marketing',
  maintenance: 'Maintenance & Repairs',
  other: 'Other',
};

export const EXPENSE_PAYMENT_METHODS = ['cash', 'card', 'bank_transfer', 'mobile_wallet'] as const;

export type ExpensePaymentMethod = (typeof EXPENSE_PAYMENT_METHODS)[number];

export const EXPENSE_RECURRENCE = ['none', 'monthly', 'quarterly', 'yearly'] as const;
export type ExpenseRecurrence = (typeof EXPENSE_RECURRENCE)[number];

export const EQUIPMENT_STATUSES = ['active', 'maintenance_due', 'under_repair', 'retired'] as const;

export type EquipmentStatus = (typeof EQUIPMENT_STATUSES)[number];

export const INVENTORY_CATEGORIES = [
  'materials',
  'anesthetics',
  'burs',
  'composites',
  'impression',
  'disposables',
  'medication',
  'other',
] as const;

export type InventoryCategory = (typeof INVENTORY_CATEGORIES)[number];

export const STOCK_MOVEMENT_TYPES = ['in', 'out', 'adjustment'] as const;
export type StockMovementType = (typeof STOCK_MOVEMENT_TYPES)[number];

export const LAB_CASE_STATUSES = ['sent', 'in_progress', 'received', 'fitted'] as const;
export type LabCaseStatus = (typeof LAB_CASE_STATUSES)[number];

export const LAB_CASE_STATUS_LABELS: Record<LabCaseStatus, string> = {
  sent: 'Sent to Lab',
  in_progress: 'In Progress',
  received: 'Received',
  fitted: 'Fitted',
};

const YMD_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const createExpenseSchema = z.object({
  category: z.enum(EXPENSE_CATEGORIES),
  amount: z.number().int().positive('Expense amount must be greater than zero'),
  expenseDate: z.string().regex(YMD_REGEX, 'Use YYYY-MM-DD date format'),
  vendorName: z.string().trim().max(180).nullable().optional(),
  description: z.string().trim().max(300).nullable().optional(),
  paymentMethod: z.enum(EXPENSE_PAYMENT_METHODS).default('cash'),
  reference: z.string().trim().max(120).nullable().optional(),
  receiptFileId: z.string().uuid().nullable().optional(),
  recurrence: z.enum(EXPENSE_RECURRENCE).default('none'),
  notes: z.string().trim().max(1000).nullable().optional(),
});

export type CreateExpenseInput = z.infer<typeof createExpenseSchema>;

export const expenseQuerySchema = z.object({
  category: z.enum(EXPENSE_CATEGORIES).optional(),
  from: z.string().regex(YMD_REGEX).optional(),
  to: z.string().regex(YMD_REGEX).optional(),
  query: z.string().trim().max(120).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export type ExpenseQueryInput = z.infer<typeof expenseQuerySchema>;

export const createEquipmentSchema = z.object({
  name: z.string().trim().min(2, 'Equipment name is required').max(180),
  model: z.string().trim().max(120).nullable().optional(),
  serialNumber: z.string().trim().max(120).nullable().optional(),
  supplier: z.string().trim().max(180).nullable().optional(),
  chairId: z.string().trim().max(64).nullable().optional(),
  purchaseDate: z.string().regex(YMD_REGEX).nullable().optional(),
  purchaseCost: z.number().int().min(0).default(0),
  warrantyExpiry: z.string().regex(YMD_REGEX).nullable().optional(),
  maintenanceIntervalDays: z.number().int().min(7).max(1095).nullable().optional(),
  nextMaintenanceDate: z.string().regex(YMD_REGEX).nullable().optional(),
  status: z.enum(EQUIPMENT_STATUSES).default('active'),
  notes: z.string().trim().max(1000).nullable().optional(),
});

export type CreateEquipmentInput = z.infer<typeof createEquipmentSchema>;
export const updateEquipmentSchema = createEquipmentSchema.partial();
export type UpdateEquipmentInput = z.infer<typeof updateEquipmentSchema>;

export const createMaintenanceLogSchema = z.object({
  serviceDate: z.string().regex(YMD_REGEX, 'Use YYYY-MM-DD date format'),
  technician: z.string().trim().max(160).nullable().optional(),
  cost: z.number().int().min(0).default(0),
  summary: z.string().trim().min(2, 'Maintenance summary is required').max(1000),
  nextMaintenanceDate: z.string().regex(YMD_REGEX).nullable().optional(),
});

export type CreateMaintenanceLogInput = z.infer<typeof createMaintenanceLogSchema>;

export const createInventoryItemSchema = z.object({
  sku: z.string().trim().max(64).nullable().optional(),
  name: z.string().trim().min(2, 'Item name is required').max(180),
  category: z.enum(INVENTORY_CATEGORIES).default('materials'),
  unit: z.string().trim().min(1).max(40).default('unit'),
  currentQty: z.number().int().min(0).default(0),
  reorderThreshold: z.number().int().min(0).default(5),
  unitCost: z.number().int().min(0).default(0),
  supplier: z.string().trim().max(180).nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
});

export type CreateInventoryItemInput = z.infer<typeof createInventoryItemSchema>;

export const updateInventoryItemSchema = createInventoryItemSchema
  .omit({ currentQty: true })
  .partial()
  .extend({ isActive: z.boolean().optional() });

export type UpdateInventoryItemInput = z.infer<typeof updateInventoryItemSchema>;

export const recordStockMovementSchema = z
  .object({
    type: z.enum(STOCK_MOVEMENT_TYPES),
    qtyChange: z
      .number()
      .int()
      .refine((v) => v !== 0, 'Quantity change cannot be zero'),
    batchNumber: z.string().trim().max(80).nullable().optional(),
    expiryDate: z.string().regex(YMD_REGEX).nullable().optional(),
    unitCost: z.number().int().min(0).nullable().optional(),
    reason: z.string().trim().max(300).nullable().optional(),
  })
  .superRefine((val, ctx) => {
    if (val.type === 'in' && val.qtyChange < 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['qtyChange'],
        message: 'Stock-in quantity must be positive.',
      });
    }
    if (val.type === 'out' && val.qtyChange < 0) {
      // Normalize in backend or allow positive qtyChange on out; accept positive count cleanly.
    }
  });

export type RecordStockMovementInput = z.infer<typeof recordStockMovementSchema>;

export const createLabCaseSchema = z.object({
  patientId: z.string().uuid().nullable().optional(),
  labVendorName: z.string().trim().min(2, 'Lab vendor is required').max(180),
  caseType: z.string().trim().min(2, 'Case type is required').max(180),
  toothCodes: z.array(z.string().trim().max(4)).max(32).default([]),
  shade: z.string().trim().max(40).nullable().optional(),
  instructions: z.string().trim().max(2000).nullable().optional(),
  cost: z.number().int().min(0).default(0),
  sentDate: z.string().regex(YMD_REGEX, 'Use YYYY-MM-DD date format'),
  dueDate: z.string().regex(YMD_REGEX).nullable().optional(),
});

export type CreateLabCaseInput = z.infer<typeof createLabCaseSchema>;

export const updateLabCaseSchema = z.object({
  status: z.enum(LAB_CASE_STATUSES).optional(),
  labVendorName: z.string().trim().min(2).max(180).optional(),
  caseType: z.string().trim().min(2).max(180).optional(),
  shade: z.string().trim().max(40).nullable().optional(),
  instructions: z.string().trim().max(2000).nullable().optional(),
  cost: z.number().int().min(0).optional(),
  dueDate: z.string().regex(YMD_REGEX).nullable().optional(),
  receivedDate: z.string().regex(YMD_REGEX).nullable().optional(),
  fittedDate: z.string().regex(YMD_REGEX).nullable().optional(),
  remakeReason: z.string().trim().max(500).nullable().optional(),
});

export type UpdateLabCaseInput = z.infer<typeof updateLabCaseSchema>;

export interface ExpenseRecord {
  id: string;
  clinicId: string;
  category: ExpenseCategory;
  amount: number;
  expenseDate: string;
  vendorName: string | null;
  description: string | null;
  paymentMethod: ExpensePaymentMethod;
  reference: string | null;
  receiptFileId: string | null;
  recurrence: ExpenseRecurrence;
  notes: string | null;
  recordedBy: string | null;
  recordedByName: string | null;
  createdAt: string;
}

export interface ExpenseListResponse {
  items: ExpenseRecord[];
  total: number;
  limit: number;
  offset: number;
}

export interface ExpenseSummaryResponse {
  currency: string;
  monthTotal: number;
  byCategory: Array<{ category: ExpenseCategory; total: number }>;
}

export interface EquipmentMaintenanceLogRecord {
  id: string;
  clinicId: string;
  equipmentId: string;
  serviceDate: string;
  technician: string | null;
  cost: number;
  summary: string;
  recordedBy: string | null;
  recordedByName: string | null;
  createdAt: string;
}

export interface EquipmentRecord {
  id: string;
  clinicId: string;
  name: string;
  model: string | null;
  serialNumber: string | null;
  supplier: string | null;
  chairId: string | null;
  purchaseDate: string | null;
  purchaseCost: number;
  warrantyExpiry: string | null;
  maintenanceIntervalDays: number | null;
  nextMaintenanceDate: string | null;
  status: EquipmentStatus;
  warrantyExpired: boolean;
  warrantyExpiringSoon: boolean;
  maintenanceOverdue: boolean;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StockMovementRecord {
  id: string;
  clinicId: string;
  itemId: string;
  type: StockMovementType;
  qtyChange: number;
  balanceAfter: number;
  batchNumber: string | null;
  expiryDate: string | null;
  unitCost: number | null;
  reason: string | null;
  recordedBy: string | null;
  recordedByName: string | null;
  createdAt: string;
}

export interface InventoryItemRecord {
  id: string;
  clinicId: string;
  sku: string | null;
  name: string;
  category: InventoryCategory;
  unit: string;
  currentQty: number;
  reorderThreshold: number;
  unitCost: number;
  supplier: string | null;
  notes: string | null;
  isActive: boolean;
  isLowStock: boolean;
  nearestExpiryDate: string | null;
  hasExpiringSoon: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface LabCaseRecord {
  id: string;
  clinicId: string;
  patientId: string | null;
  patientName: string | null;
  patientChartNumber: string | null;
  labVendorName: string;
  caseType: string;
  toothCodes: string[];
  shade: string | null;
  instructions: string | null;
  cost: number;
  status: LabCaseStatus;
  sentDate: string;
  dueDate: string | null;
  receivedDate: string | null;
  fittedDate: string | null;
  remakeReason: string | null;
  isOverdue: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface OperationsAlertsSummary {
  lowStockCount: number;
  expiringInventoryCount: number;
  overdueMaintenanceCount: number;
  overdueLabCasesCount: number;
}
