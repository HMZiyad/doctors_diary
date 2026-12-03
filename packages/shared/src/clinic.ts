import { z } from 'zod';
import { TOOTH_NUMBERING_SYSTEMS, type ToothNumberingSystem } from './teeth';

export const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export type Weekday = (typeof WEEKDAYS)[number];

const TIME_HH_MM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export const dayHoursSchema = z
  .object({
    open: z.string().regex(TIME_HH_MM_REGEX, 'Use HH:MM format (e.g. 09:00)'),
    close: z.string().regex(TIME_HH_MM_REGEX, 'Use HH:MM format (e.g. 18:00)'),
    closed: z.boolean().optional().default(false),
  })
  .refine((val) => val.closed || val.open < val.close, {
    message: 'Closing time must be after opening time',
  });

export type DayHours = z.infer<typeof dayHoursSchema>;

export const workingHoursSchema = z.object({
  mon: dayHoursSchema,
  tue: dayHoursSchema,
  wed: dayHoursSchema,
  thu: dayHoursSchema,
  fri: dayHoursSchema,
  sat: dayHoursSchema,
  sun: dayHoursSchema,
});

export type WorkingHours = z.infer<typeof workingHoursSchema>;

export const chairSchema = z.object({
  id: z.string().trim().min(1).max(64),
  name: z.string().trim().min(1, 'Chair name is required').max(80),
  defaultDentistId: z.string().uuid().optional(),
});

export type ClinicChair = z.infer<typeof chairSchema>;

export const DATE_FORMATS = ['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD'] as const;
export type DateFormatOption = (typeof DATE_FORMATS)[number];

export const clinicSettingsSchema = z.object({
  workingHours: workingHoursSchema.optional(),
  chairs: z.array(chairSchema).max(50).optional(),
  dateFormat: z.enum(DATE_FORMATS).optional(),
  locale: z.string().trim().min(2).max(20).optional(),
  onboardingCompleted: z.boolean().optional(),
});

export type ClinicSettings = z.infer<typeof clinicSettingsSchema>;

export const updateClinicSchema = z.object({
  name: z.string().trim().min(2, 'Clinic name must be at least 2 characters').max(200).optional(),
  phone: z.string().trim().max(40).nullable().optional(),
  email: z.string().trim().email('Please check this email address').max(255).nullable().optional(),
  address: z.string().trim().max(1000).nullable().optional(),
  licenseNumber: z.string().trim().max(100).nullable().optional(),
  toothNumberingSystem: z.enum(TOOTH_NUMBERING_SYSTEMS).optional(),
  currency: z
    .string()
    .trim()
    .length(3, 'Use a 3-letter currency code like USD or BDT')
    .transform((v) => v.toUpperCase())
    .optional(),
  timezone: z.string().trim().min(1).max(80).optional(),
  settings: clinicSettingsSchema.optional(),
});

export type UpdateClinicInput = z.infer<typeof updateClinicSchema>;

export interface ClinicProfile {
  id: string;
  name: string;
  slug: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  licenseNumber: string | null;
  toothNumberingSystem: ToothNumberingSystem;
  currency: string;
  timezone: string;
  settings: ClinicSettings;
  createdAt: string;
  updatedAt: string;
}

export const DEFAULT_WORKING_HOURS: WorkingHours = {
  mon: { open: '09:00', close: '18:00', closed: false },
  tue: { open: '09:00', close: '18:00', closed: false },
  wed: { open: '09:00', close: '18:00', closed: false },
  thu: { open: '09:00', close: '18:00', closed: false },
  fri: { open: '09:00', close: '18:00', closed: false },
  sat: { open: '10:00', close: '15:00', closed: false },
  sun: { open: '09:00', close: '17:00', closed: true },
};

export const DEFAULT_CHAIRS: ClinicChair[] = [
  { id: 'chair-1', name: 'Chair 1' },
  { id: 'chair-2', name: 'Chair 2' },
];
