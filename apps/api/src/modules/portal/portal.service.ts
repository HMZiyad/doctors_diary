import { randomInt } from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import {
  CONSENT_TEMPLATES,
  ERROR_CODES,
  type CommunicationLogRecord,
  type PortalApprovePlanInput,
  type PortalBookAppointmentInput,
  type PortalCancelAppointmentInput,
  type PortalIntakeInput,
  type PortalRequestOtpInput,
  type PortalRequestOtpResponse,
  type PortalSendMessageInput,
  type PortalSignConsentInput,
  type PortalSummaryDto,
  type PortalVerifyOtpInput,
  type PortalVerifyOtpResponse,
} from '@dental-crm/shared';
import { and, desc, eq, inArray, isNull } from 'drizzle-orm';
import type { PortalAuthContext, RequestMetadata } from '../../common/auth/types';
import { AppException } from '../../common/filters/http-exception.filter';
import { sha256Hex } from '../../common/security/crypto';
import { signPortalToken } from '../../common/security/jwt';
import { MailerService } from '../../common/security/mailer';
import { getEnv } from '../../config/env';
import { DbService } from '../../db/db.service';
import {
  appointments,
  clinics,
  communicationLogs,
  patientPortalOtps,
  patientPortalSessions,
  patients,
  treatmentPlans,
  users,
} from '../../db/schema';
import { AppointmentsService } from '../appointments/appointments.service';
import { AuditService } from '../audit/audit.service';
import { BillingService } from '../billing/billing.service';
import { CommunicationsService } from '../communications/communications.service';
import { FilesService } from '../files/files.service';
import { PatientsService } from '../patients/patients.service';
import { PrescriptionsService } from '../prescriptions/prescriptions.service';
import { TreatmentPlansService } from '../treatment-plans/treatment-plans.service';
import { VisitsService } from '../visits/visits.service';

function normalizePhone(raw: string): string {
  return raw.replace(/[\s()-]/g, '').trim();
}

@Injectable()
export class PortalService {
  constructor(
    private readonly dbService: DbService,
    private readonly auditService: AuditService,
    private readonly mailerService: MailerService,
    private readonly appointmentsService: AppointmentsService,
    private readonly billingService: BillingService,
    private readonly treatmentPlansService: TreatmentPlansService,
    private readonly visitsService: VisitsService,
    private readonly patientsService: PatientsService,
    private readonly filesService: FilesService,
    private readonly communicationsService: CommunicationsService,
    private readonly prescriptionsService: PrescriptionsService,
  ) {}

  private async resolvePatientForPortalLogin(clinicSlug: string, identifier: string) {
    const slug = clinicSlug.trim().toLowerCase();
    const cleaned = identifier.trim();
    const cleanedLower = cleaned.toLowerCase();
    const normalizedPhone = normalizePhone(cleaned);

    return this.dbService.withSystemAuth(async (tx) => {
      const [clinic] = await tx
        .select({
          id: clinics.id,
          name: clinics.name,
          slug: clinics.slug,
        })
        .from(clinics)
        .where(eq(clinics.slug, slug))
        .limit(1);

      if (!clinic) return null;

      const clinicPatients = await tx
        .select({
          id: patients.id,
          name: patients.name,
          phone: patients.phone,
          email: patients.email,
        })
        .from(patients)
        .where(and(eq(patients.clinicId, clinic.id), isNull(patients.deletedAt)));

      const match = clinicPatients.find(
        (p) =>
          (p.email && p.email.trim().toLowerCase() === cleanedLower) ||
          normalizePhone(p.phone) === normalizedPhone,
      );
      if (!match) return null;

      return { clinic, patient: match };
    });
  }

