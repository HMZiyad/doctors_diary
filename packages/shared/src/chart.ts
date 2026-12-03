import { z } from 'zod';
import { ALL_FDI_TEETH, TOOTH_SURFACES, type FdiToothCode, type ToothSurface } from './teeth';

export const CHART_ENTRY_TYPES = ['condition', 'treatment', 'note'] as const;
export type ChartEntryType = (typeof CHART_ENTRY_TYPES)[number];

export const CHART_ENTRY_STATUSES = ['existing', 'planned', 'completed'] as const;
export type ChartEntryStatus = (typeof CHART_ENTRY_STATUSES)[number];

export interface ChartPaletteOption {
  code: string;
  label: string;
  entryType: ChartEntryType;
  defaultStatus: ChartEntryStatus;
  suggestedProcedureCode?: string;
}

export const CHART_PALETTE_OPTIONS: readonly ChartPaletteOption[] = [
  {
    code: 'caries',
    label: 'Caries (Decay)',
    entryType: 'condition',
    defaultStatus: 'existing',
    suggestedProcedureCode: 'D2392',
  },
  {
    code: 'missing',
    label: 'Missing Tooth',
    entryType: 'condition',
    defaultStatus: 'existing',
  },
  {
    code: 'impacted',
    label: 'Impacted',
    entryType: 'condition',
    defaultStatus: 'existing',
    suggestedProcedureCode: 'D7240',
  },
  {
    code: 'fractured',
    label: 'Fractured / Cracked',
    entryType: 'condition',
    defaultStatus: 'existing',
    suggestedProcedureCode: 'D2740',
  },
  {
    code: 'periapical_lesion',
    label: 'Periapical Lesion',
    entryType: 'condition',
    defaultStatus: 'existing',
    suggestedProcedureCode: 'D3330',
  },
  {
    code: 'retained_root',
    label: 'Retained Root',
    entryType: 'condition',
    defaultStatus: 'existing',
    suggestedProcedureCode: 'D7140',
  },
  {
    code: 'mobility',
    label: 'Mobility',
    entryType: 'condition',
    defaultStatus: 'existing',
    suggestedProcedureCode: 'D4341',
  },
  {
    code: 'wear',
    label: 'Attrition / Wear',
    entryType: 'condition',
    defaultStatus: 'existing',
  },
  {
    code: 'filling',
    label: 'Composite / Filling',
    entryType: 'treatment',
    defaultStatus: 'planned',
    suggestedProcedureCode: 'D2392',
  },
  {
    code: 'root_canal',
    label: 'Root Canal (RCT)',
    entryType: 'treatment',
    defaultStatus: 'planned',
    suggestedProcedureCode: 'D3330',
  },
  {
    code: 'crown',
    label: 'Crown',
    entryType: 'treatment',
    defaultStatus: 'planned',
    suggestedProcedureCode: 'D2740',
  },
  {
    code: 'bridge',
    label: 'Bridge Unit',
    entryType: 'treatment',
    defaultStatus: 'planned',
    suggestedProcedureCode: 'D6750',
  },
  {
    code: 'implant',
    label: 'Dental Implant',
    entryType: 'treatment',
    defaultStatus: 'planned',
    suggestedProcedureCode: 'D6010',
  },
  {
    code: 'extraction',
    label: 'Extraction',
    entryType: 'treatment',
    defaultStatus: 'planned',
    suggestedProcedureCode: 'D7140',
  },
  {
    code: 'veneer',
    label: 'Veneer',
    entryType: 'treatment',
    defaultStatus: 'planned',
    suggestedProcedureCode: 'D2962',
  },
  {
    code: 'sealant',
    label: 'Pit & Fissure Sealant',
    entryType: 'treatment',
    defaultStatus: 'planned',
    suggestedProcedureCode: 'D1351',
  },
  {
    code: 'note',
    label: 'Clinical Tooth Note',
    entryType: 'note',
    defaultStatus: 'existing',
  },
];

const fdiToothEnum = z.enum(ALL_FDI_TEETH);

export const createChartEntrySchema = z.object({
  toothCodes: z.array(fdiToothEnum).min(1, 'Select at least one tooth').max(32),
  surfaces: z.array(z.enum(TOOTH_SURFACES)).min(1).max(7).default(['ALL']),
  entryType: z.enum(CHART_ENTRY_TYPES),
  code: z.string().trim().min(1).max(60),
  label: z.string().trim().min(1).max(160),
  status: z.enum(CHART_ENTRY_STATUSES),
  note: z.string().trim().max(2000).nullable().optional(),
  recordedAt: z.string().datetime().optional(),
});

export type CreateChartEntryInput = z.infer<typeof createChartEntrySchema>;

export const voidChartEntrySchema = z.object({
  reason: z.string().trim().min(2, 'Please provide a brief correction reason').max(500),
});

export type VoidChartEntryInput = z.infer<typeof voidChartEntrySchema>;

export const chartQuerySchema = z.object({
  asOf: z.string().datetime().optional(),
});

export type ChartQueryInput = z.infer<typeof chartQuerySchema>;

export interface ChartEntryRecord {
  id: string;
  clinicId: string;
  patientId: string;
  toothCode: FdiToothCode;
  surface: ToothSurface;
  entryType: ChartEntryType;
  code: string;
  label: string;
  status: ChartEntryStatus;
  note: string | null;
  voidedEntryId: string | null;
  voidReason: string | null;
  isVoided: boolean;
  dentistId: string | null;
  dentistName: string | null;
  recordedAt: string;
  createdAt: string;
}

export type ToothVisualCategory =
  'healthy' | 'missing' | 'condition_existing' | 'restoration_existing' | 'planned' | 'completed';

export interface ToothStateSummary {
  toothCode: FdiToothCode;
  visualCategory: ToothVisualCategory;
  isMissing: boolean;
  hasPlanned: boolean;
  hasCompleted: boolean;
  hasExistingCondition: boolean;
  hasExistingRestoration: boolean;
  surfaces: Partial<Record<ToothSurface, ChartEntryRecord[]>>;
  activeEntries: ChartEntryRecord[];
}

export interface PatientChartResponse {
  patientId: string;
  asOf: string | null;
  entries: ChartEntryRecord[];
  teeth: Record<string, ToothStateSummary>;
}
