import { z } from 'zod';
import type { AppointmentRecord, AppointmentType } from './appointments';
import type { ConsentType } from './consents';
import type { PatientFileRecord } from './files';
import type { UpsertMedicalHistoryInput } from './medical-history';
import type { PrescriptionRecord } from './prescriptions';
import type { PaymentMethod } from './billing';
import type { TreatmentPlanRecord } from './treatment-plans';

export const MESSAGE_CHANNELS = ['email', 'sms', 'whatsapp'] as const;
export type MessageChannel = (typeof MESSAGE_CHANNELS)[number];

export const MESSAGE_CHANNEL_LABELS: Record<MessageChannel, string> = {
  email: 'Email',
  sms: 'SMS',
  whatsapp: 'WhatsApp',
};

export const MESSAGE_CATEGORIES = [
  'appointment_reminder',
  'recall',
  'payment_due',
  'post_op',
  'birthday',
  'campaign',
  'portal_reply',
  'general',
] as const;
export type MessageCategory = (typeof MESSAGE_CATEGORIES)[number];

export const MESSAGE_CATEGORY_LABELS: Record<MessageCategory, string> = {
  appointment_reminder: 'Appointment Reminder',
  recall: 'Hygiene / Recall',
  payment_due: 'Payment Due',
  post_op: 'Post-Op Care',
  birthday: 'Birthday Greeting',
  campaign: 'Campaign',
  portal_reply: 'Portal Message',
  general: 'General',
};

export const RECALL_STATUSES = [
  'pending',
  'reminded',
  'scheduled',
  'completed',
  'dismissed',
] as const;
export type RecallStatus = (typeof RECALL_STATUSES)[number];

export const RECALL_STATUS_LABELS: Record<RecallStatus, string> = {
  pending: 'Due / Pending',
  reminded: 'Reminded',
  scheduled: 'Scheduled',
  completed: 'Completed',
  dismissed: 'Dismissed',
};

export const CAMPAIGN_SEGMENTS = [
  'all_opted_in',
  'overdue_recall',
  'unaccepted_plans',
  'birthdays_this_month',
] as const;
export type CampaignSegment = (typeof CAMPAIGN_SEGMENTS)[number];

export const CAMPAIGN_SEGMENT_LABELS: Record<CampaignSegment, string> = {
  all_opted_in: 'All opted-in patients',
  overdue_recall: 'Overdue recall patients',
  unaccepted_plans: 'Unaccepted treatment plans',
  birthdays_this_month: 'Birthdays this month',
};

const YMD_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const createMessageTemplateSchema = z.object({
  name: z.string().trim().min(2, 'Template name is required').max(120),
  channel: z.enum(MESSAGE_CHANNELS).default('sms'),
  category: z.enum(MESSAGE_CATEGORIES).default('general'),
  subject: z.string().trim().max(200).nullable().optional(),
  body: z.string().trim().min(5, 'Message body is required').max(2000),
});

export type CreateMessageTemplateInput = z.infer<typeof createMessageTemplateSchema>;

export const updateMessageTemplateSchema = createMessageTemplateSchema.partial().extend({
  isActive: z.boolean().optional(),
});

export type UpdateMessageTemplateInput = z.infer<typeof updateMessageTemplateSchema>;

export const sendPatientMessageSchema = z.object({
  patientId: z.string().uuid(),
  appointmentId: z.string().uuid().nullable().optional(),
  channel: z.enum(MESSAGE_CHANNELS).default('sms'),
  category: z.enum(MESSAGE_CATEGORIES).default('general'),
  templateId: z.string().uuid().nullable().optional(),
  subject: z.string().trim().max(200).nullable().optional(),
  body: z.string().trim().min(2, 'Message body is required').max(2000),
});

export type SendPatientMessageInput = z.infer<typeof sendPatientMessageSchema>;