  async requestOtp(input: PortalRequestOtpInput): Promise<PortalRequestOtpResponse> {
    const genericMessage =
      'If a patient record matches those details, a 6-digit verification code has been sent.';
    const resolved = await this.resolvePatientForPortalLogin(input.clinicSlug, input.identifier);
    if (!resolved) {
      return { ok: true, message: genericMessage };
    }

    const env = getEnv();
    const otpCode = String(randomInt(100_000, 1_000_000));
    const codeHash = sha256Hex(otpCode);
    const expiresAt = new Date(Date.now() + 10 * 60_000);

    await this.dbService.withClinic(resolved.clinic.id, async (tx) => {
      await tx.insert(patientPortalOtps).values({
        clinicId: resolved.clinic.id,
        patientId: resolved.patient.id,
        identifier: input.identifier.trim(),
        codeHash,
        expiresAt,
      });
    });

    if (resolved.patient.email) {
      await this.mailerService
        .sendMail({
          to: resolved.patient.email,
          subject: `Your ${resolved.clinic.name} Patient Portal code: ${otpCode}`,
          text: `Hi ${resolved.patient.name}, use verification code ${otpCode} to open your ${resolved.clinic.name} Patient Portal. This code expires in 10 minutes.`,
          html: `<p>Hi ${resolved.patient.name},</p><p>Use verification code <strong>${otpCode}</strong> to sign in to your <strong>${resolved.clinic.name}</strong> Patient Portal. It expires in 10 minutes.</p>`,
        })
        .catch(() => undefined);
    }

    return {
      ok: true,
      message: genericMessage,
      ...(env.NODE_ENV !== 'production' ? { devPreviewCode: otpCode } : {}),
    };
  }

