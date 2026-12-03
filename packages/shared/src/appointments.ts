import { z } from 'zod';

export const APPOINTMENT_STATUSES = [
  'booked',
  'confirmed',
  'arrived',
  'in_treatment',
  'completed',
  'no_show',
  'cancelled',
] as const;

export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

export const APPOINTMENT_TYPES = ['regular', 'emergency', 'follow_up', 'blocked'] as const;
export type AppointmentType = (typeof APPOINTMENT_TYPES)[number];

export const APPOINTMENT_STATUS_LABELS: Record<AppointmentStatus, string> = {
  booked: 'Booked',
  confirmed: 'Confirmed',
  arrived: 'Arrived',
  in_treatment: 'In treatment',
  completed: 'Completed',
  no_show: "Didn't arrive",
  cancelled: 'Cancelled',
};

export const createAppointmentSchema = z
  .object({
    patientId: z.string().uuid().nullable().optional(),
    dentistId: z.string().uuid().nullable().optional(),
    chairId: z.string().trim().min(1).max(64).nullable().optional(),
    appointmentType: z.enum(APPOINTMENT_TYPES).default('regular'),
    title: z.string().trim().max(200).nullable().optional(),
    procedureId: z.string().uuid().nullable().optional(),
    treatmentPlanItemId: z.string().uuid().nullable().optional(),
    startsAt: z.string().datetime({ message: 'Please provide a valid start time.' }),
    durationMin: z.number().int().min(5).max(480).default(30),
    bufferAfterMin: z.number().int().min(0).max(120).default(0),
    notes: z.string().trim().max(2000).nullable().optional(),
    allowConflict: z.boolean().default(false),
    recurrenceCount: z.number().int().min(1).max(12).default(1),
    recurrenceIntervalDays: z.number().int().min(1).max(180).default(7),
  })
  .superRefine((val, ctx) => {
    if (val.appointmentType !== 'blocked' && !val.patientId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['patientId'],
        message: 'Select a patient for this appointment.',
      });
    }
    if (val.appointmentType === 'blocked' && !val.title?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['title'],
        message: 'Add a short label for this blocked time (e.g. Lunch or Leave).',
      });
    }
  });

export type CreateAppointmentInput = z.infer<typeof createAppointmentSchema>;

export const updateAppointmentSchema = z.object({
  dentistId: z.string().uuid().nullable().optional(),
  chairId: z.string().trim().min(1).max(64).nullable().optional(),
  appointmentType: z.enum(APPOINTMENT_TYPES).optional(),
  title: z.string().trim().max(200).nullable().optional(),
  procedureId: z.string().uuid().nullable().optional(),
  treatmentPlanItemId: z.string().uuid().nullable().optional(),
  startsAt: z.string().datetime().optional(),
  durationMin: z.number().int().min(5).max(480).optional(),
  bufferAfterMin: z.number().int().min(0).max(120).optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  allowConflict: z.boolean().default(false),
});

export type UpdateAppointmentInput = z.infer<typeof updateAppointmentSchema>;

export const transitionAppointmentStatusSchema = z.object({
  status: z.enum(APPOINTMENT_STATUSES),
  cancelReason: z.string().trim().max(500).nullable().optional(),
});

export type TransitionAppointmentStatusInput = z.infer<typeof transitionAppointmentStatusSchema>;

export const appointmentQuerySchema = z.object({
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  dentistId: z.string().uuid().optional(),
  chairId: z.string().trim().max(64).optional(),
  status: z.enum(APPOINTMENT_STATUSES).optional(),
  patientId: z.string().uuid().optional(),
});

export type AppointmentQueryInput = z.infer<typeof appointmentQuerySchema>;

export interface AppointmentConflictDetail {
  id: string;
  title: string | null;
  patientName: string | null;
  chairId: string | null;
  dentistId: string | null;
  startsAt: string;
  endsAt: string;
  reason: 'chair_busy' | 'dentist_busy';
}

export interface AppointmentRecord {
  id: string;
  clinicId: string;
  patientId: string | null;
  patientName: string | null;
  patientChartNumber: string | null;
  patientPhone: string | null;
  patientAllergies: string[];
  patientPhysicianConsultRequired: boolean;
  dentistId: string | null;
  dentistName: string | null;
  chairId: string | null;
  appointmentType: AppointmentType;
  title: string | null;
  procedureId: string | null;
  procedureName: string | null;
  treatmentPlanItemId: string | null;
  startsAt: string;
  endsAt: string;
  durationMin: number;
  bufferAfterMin: number;
  status: AppointmentStatus;
  arrivedAt: string | null;
  seatedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  notes: string | null;
  recurrenceGroupId: string | null;
  visitId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DayQueueResponse {
  date: string;
  counts: {
    total: number;
    waiting: number;
    inTreatment: number;
    upcoming: number;
    completed: number;
    noShowOrCancelled: number;
  };
  appointments: AppointmentRecord[];
}
