import { z } from 'zod';

export const PATIENT_SEX_OPTIONS = ['female', 'male', 'other', 'prefer_not_to_say'] as const;
export type PatientSex = (typeof PATIENT_SEX_OPTIONS)[number];

export const REFERRAL_SOURCES = [
  'walk_in',
  'friend',
  'social_media',
  'ad',
  'doctor_referral',
  'other',
] as const;
export type ReferralSource = (typeof REFERRAL_SOURCES)[number];

export const emergencyContactSchema = z.object({
  name: z.string().trim().min(1, 'Contact name is required').max(160),
  relationship: z.string().trim().max(80).optional().default(''),
  phone: z.string().trim().min(3, 'Contact phone is required').max(40),
});

export type EmergencyContact = z.infer<typeof emergencyContactSchema>;

const DATE_YYYY_MM_DD_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const createPatientSchema = z.object({
  name: z.string().trim().min(2, 'Patient name must be at least 2 characters').max(180),
  dob: z.string().regex(DATE_YYYY_MM_DD_REGEX, 'Use YYYY-MM-DD format').nullable().optional(),
  sex: z.enum(PATIENT_SEX_OPTIONS).nullable().optional(),
  phone: z.string().trim().min(4, 'Phone number is required').max(40),
  email: z
    .string()
    .trim()
    .email('Please enter a valid email address')
    .max(255)
    .nullable()
    .optional()
    .or(z.literal('')),
  address: z.string().trim().max(1000).nullable().optional(),
  occupation: z.string().trim().max(120).nullable().optional(),
  emergencyContact: emergencyContactSchema.nullable().optional(),
  guardianName: z.string().trim().max(180).nullable().optional(),
  guardianPhone: z.string().trim().max(40).nullable().optional(),
  referralSource: z.enum(REFERRAL_SOURCES).nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).optional().default([]),
  notes: z.string().trim().max(4000).nullable().optional(),
});

export type CreatePatientInput = z.infer<typeof createPatientSchema>;

export const updatePatientSchema = createPatientSchema.partial();
export type UpdatePatientInput = z.infer<typeof updatePatientSchema>;

export const patientQuerySchema = z.object({
  query: z.string().trim().max(120).optional(),
  tag: z.string().trim().max(40).optional(),
  includeArchived: z.coerce.boolean().optional().default(false),
  limit: z.coerce.number().int().min(1).max(100).optional().default(30),
  offset: z.coerce.number().int().min(0).optional().default(0),
});

export type PatientQueryInput = z.infer<typeof patientQuerySchema>;

export const duplicateCheckQuerySchema = z.object({
  phone: z.string().trim().max(40).optional(),
  name: z.string().trim().max(180).optional(),
  dob: z.string().regex(DATE_YYYY_MM_DD_REGEX).optional(),
  excludeId: z.string().uuid().optional(),
});

export type DuplicateCheckQuery = z.infer<typeof duplicateCheckQuerySchema>;

export interface PatientSummary {
  id: string;
  clinicId: string;
  chartNumber: string;
  name: string;
  dob: string | null;
  sex: PatientSex | null;
  phone: string;
  email: string | null;
  tags: string[];
  allergies: string[];
  physicianConsultRequired: boolean;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PatientDetail extends PatientSummary {
  address: string | null;
  occupation: string | null;
  emergencyContact: EmergencyContact | null;
  guardianName: string | null;
  guardianPhone: string | null;
  referralSource: ReferralSource | null;
  notes: string | null;
  photoFileId: string | null;
}

export interface PatientListResponse {
  items: PatientSummary[];
  total: number;
  limit: number;
  offset: number;
}

export interface DuplicatePatientMatch {
  id: string;
  chartNumber: string;
  name: string;
  phone: string;
  dob: string | null;
  matchReason: string;
}