  async verifyOtp(
    input: PortalVerifyOtpInput,
    meta: RequestMetadata,
  ): Promise<PortalVerifyOtpResponse> {
    const resolved = await this.resolvePatientForPortalLogin(input.clinicSlug, input.identifier);
    if (!resolved) {
      throw new AppException(
        ERROR_CODES.INVALID_CREDENTIALS,
        'Invalid verification code or patient details.',
        HttpStatus.UNAUTHORIZED,
      );
    }

    const codeHash = sha256Hex(input.code.trim());
    const env = getEnv();

    return this.dbService.withClinic(resolved.clinic.id, async (tx) => {
      const [latestOtp] = await tx
        .select()
        .from(patientPortalOtps)
        .where(
          and(
            eq(patientPortalOtps.clinicId, resolved.clinic.id),
            eq(patientPortalOtps.patientId, resolved.patient.id),
            isNull(patientPortalOtps.consumedAt),
          ),
        )
        .orderBy(desc(patientPortalOtps.createdAt))
        .limit(1);

      if (!latestOtp || latestOtp.expiresAt <= new Date() || latestOtp.attempts >= 5) {
        throw new AppException(
          ERROR_CODES.INVALID_CREDENTIALS,
          'Verification code has expired or exceeded attempts. Please request a new code.',
          HttpStatus.UNAUTHORIZED,
        );
      }

      if (latestOtp.codeHash !== codeHash) {
        await tx
          .update(patientPortalOtps)
          .set({ attempts: latestOtp.attempts + 1 })
          .where(
            and(
              eq(patientPortalOtps.clinicId, resolved.clinic.id),
              eq(patientPortalOtps.id, latestOtp.id),
            ),
          );
        throw new AppException(
          ERROR_CODES.INVALID_CREDENTIALS,
          'Incorrect verification code. Please check and try again.',
          HttpStatus.UNAUTHORIZED,
        );
      }

      const now = new Date();
      await tx
        .update(patientPortalOtps)
        .set({ consumedAt: now })
        .where(
          and(
            eq(patientPortalOtps.clinicId, resolved.clinic.id),
            eq(patientPortalOtps.id, latestOtp.id),
          ),
        );

      const sessionExpiresAt = new Date(now.getTime() + 7 * 86_400_000);
      const [session] = await tx
        .insert(patientPortalSessions)
        .values({
          clinicId: resolved.clinic.id,
          patientId: resolved.patient.id,
          expiresAt: sessionExpiresAt,
          ip: meta.ip,
          userAgent: meta.userAgent,
        })
        .returning({ id: patientPortalSessions.id });

      if (!session) {
        throw new AppException(
          ERROR_CODES.INTERNAL_ERROR,
          'Unable to create portal session.',
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      await this.auditService.writeInTx(tx, {
        clinicId: resolved.clinic.id,
        userId: null,
        entity: 'portal_session',
        entityId: session.id,
        action: 'login',
        after: { patientId: resolved.patient.id },
        meta,
      });

      const portalToken = signPortalToken(
        {
          sub: resolved.patient.id,
          clinicId: resolved.clinic.id,
          sessionId: session.id,
        },
        env.JWT_ACCESS_SECRET,
        '7d',
      );

      return {
        portalToken,
        expiresAt: sessionExpiresAt.toISOString(),
        patientId: resolved.patient.id,
        clinicId: resolved.clinic.id,
      };
    });
  }

  async logout(portal: PortalAuthContext): Promise<void> {
    await this.dbService.withClinic(portal.clinicId, async (tx) => {
      await tx
        .update(patientPortalSessions)
        .set({ revokedAt: new Date() })
        .where(
          and(
            eq(patientPortalSessions.clinicId, portal.clinicId),
            eq(patientPortalSessions.id, portal.sessionId),
          ),
        );
    });
  }

  async getSummary(portal: PortalAuthContext): Promise<PortalSummaryDto> {
    const [appts, invoices, plans, visits, consents, allFiles, medHistory, messages, rxList, meta] =
      await Promise.all([
        this.appointmentsService.listAppointments(portal.clinicId, {
          patientId: portal.patientId,
        }),
        this.billingService.listPatientInvoices(portal.clinicId, portal.patientId),
        this.treatmentPlansService.listPatientPlans(portal.clinicId, portal.patientId),
        this.visitsService.listPatientVisits(portal.clinicId, portal.patientId),
        this.patientsService.listConsents(portal.clinicId, portal.patientId),
        this.filesService.listPatientFiles(portal.clinicId, portal.patientId),
        this.patientsService.getMedicalHistory(portal.clinicId, portal.patientId),
        this.communicationsService.listLogs(portal.clinicId, {
          patientId: portal.patientId,
          limit: 50,
        }),
        this.prescriptionsService.listPatientPrescriptions(portal.clinicId, portal.patientId),
        this.dbService.withClinic(portal.clinicId, async (tx) => {
          const [clinic] = await tx
            .select({
              id: clinics.id,
              name: clinics.name,
              slug: clinics.slug,
              phone: clinics.phone,
              email: clinics.email,
              currency: clinics.currency,
              timezone: clinics.timezone,
            })
            .from(clinics)
            .where(eq(clinics.id, portal.clinicId))
            .limit(1);

          const [patient] = await tx
            .select({
              id: patients.id,
              chartNumber: patients.chartNumber,
              name: patients.name,
              phone: patients.phone,
              email: patients.email,
              marketingOptIn: patients.marketingOptIn,
            })
            .from(patients)
            .where(and(eq(patients.clinicId, portal.clinicId), eq(patients.id, portal.patientId)))
            .limit(1);

          const docs = await tx
            .select({ id: users.id, name: users.name })
            .from(users)
            .where(
              and(
                eq(users.clinicId, portal.clinicId),
                eq(users.isActive, true),
                isNull(users.deletedAt),
                inArray(users.role, ['owner', 'dentist']),
              ),
            );

          return { clinic, patient, practitioners: docs };
        }),
      ]);

    if (!meta.clinic || !meta.patient) {
      throw new AppException(
        ERROR_CODES.NOT_FOUND,
        'Portal profile not found.',
        HttpStatus.NOT_FOUND,
      );
    }

    const nowIso = new Date().toISOString();
    const upcomingAppointments = appts
      .filter(
        (a) =>
          a.startsAt >= nowIso &&
          a.status !== 'cancelled' &&
          a.status !== 'completed' &&
          a.status !== 'no_show',
      )
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    const pastAppointments = appts
      .filter((a) => !upcomingAppointments.some((u) => u.id === a.id))
      .sort((a, b) => b.startsAt.localeCompare(a.startsAt));

    const visibleInvoices = invoices.filter((i) => i.status !== 'draft' && i.status !== 'void');
    const totalBalanceDue = visibleInvoices.reduce((sum, inv) => sum + inv.balanceDue, 0);

    return {
      clinic: meta.clinic,
      patient: meta.patient,
      nextAppointment: upcomingAppointments[0] ?? null,
      upcomingAppointments,
      pastAppointments: pastAppointments.slice(0, 15),
      totalBalanceDue,
      invoices: visibleInvoices.map((inv) => ({
        id: inv.id,
        invoiceNumber: inv.invoiceNumber,
        status: inv.status,
        total: inv.total,
        amountPaid: inv.amountPaid,
        balanceDue: inv.balanceDue,
        dueDate: inv.dueDate,
        issuedAt: inv.issuedAt,
        recentPaymentMethod: null,
      })),
      treatmentPlans: plans.filter((p) => p.status !== 'draft'),
      postOpInstructions: visits
        .filter((v) => Boolean(v.postOpInstructions))
        .map((v) => ({
          visitId: v.id,
          visitDate: v.visitDate,
          dentistName: v.dentistName,
          treatmentSummary: v.treatmentSummary,
          postOpInstructions: v.postOpInstructions ?? '',
        })),
      consents: consents.map((c) => ({
        id: c.id,
        consentType: c.type,
        title: c.title,
        signedByName: c.signedByName,
        signedAt: c.signedAt,
      })),
      sharedFiles: allFiles.filter(
        (f) => f.kind === 'xray' || f.kind === 'photo' || f.kind === 'doc',
      ),
      prescriptions: rxList,
      medicalHistory: medHistory
        ? {
            allergies: medHistory.allergies,
            conditions: medHistory.conditions,
            medications: medHistory.medications,
            notes: medHistory.notes,
          }
        : null,
      messages,
      practitioners: meta.practitioners,
    };
  }

  async bookAppointment(
    portal: PortalAuthContext,
    input: PortalBookAppointmentInput,
    meta: RequestMetadata,
  ) {
    const start = new Date(input.startsAt);
    return this.appointmentsService.createAppointment(
      portal.clinicId,
      null,
      {
        patientId: portal.patientId,
        dentistId: input.dentistId ?? null,
        chairId: 'chair-1',
        appointmentType: input.appointmentType,
        title: input.reason,
        startsAt: start.toISOString(),
        durationMin: input.durationMin,
        bufferAfterMin: 0,
        allowConflict: false,
        recurrenceCount: 1,
        recurrenceIntervalDays: 7,
        notes: input.notes ?? 'Booked via Patient Portal',
      },
      meta,
    );
  }

  async transitionOwnAppointment(
    portal: PortalAuthContext,
    appointmentId: string,
    targetStatus: 'confirmed' | 'cancelled',
    input: PortalCancelAppointmentInput | undefined,
    meta: RequestMetadata,
  ) {
    const owned = await this.dbService.withClinic(portal.clinicId, async (tx) => {
      const [row] = await tx
        .select({ id: appointments.id, patientId: appointments.patientId })
        .from(appointments)
        .where(
          and(
            eq(appointments.clinicId, portal.clinicId),
            eq(appointments.id, appointmentId),
            eq(appointments.patientId, portal.patientId),
          ),
        )
        .limit(1);
      return row ?? null;
    });

    if (!owned) {
      throw new AppException(
        ERROR_CODES.NOT_FOUND,
        'Appointment not found in your portal.',
        HttpStatus.NOT_FOUND,
      );
    }

    return this.appointmentsService.transitionStatus(
      portal.clinicId,
      null,
      appointmentId,
      {
        status: targetStatus,
        ...(targetStatus === 'cancelled'
          ? { cancelReason: input?.reason || 'Cancelled via Patient Portal' }
          : {}),
      },
      meta,
    );
  }

  async approveTreatmentPlan(
    portal: PortalAuthContext,
    planId: string,
    input: PortalApprovePlanInput,
    meta: RequestMetadata,
  ) {
    const owned = await this.dbService.withClinic(portal.clinicId, async (tx) => {
      const [row] = await tx
        .select({ id: treatmentPlans.id })
        .from(treatmentPlans)
        .where(
          and(
            eq(treatmentPlans.clinicId, portal.clinicId),
            eq(treatmentPlans.id, planId),
            eq(treatmentPlans.patientId, portal.patientId),
            isNull(treatmentPlans.deletedAt),
          ),
        )
        .limit(1);
      return row ?? null;
    });

    if (!owned) {
      throw new AppException(
        ERROR_CODES.NOT_FOUND,
        'Treatment plan not found in your portal.',
        HttpStatus.NOT_FOUND,
      );
    }

    return this.treatmentPlansService.acceptPlan(portal.clinicId, null, planId, input, meta);
  }

  async signConsent(
    portal: PortalAuthContext,
    input: PortalSignConsentInput,
    meta: RequestMetadata,
  ) {
    const tmpl = CONSENT_TEMPLATES.find((t) => t.type === input.consentType);
    return this.patientsService.createConsent(
      portal.clinicId,
      null,
      portal.patientId,
      {
        type: input.consentType,
        title: input.title || tmpl?.title || 'Patient Consent Form',
        content: tmpl?.body ?? 'Signed electronically via Patient Portal.',
        signedByName: input.signedByName,
        signatureDataUrl: input.signatureDataUrl,
      },
      meta,
    );
  }

  async submitIntake(portal: PortalAuthContext, input: PortalIntakeInput, meta: RequestMetadata) {
    return this.patientsService.upsertMedicalHistory(
      portal.clinicId,
      null,
      portal.patientId,
      input,
      meta,
    );
  }

  async sendMessageToClinic(
    portal: PortalAuthContext,
    input: PortalSendMessageInput,
    meta: RequestMetadata,
  ): Promise<CommunicationLogRecord> {
    return this.dbService.withClinic(portal.clinicId, async (tx) => {
      const [clinic] = await tx
        .select({ name: clinics.name })
        .from(clinics)
        .where(eq(clinics.id, portal.clinicId))
        .limit(1);

      const [patient] = await tx
        .select({ name: patients.name, phone: patients.phone, email: patients.email })
        .from(patients)
        .where(and(eq(patients.clinicId, portal.clinicId), eq(patients.id, portal.patientId)))
        .limit(1);

      if (!patient) {
        throw new AppException(ERROR_CODES.NOT_FOUND, 'Patient not found.', HttpStatus.NOT_FOUND);
      }

      const [created] = await tx
        .insert(communicationLogs)
        .values({
          clinicId: portal.clinicId,
          patientId: portal.patientId,
          channel: patient.email ? 'email' : 'sms',
          direction: 'inbound',
          category: 'portal_reply',
          recipient: clinic?.name ?? 'Clinic Front Desk',
          subject: 'Patient Portal Message',
          body: input.body,
          status: 'delivered',
        })
        .returning();

      if (!created) {
        throw new AppException(
          ERROR_CODES.INTERNAL_ERROR,
          'Unable to send message.',
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      await this.auditService.writeInTx(tx, {
        clinicId: portal.clinicId,
        userId: null,
        entity: 'communication',
        entityId: created.id,
        action: 'create',
        after: { patientId: portal.patientId, direction: 'inbound', category: 'portal_reply' },
        meta,
      });

      return {
        id: created.id,
        clinicId: created.clinicId,
        patientId: created.patientId,
        patientName: patient.name,
        patientPhone: patient.phone,
        appointmentId: created.appointmentId,
        channel: created.channel,
        direction: created.direction,
        category: created.category,
        recipient: created.recipient,
        subject: created.subject,
        body: created.body,
        status: created.status,
        sentByUserId: null,
        sentByName: patient.name,
        sentAt: created.sentAt.toISOString(),
      };
    });
  }

  async getSharedFileContent(portal: PortalAuthContext, fileId: string, meta: RequestMetadata) {
    const patientFiles = await this.filesService.listPatientFiles(
      portal.clinicId,
      portal.patientId,
    );
    const owned = patientFiles.find(
      (f) => f.id === fileId && (f.kind === 'xray' || f.kind === 'photo' || f.kind === 'doc'),
    );
    if (!owned) {
      throw new AppException(
        ERROR_CODES.NOT_FOUND,
        'File not available in your portal.',
        HttpStatus.NOT_FOUND,
      );
    }
    return this.filesService.getFileContent(portal.clinicId, null, fileId, meta);
  }
}
