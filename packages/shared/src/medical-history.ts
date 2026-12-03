import { z } from 'zod';

export const COMMON_ALLERGIES = [
  'Penicillin',
  'Amoxicillin',
  'Sulfa drugs',
  'NSAIDs / Aspirin',
  'Lidocaine / Local anesthetic',
  'Latex',
  'Codeine',
  'Iodine',
] as const;

export const COMMON_MEDICAL_CONDITIONS = [
  'Diabetes',
  'Hypertension',
  'Heart disease',
  'Bleeding disorder',
  'Asthma',
  'Thyroid disorder',
  'Kidney disease',
  'Liver disease',
  'Pregnancy',
  'Epilepsy',
  'Prosthetic heart valve / joint',
  'Bisphosphonate therapy',
] as const;

export const COMMON_HABITS = [
  'Smoking / Tobacco',
  'Betel / Paan',
  'Bruxism (teeth grinding)',
  'Nail biting',
  'Thumb sucking',
] as const;

export const upsertMedicalHistorySchema = z.object({
  allergies: z.array(z.string().trim().min(1).max(120)).max(50).default([]),
  allergyNotes: z.string().trim().max(2000).nullable().optional(),
  conditions: z.array(z.string().trim().min(1).max(120)).max(50).default([]),
  medications: z.array(z.string().trim().min(1).max(160)).max(50).default([]),
  previousDentalHistory: z.string().trim().max(4000).nullable().optional(),
  habits: z.array(z.string().trim().min(1).max(80)).max(20).default([]),
  physicianConsultRequired: z.boolean().default(false),
  physicianNotes: z.string().trim().max(2000).nullable().optional(),
  notes: z.string().trim().max(4000).nullable().optional(),
});

export type UpsertMedicalHistoryInput = z.infer<typeof upsertMedicalHistorySchema>;

export interface MedicalHistoryRecord {
  id: string;
  clinicId: string;
  patientId: string;
  allergies: string[];
  allergyNotes: string | null;
  conditions: string[];
  medications: string[];
  previousDentalHistory: string | null;
  habits: string[];
  physicianConsultRequired: boolean;
  physicianNotes: string | null;
  notes: string | null;
  updatedBy: string | null;
  updatedByName: string | null;
  updatedAt: string;
}

export interface MedicalHistoryRevision {
  id: string;
  patientId: string;
  changedFields: string[];
  snapshot: UpsertMedicalHistoryInput;
  updatedBy: string | null;
  updatedByName: string | null;
  createdAt: string;
}
