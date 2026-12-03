import { z } from 'zod';
import { TOOTH_SURFACES } from './teeth';

export const ANESTHESIA_TYPES = [
  'none',
  'topical',
  'lidocaine_2_epi',
  'articaine_4_epi',
  'mepivacaine_3_plain',
  'bupivacaine',
] as const;

export type AnesthesiaType = (typeof ANESTHESIA_TYPES)[number];

export interface ClinicalNoteTemplate {
  id: string;
  name: string;
  chiefComplaint: string;
  examFindings: string;
  diagnosis: string;
  clinicalNotes: string;
  postOpInstructions: string;
  defaultFollowUpDays: number | null;
}

export const CLINICAL_NOTE_TEMPLATES: readonly ClinicalNoteTemplate[] = [
  {
    id: 'routine-exam',
    name: 'Exam & Scaling',
    chiefComplaint: 'Routine dental check-up and scaling.',
    examFindings: 'Extraoral WNL. Generalized mild plaque and supragingival calculus.',
    diagnosis: 'Plaque-induced gingivitis.',
    clinicalNotes: 'Full-mouth ultrasonic scaling and polishing completed under isolation.',
    postOpInstructions:
      'Avoid staining foods and smoking for 24 hours. Resume gentle brushing and flossing tonight.',
    defaultFollowUpDays: 180,
  },
  {
    id: 'composite-filling',
    name: 'Composite Restoration',
    chiefComplaint: 'Sensitivity or dark spot on tooth.',
    examFindings: 'Occlusal/proximal caries without pulp exposure; normal percussion.',
    diagnosis: 'Dentinal caries.',
    clinicalNotes:
      'Local anesthesia administered. Caries excavated, selective etch, bonding agent cured, layered composite placed, occlusion verified.',
    postOpInstructions:
      'Avoid chewing on the numb side until sensation returns (~2 hours). Contact the clinic if bite feels high.',
    defaultFollowUpDays: null,
  },
  {
    id: 'root-canal',
    name: 'Root Canal Therapy',
    chiefComplaint: 'Spontaneous pain or lingering thermal sensitivity.',
    examFindings: 'Deep carious lesion, tender to percussion, negative/lingering vitality.',
    diagnosis: 'Irreversible pulpitis / necrotic pulp.',
    clinicalNotes:
      'Rubber dam isolation. Access cavity prepared, canals negotiated and working length confirmed via apex locator/IOPA. NaOCl irrigation and shaping completed.',
    postOpInstructions:
      'Mild biting tenderness for 2–3 days is normal. Avoid hard chewing on this tooth until final crown/restoration.',
    defaultFollowUpDays: 7,
  },
  {
    id: 'extraction',
    name: 'Simple Extraction',
    chiefComplaint: 'Non-restorable tooth or persistent pain.',
    examFindings: 'Grossly decayed / periodontally hopeless tooth.',
    diagnosis: 'Non-restorable tooth.',
    clinicalNotes:
      'Atraumatic elevation and forceps delivery completed intact. Socket curetted and irrigated; hemostasis achieved with sterile gauze.',
    postOpInstructions:
      'Bite firmly on gauze for 30 minutes. No spitting, rinsing, straws, or hot drinks today. Soft cool diet for 24 hours.',
    defaultFollowUpDays: 7,
  },
];

export const vitalsSchema = z.object({
  bp: z.string().trim().max(32).nullable().optional(),
  pulse: z.number().int().min(20).max(260).nullable().optional(),
  tempC: z.number().min(32).max(43).nullable().optional(),
});

export type VitalsInput = z.infer<typeof vitalsSchema>;

export const anesthesiaSchema = z.object({
  type: z.enum(ANESTHESIA_TYPES).default('none'),
  dose: z.string().trim().max(80).nullable().optional(),
  site: z.string().trim().max(120).nullable().optional(),
});

export type AnesthesiaInput = z.infer<typeof anesthesiaSchema>;

export const visitProcedureItemSchema = z.object({
  procedureId: z.string().uuid().nullable().optional(),
  procedureCode: z.string().trim().max(32).nullable().optional(),
  procedureName: z.string().trim().min(1, 'Procedure name is required').max(180),
  toothCode: z.string().trim().max(4).nullable().optional(),
  surface: z.enum(TOOTH_SURFACES).nullable().optional(),
  qty: z.number().int().min(1).max(32).default(1),
  unitPrice: z.number().int().min(0).default(0),
  discount: z.number().int().min(0).default(0),
  treatmentPlanItemId: z.string().uuid().nullable().optional(),
  recordInChart: z.boolean().default(true),
});

export type VisitProcedureItemInput = z.infer<typeof visitProcedureItemSchema>;

export const createVisitSchema = z.object({
  appointmentId: z.string().uuid().nullable().optional(),
  dentistId: z.string().uuid().nullable().optional(),
  assistantId: z.string().uuid().nullable().optional(),
  visitDate: z.string().datetime().optional(),
  chiefComplaint: z.string().trim().max(1000).nullable().optional(),
  examFindings: z.string().trim().max(4000).nullable().optional(),
  diagnosis: z.string().trim().max(1000).nullable().optional(),
  treatmentSummary: z.string().trim().max(4000).nullable().optional(),
  clinicalNotes: z.string().trim().max(8000).nullable().optional(),
  vitals: vitalsSchema.nullable().optional(),
  anesthesia: anesthesiaSchema.nullable().optional(),
  postOpInstructions: z.string().trim().max(4000).nullable().optional(),
  followUpDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format')
    .nullable()
    .optional(),
  followUpNotes: z.string().trim().max(500).nullable().optional(),
  procedures: z.array(visitProcedureItemSchema).max(50).default([]),
});

export type CreateVisitInput = z.infer<typeof createVisitSchema>;

export const updateVisitSchema = createVisitSchema.partial();
export type UpdateVisitInput = z.infer<typeof updateVisitSchema>;

export const createVisitAddendumSchema = z.object({
  content: z.string().trim().min(2, 'Addendum text is required').max(4000),
});

export type CreateVisitAddendumInput = z.infer<typeof createVisitAddendumSchema>;

export interface VisitProcedureRecord {
  id: string;
  procedureId: string | null;
  procedureCode: string | null;
  procedureName: string;
  toothCode: string | null;
  surface: string | null;
  qty: number;
  unitPrice: number;
  discount: number;
  lineTotal: number;
  treatmentPlanItemId: string | null;
  chartEntryId: string | null;
}

export interface VisitAddendumRecord {
  id: string;
  visitId: string;
  authorId: string | null;
  authorName: string | null;
  content: string;
  createdAt: string;
}

export interface VisitRecord {
  id: string;
  clinicId: string;
  patientId: string;
  appointmentId: string | null;
  dentistId: string | null;
  dentistName: string | null;
  assistantId: string | null;
  assistantName: string | null;
  visitDate: string;
  chiefComplaint: string | null;
  examFindings: string | null;
  diagnosis: string | null;
  treatmentSummary: string | null;
  clinicalNotes: string | null;
  vitals: VitalsInput | null;
  anesthesia: AnesthesiaInput | null;
  postOpInstructions: string | null;
  followUpDate: string | null;
  followUpNotes: string | null;
  finalizedAt: string | null;
  finalizedBy: string | null;
  finalizedByName: string | null;
  procedures: VisitProcedureRecord[];
  addendums: VisitAddendumRecord[];
  createdAt: string;
  updatedAt: string;
}
