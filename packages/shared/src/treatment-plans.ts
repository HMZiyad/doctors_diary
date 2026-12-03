import { z } from 'zod';
import { ALL_FDI_TEETH, TOOTH_SURFACES, type FdiToothCode, type ToothSurface } from './teeth';

export const TREATMENT_PLAN_STATUSES = [
  'draft',
  'presented',
  'accepted',
  'in_progress',
  'completed',
  'declined',
] as const;

export type TreatmentPlanStatus = (typeof TREATMENT_PLAN_STATUSES)[number];

export const TREATMENT_PLAN_ITEM_STATUSES = [
  'planned',
  'in_progress',
  'completed',
  'cancelled',
] as const;

export type TreatmentPlanItemStatus = (typeof TREATMENT_PLAN_ITEM_STATUSES)[number];

export const treatmentPlanItemInputSchema = z.object({
  id: z.string().uuid().optional(),
  procedureId: z.string().uuid().nullable().optional(),
  procedureCode: z.string().trim().max(32).nullable().optional(),
  procedureName: z.string().trim().min(2, 'Procedure name is required').max(180),
  toothCode: z.enum(ALL_FDI_TEETH).nullable().optional(),
  surface: z.enum(TOOTH_SURFACES).nullable().optional(),
  phaseNo: z.number().int().min(1).max(10).default(1),
  phaseTitle: z.string().trim().min(1).max(100).default('Phase 1: Urgent / Foundation'),
  qty: z.number().int().min(1).max(32).default(1),
  unitPrice: z.number().int().min(0).max(1_000_000_000),
  discount: z.number().int().min(0).max(1_000_000_000).default(0),
  status: z.enum(TREATMENT_PLAN_ITEM_STATUSES).optional().default('planned'),
  notes: z.string().trim().max(500).nullable().optional(),
});

export type TreatmentPlanItemInput = z.infer<typeof treatmentPlanItemInputSchema>;

export const createTreatmentPlanSchema = z.object({
  title: z.string().trim().min(2, 'Plan title is required').max(180),
  optionLabel: z.string().trim().min(1).max(60).default('Option A'),
  dentistId: z.string().uuid().nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  items: z.array(treatmentPlanItemInputSchema).min(1, 'Add at least one procedure').max(100),
});

export type CreateTreatmentPlanInput = z.infer<typeof createTreatmentPlanSchema>;

export const updateTreatmentPlanSchema = z.object({
  title: z.string().trim().min(2).max(180).optional(),
  optionLabel: z.string().trim().min(1).max(60).optional(),
  dentistId: z.string().uuid().nullable().optional(),
  status: z.enum(['draft', 'presented', 'in_progress', 'completed', 'declined']).optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  items: z.array(treatmentPlanItemInputSchema).min(1).max(100).optional(),
});

export type UpdateTreatmentPlanInput = z.infer<typeof updateTreatmentPlanSchema>;

export const acceptTreatmentPlanSchema = z.object({
  signedByName: z.string().trim().min(2, 'Signer full name is required').max(180),
  signatureDataUrl: z
    .string()
    .regex(
      /^data:image\/(png|svg\+xml);base64,[A-Za-z0-9+/=]+$/,
      'Please provide a valid drawn signature',
    )
    .max(500_000),
});

export type AcceptTreatmentPlanInput = z.infer<typeof acceptTreatmentPlanSchema>;

export const updateTreatmentPlanItemStatusSchema = z.object({
  status: z.enum(TREATMENT_PLAN_ITEM_STATUSES),
});

export type UpdateTreatmentPlanItemStatusInput = z.infer<
  typeof updateTreatmentPlanItemStatusSchema
>;

export interface TreatmentPlanItemRecord {
  id: string;
  planId: string;
  procedureId: string | null;
  procedureCode: string | null;
  procedureName: string;
  toothCode: FdiToothCode | null;
  surface: ToothSurface | null;
  phaseNo: number;
  phaseTitle: string;
  sortOrder: number;
  qty: number;
  unitPrice: number;
  discount: number;
  lineTotal: number;
  status: TreatmentPlanItemStatus;
  notes: string | null;
}

export interface TreatmentPlanRecord {
  id: string;
  clinicId: string;
  patientId: string;
  dentistId: string | null;
  dentistName: string | null;
  title: string;
  optionLabel: string;
  status: TreatmentPlanStatus;
  totalEstimate: number;
  discountTotal: number;
  notes: string | null;
  presentedAt: string | null;
  acceptedAt: string | null;
  acceptedByName: string | null;
  signatureFileId: string | null;
  createdAt: string;
  updatedAt: string;
  items: TreatmentPlanItemRecord[];
}

export interface SuggestedPlanItem {
  chartEntryId: string;
  toothCode: FdiToothCode;
  surface: ToothSurface;
  sourceLabel: string;
  procedureId: string | null;
  procedureCode: string | null;
  procedureName: string;
  unitPrice: number;
}