export const runAppointmentRemindersSchema = z.object({
  hoursAhead: z.number().int().min(1).max(168).default(24),
  channel: z.enum(MESSAGE_CHANNELS).default('sms'),
});

export type RunAppointmentRemindersInput = z.infer<typeof runAppointmentRemindersSchema>;

export const sendCampaignSchema = z.object({
  segment: z.enum(CAMPAIGN_SEGMENTS),
  channel: z.enum(MESSAGE_CHANNELS).default('email'),
  subject: z.string().trim().max(200).nullable().optional(),
  body: z.string().trim().min(5, 'Campaign message body is required').max(2000),
});

export type SendCampaignInput = z.infer<typeof sendCampaignSchema>;

export const createRecallRuleSchema = z.object({
  patientId: z.string().uuid(),
  title: z.string().trim().min(2, 'Recall reason is required').max(180),
  intervalMonths: z.number().int().min(1).max(60).default(6),
  dueDate: z.string().regex(YMD_REGEX, 'Use YYYY-MM-DD date format'),
  notes: z.string().trim().max(1000).nullable().optional(),
});

export type CreateRecallRuleInput = z.infer<typeof createRecallRuleSchema>;

export const updateRecallRuleSchema = z.object({
  title: z.string().trim().min(2).max(180).optional(),
  intervalMonths: z.number().int().min(1).max(60).optional(),
  dueDate: z.string().regex(YMD_REGEX).optional(),
  status: z.enum(RECALL_STATUSES).optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
});

export type UpdateRecallRuleInput = z.infer<typeof updateRecallRuleSchema>;

export const communicationLogQuerySchema = z.object({
  patientId: z.string().uuid().optional(),
  channel: z.enum(MESSAGE_CHANNELS).optional(),
  category: z.enum(MESSAGE_CATEGORIES).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export type CommunicationLogQueryInput = z.infer<typeof communicationLogQuerySchema>;

// ---- Patient Portal Schemas ----

export const portalRequestOtpSchema = z.object({
  clinicSlug: z.string().trim().min(2, 'Clinic code is required').max(120),
  identifier: z.string().trim().min(3, 'Enter your phone number or email').max(255),
});

export type PortalRequestOtpInput = z.infer<typeof portalRequestOtpSchema>;

export const portalVerifyOtpSchema = z.object({
  clinicSlug: z.string().trim().min(2).max(120),
  identifier: z.string().trim().min(3).max(255),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Enter the 6-digit verification code'),
});

export type PortalVerifyOtpInput = z.infer<typeof portalVerifyOtpSchema>;

export const portalBookAppointmentSchema = z.object({
  startsAt: z.string().datetime(),
  durationMin: z.number().int().min(15).max(120).default(30),
  dentistId: z.string().uuid().nullable().optional(),
  appointmentType: z
    .enum(['regular', 'follow_up'] as const satisfies readonly AppointmentType[])
    .default('regular'),
  reason: z.string().trim().min(2, 'Please tell us what you need').max(200),
  notes: z.string().trim().max(500).nullable().optional(),
});

export type PortalBookAppointmentInput = z.infer<typeof portalBookAppointmentSchema>;

export const portalCancelAppointmentSchema = z.object({
  reason: z.string().trim().max(500).optional(),
});

export type PortalCancelAppointmentInput = z.infer<typeof portalCancelAppointmentSchema>;

export const portalSignConsentSchema = z.object({
  consentType: z.string().trim().min(2).max(40) as z.ZodType<ConsentType>,
  title: z.string().trim().min(2).max(200),
  signedByName: z.string().trim().min(2, 'Please type your full name').max(180),
  signatureDataUrl: z
    .string()
    .regex(/^data:image\/(png|svg\+xml);base64,[A-Za-z0-9+/=]+$/, 'Please draw a valid signature')
    .max(500_000),
});

export type PortalSignConsentInput = z.infer<typeof portalSignConsentSchema>;

export const portalApprovePlanSchema = z.object({
  signedByName: z.string().trim().min(2, 'Please type your full name').max(180),
  signatureDataUrl: z
    .string()
    .regex(/^data:image\/(png|svg\+xml);base64,[A-Za-z0-9+/=]+$/, 'Please draw a valid signature')
    .max(500_000),
});

export type PortalApprovePlanInput = z.infer<typeof portalApprovePlanSchema>;

export const portalSendMessageSchema = z.object({
  body: z.string().trim().min(2, 'Write a message to the clinic').max(1500),
});

export type PortalSendMessageInput = z.infer<typeof portalSendMessageSchema>;

export interface MessageTemplateRecord {
  id: string;
  clinicId: string;
  name: string;
  channel: MessageChannel;
  category: MessageCategory;
  subject: string | null;
  body: string;
  isActive: boolean;
  createdAt: string;
}

export interface CommunicationLogRecord {
  id: string;
  clinicId: string;
  patientId: string;
  patientName: string;
  patientPhone: string;
  appointmentId: string | null;
  channel: MessageChannel;
  direction: 'outbound' | 'inbound';
  category: MessageCategory;
  recipient: string;
  subject: string | null;
  body: string;
  status: 'queued' | 'sent' | 'delivered' | 'failed';
  sentByUserId: string | null;
  sentByName: string | null;
  sentAt: string;
}

export interface RecallRuleRecord {
  id: string;
  clinicId: string;
  patientId: string;
  patientName: string;
  patientPhone: string;
  patientChartNumber: string;
  title: string;
  intervalMonths: number;
  dueDate: string;
  status: RecallStatus;
  overdue: boolean;
  lastRemindedAt: string | null;
  notes: string | null;
  createdAt: string;
}

export interface PortalInvoiceSummary {
  id: string;
  invoiceNumber: string;
  status: string;
  total: number;
  amountPaid: number;
  balanceDue: number;
  dueDate: string | null;
  issuedAt: string | null;
  recentPaymentMethod: PaymentMethod | null;
}

export interface PortalSummaryDto {
  clinic: {
    id: string;
    name: string;
    slug: string;
    phone: string | null;
    email: string | null;
    currency: string;
    timezone: string;
  };
  patient: {
    id: string;
    chartNumber: string;
    name: string;
    phone: string;
    email: string | null;
    marketingOptIn: boolean;
  };
  nextAppointment: AppointmentRecord | null;
  upcomingAppointments: AppointmentRecord[];
  pastAppointments: AppointmentRecord[];
  totalBalanceDue: number;
  invoices: PortalInvoiceSummary[];
  treatmentPlans: TreatmentPlanRecord[];
  postOpInstructions: Array<{
    visitId: string;
    visitDate: string;
    dentistName: string | null;
    treatmentSummary: string | null;
    postOpInstructions: string;
  }>;
  consents: Array<{
    id: string;
    consentType: ConsentType;
    title: string;
    signedByName: string;
    signedAt: string;
  }>;
  sharedFiles: PatientFileRecord[];
  prescriptions: PrescriptionRecord[];
  medicalHistory: {
    allergies: string[];
    conditions: string[];
    medications: string[];
    notes: string | null;
  } | null;
  messages: CommunicationLogRecord[];
  practitioners: Array<{ id: string; name: string }>;
}

export type PortalIntakeInput = UpsertMedicalHistoryInput;

export interface PortalRequestOtpResponse {
  ok: true;
  message: string;
  devPreviewCode?: string;
}

export interface PortalVerifyOtpResponse {
  portalToken: string;
  expiresAt: string;
  patientId: string;
  clinicId: string;
}

export interface ReminderRunResponse {
  matchedCount: number;
  sentCount: number;
  logs: CommunicationLogRecord[];
}

export interface CampaignDispatchResponse {
  sentCount: number;
  skippedOptOutCount: number;
  failedCount: number;
  logs: CommunicationLogRecord[];
}
