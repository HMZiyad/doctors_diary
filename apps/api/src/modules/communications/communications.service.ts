import { HttpStatus, Injectable, OnModuleDestroy } from '@nestjs/common';
import {
  ERROR_CODES,
  type CampaignDispatchResponse,
  type CommunicationLogQueryInput,
  type CommunicationLogRecord,
  type CreateMessageTemplateInput,
  type CreateRecallRuleInput,
  type MessageTemplateRecord,
  type RecallRuleRecord,
  type ReminderRunResponse,
  type RunAppointmentRemindersInput,
  type SendCampaignInput,
  type SendPatientMessageInput,
  type UpdateMessageTemplateInput,
  type UpdateRecallRuleInput,
} from '@dental-crm/shared';
import { Queue } from 'bullmq';
import { and, asc, desc, eq, gte, inArray, isNull, lte, type SQL } from 'drizzle-orm';
import Redis from 'ioredis';
import type { RequestMetadata } from '../../common/auth/types';
import { AppException } from '../../common/filters/http-exception.filter';
import { MailerService } from '../../common/security/mailer';
import { getEnv } from '../../config/env';
import { DbService, type AppDatabase } from '../../db/db.service';
import {
  appointments,
  clinics,
  communicationLogs,
  messageTemplates,
  patients,
  recallRules,
  treatmentPlans,
  users,
  type CommunicationLogRow,
  type MessageTemplateRow,
  type RecallRuleRow,
} from '../../db/schema';
import { AuditService } from '../audit/audit.service';

function todayYmd(): string {
  return new Date().toISOString().slice(0, 10);
}

function interpolateVariables(
  text: string,
  vars: { patientName: string; clinicName: string; appointmentTime?: string },
): string {
  return text
    .replaceAll('{{patientName}}', vars.patientName)
    .replaceAll('{{clinicName}}', vars.clinicName)
    .replaceAll('{{appointmentTime}}', vars.appointmentTime ?? 'your upcoming visit');
}

function mapTemplate(row: MessageTemplateRow): MessageTemplateRecord {
  return {
    id: row.id,
    clinicId: row.clinicId,
    name: row.name,
    channel: row.channel,
    category: row.category,
    subject: row.subject,
    body: row.body,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
  };
}

function mapRecall(
  row: RecallRuleRow,
  patient: { name: string; phone: string; chartNumber: string },
  today: string,
): RecallRuleRecord {
  const overdue = row.dueDate < today && (row.status === 'pending' || row.status === 'reminded');
  return {
    id: row.id,
    clinicId: row.clinicId,
    patientId: row.patientId,
    patientName: patient.name,
    patientPhone: patient.phone,
    patientChartNumber: patient.chartNumber,
    title: row.title,
    intervalMonths: row.intervalMonths,
    dueDate: row.dueDate,
    status: row.status,
    overdue,
    lastRemindedAt: row.lastRemindedAt ? row.lastRemindedAt.toISOString() : null,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
  };
}

function mapLog(
  row: CommunicationLogRow,
  patient: { name: string; phone: string },
  sentByName: string | null,
): CommunicationLogRecord {
  return {
    id: row.id,
    clinicId: row.clinicId,
    patientId: row.patientId,
    patientName: patient.name,
    patientPhone: patient.phone,
    appointmentId: row.appointmentId,
    channel: row.channel,
    direction: row.direction,
    category: row.category,
    recipient: row.recipient,
    subject: row.subject,
    body: row.body,
    status: row.status,
    sentByUserId: row.sentByUserId,
    sentByName,
    sentAt: row.sentAt.toISOString(),
  };
}

@Injectable()
export class CommunicationsService implements OnModuleDestroy {
  private reminderQueue: Queue | null = null;
  private redisConn: Redis | null = null;

  constructor(
    private readonly dbService: DbService,
    private readonly auditService: AuditService,
    private readonly mailerService: MailerService,
  ) {}

  async onModuleDestroy(): Promise<void> {
    if (this.reminderQueue) {
      await this.reminderQueue.close().catch(() => undefined);
    }
    if (this.redisConn) {
      await this.redisConn.quit().catch(() => undefined);
    }
  }

  private async enqueueAuditJob(name: string, payload: Record<string, unknown>): Promise<void> {
    const env = getEnv();
    if (env.NODE_ENV === 'test') return;
    try {
      if (!this.redisConn) {
        this.redisConn = new Redis(env.REDIS_URL, { maxRetriesPerRequest: null });
        this.reminderQueue = new Queue('communications-reminders', { connection: this.redisConn });
      }
      await this.reminderQueue?.add(name, payload, { removeOnComplete: 50, removeOnFail: 50 });
    } catch {
      // Queue telemetry is best-effort; direct delivery and DB logs already persisted cleanly.
    }
  }

  // ---- Templates ----

  async listTemplates(clinicId: string): Promise<MessageTemplateRecord[]> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const rows = await tx
        .select()
        .from(messageTemplates)
        .where(eq(messageTemplates.clinicId, clinicId))
        .orderBy(asc(messageTemplates.name));
      return rows.map(mapTemplate);
    });
  }

  async createTemplate(
    clinicId: string,
    actorUserId: string,
    input: CreateMessageTemplateInput,
    meta: RequestMetadata,
  ): Promise<MessageTemplateRecord> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const [created] = await tx
        .insert(messageTemplates)
        .values({
          clinicId,
          name: input.name,
          channel: input.channel,
          category: input.category,
          subject: input.subject ?? null,
          body: input.body,
        })
        .returning();

      if (!created) {
        throw new AppException(
          ERROR_CODES.INTERNAL_ERROR,
          'Unable to save message template.',
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'message_template',
        entityId: created.id,
        action: 'create',
        after: { name: created.name, channel: created.channel, category: created.category },
        meta,
      });

      return mapTemplate(created);
    });
  }

  async updateTemplate(
    clinicId: string,
    actorUserId: string,
    id: string,
    input: UpdateMessageTemplateInput,
    meta: RequestMetadata,
  ): Promise<MessageTemplateRecord> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const [existing] = await tx
        .select()
        .from(messageTemplates)
        .where(and(eq(messageTemplates.clinicId, clinicId), eq(messageTemplates.id, id)))
        .limit(1);

      if (!existing) {
        throw new AppException(
          ERROR_CODES.NOT_FOUND,
          'Message template not found.',
          HttpStatus.NOT_FOUND,
        );
      }

      const [updated] = await tx
        .update(messageTemplates)
        .set({
          name: input.name ?? existing.name,
          channel: input.channel ?? existing.channel,
          category: input.category ?? existing.category,
          subject: input.subject !== undefined ? input.subject : existing.subject,
          body: input.body ?? existing.body,
          isActive: input.isActive !== undefined ? input.isActive : existing.isActive,
          updatedAt: new Date(),
        })
        .where(and(eq(messageTemplates.clinicId, clinicId), eq(messageTemplates.id, id)))
        .returning();

      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'message_template',
        entityId: id,
        action: 'update',
        after: { name: updated?.name },
        meta,
      });

      return mapTemplate(updated ?? existing);
    });
  }

  async deleteTemplate(
    clinicId: string,
    actorUserId: string,
    id: string,
    meta: RequestMetadata,
  ): Promise<void> {
    await this.dbService.withClinic(clinicId, async (tx) => {
      const [deleted] = await tx
        .delete(messageTemplates)
        .where(and(eq(messageTemplates.clinicId, clinicId), eq(messageTemplates.id, id)))
        .returning({ id: messageTemplates.id, name: messageTemplates.name });

      if (!deleted) {
        throw new AppException(
          ERROR_CODES.NOT_FOUND,
          'Message template not found.',
          HttpStatus.NOT_FOUND,
        );
      }

      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'message_template',
        entityId: id,
        action: 'delete',
        before: { name: deleted.name },
        meta,
      });
    });
  }

  // ---- Dispatch & Logs ----

  private async dispatchSingleInTx(
    tx: AppDatabase,
    params: {
      clinicId: string;
      clinicName: string;
      actorUserId: string | null;
      patient: { id: string; name: string; phone: string; email: string | null };
      appointmentId: string | null;
      appointmentTime?: string;
      channel: SendPatientMessageInput['channel'];
      category: SendPatientMessageInput['category'];
      subject?: string | null;
      body: string;
      meta: RequestMetadata;
    },
  ): Promise<CommunicationLogRecord> {
    const recipient =
      params.channel === 'email' ? (params.patient.email ?? '') : params.patient.phone;

    if (params.channel === 'email' && !params.patient.email) {
      throw new AppException(
        ERROR_CODES.VALIDATION_ERROR,
        `${params.patient.name} does not have an email address on file.`,
        HttpStatus.BAD_REQUEST,
      );
    }

    const renderedBody = interpolateVariables(params.body, {
      patientName: params.patient.name,
      clinicName: params.clinicName,
      appointmentTime: params.appointmentTime,
    });
    const renderedSubject = params.subject
      ? interpolateVariables(params.subject, {
          patientName: params.patient.name,
          clinicName: params.clinicName,
          appointmentTime: params.appointmentTime,
        })
      : params.channel === 'email'
        ? `Message from ${params.clinicName}`
        : null;

    let deliveryStatus: 'sent' | 'failed' = 'sent';
    if (params.channel === 'email' && params.patient.email) {
      try {
        await this.mailerService.sendMail({
          to: params.patient.email,
          subject: renderedSubject ?? `Message from ${params.clinicName}`,
          text: renderedBody,
          html: `<p>${renderedBody.replace(/\n/g, '<br/>')}</p>`,
        });
      } catch {
        deliveryStatus = 'failed';
      }
    }

    const [created] = await tx
      .insert(communicationLogs)
      .values({
        clinicId: params.clinicId,
        patientId: params.patient.id,
        appointmentId: params.appointmentId,
        channel: params.channel,
        direction: 'outbound',
        category: params.category,
        recipient,
        subject: renderedSubject,
        body: renderedBody,
        status: deliveryStatus,
        sentByUserId: params.actorUserId,
      })
      .returning();

    if (!created) {
      throw new AppException(
        ERROR_CODES.INTERNAL_ERROR,
        'Failed to persist communication log.',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    await this.auditService.writeInTx(tx, {
      clinicId: params.clinicId,
      userId: params.actorUserId,
      entity: 'communication',
      entityId: created.id,
      action: 'create',
      after: {
        patientId: params.patient.id,
        channel: params.channel,
        category: params.category,
        status: deliveryStatus,
      },
      meta: params.meta,
    });

    const actorRow = params.actorUserId
      ? (
          await tx
            .select({ name: users.name })
            .from(users)
            .where(eq(users.id, params.actorUserId))
            .limit(1)
        )[0]
      : null;

    return mapLog(
      created,
      { name: params.patient.name, phone: params.patient.phone },
      actorRow?.name ?? null,
    );
  }

  async listLogs(
    clinicId: string,
    query: CommunicationLogQueryInput,
  ): Promise<CommunicationLogRecord[]> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const conditions: SQL[] = [eq(communicationLogs.clinicId, clinicId)];
      if (query.patientId) conditions.push(eq(communicationLogs.patientId, query.patientId));
      if (query.channel) conditions.push(eq(communicationLogs.channel, query.channel));
      if (query.category) conditions.push(eq(communicationLogs.category, query.category));

      const rows = await tx
        .select({
          log: communicationLogs,
          patientName: patients.name,
          patientPhone: patients.phone,
          sentByName: users.name,
        })
        .from(communicationLogs)
        .innerJoin(
          patients,
          and(eq(patients.id, communicationLogs.patientId), eq(patients.clinicId, clinicId)),
        )
        .leftJoin(
          users,
          and(eq(users.id, communicationLogs.sentByUserId), eq(users.clinicId, clinicId)),
        )
        .where(and(...conditions))
        .orderBy(desc(communicationLogs.sentAt))
        .limit(query.limit);

      return rows.map((r) =>
        mapLog(r.log, { name: r.patientName, phone: r.patientPhone }, r.sentByName ?? null),
      );
    });
  }

  async sendMessage(
    clinicId: string,
    actorUserId: string,
    input: SendPatientMessageInput,
    meta: RequestMetadata,
  ): Promise<CommunicationLogRecord> {
    const result = await this.dbService.withClinic(clinicId, async (tx) => {
      const [clinic] = await tx
        .select({ name: clinics.name })
        .from(clinics)
        .where(eq(clinics.id, clinicId))
        .limit(1);

      const [patient] = await tx
        .select({
          id: patients.id,
          name: patients.name,
          phone: patients.phone,
          email: patients.email,
        })
        .from(patients)
        .where(
          and(
            eq(patients.clinicId, clinicId),
            eq(patients.id, input.patientId),
            isNull(patients.deletedAt),
          ),
        )
        .limit(1);

      if (!patient) {
        throw new AppException(ERROR_CODES.NOT_FOUND, 'Patient not found.', HttpStatus.NOT_FOUND);
      }

      return this.dispatchSingleInTx(tx, {
        clinicId,
        clinicName: clinic?.name ?? 'Dental Clinic',
        actorUserId,
        patient,
        appointmentId: input.appointmentId ?? null,
        channel: input.channel,
        category: input.category,
        subject: input.subject ?? null,
        body: input.body,
        meta,
      });
    });

    await this.enqueueAuditJob('single-message', { clinicId, logId: result.id });
    return result;
  }

  async runAppointmentReminders(
    clinicId: string,
    actorUserId: string,
    input: RunAppointmentRemindersInput,
    meta: RequestMetadata,
  ): Promise<ReminderRunResponse> {
    const now = new Date();
    const until = new Date(now.getTime() + input.hoursAhead * 3_600_000);

    const outcome = await this.dbService.withClinic(clinicId, async (tx) => {
      const [clinic] = await tx
        .select({ name: clinics.name })
        .from(clinics)
        .where(eq(clinics.id, clinicId))
        .limit(1);
      const clinicName = clinic?.name ?? 'Dental Clinic';

      const upcoming = await tx
        .select({
          apptId: appointments.id,
          startsAt: appointments.startsAt,
          patientId: patients.id,
          patientName: patients.name,
          patientPhone: patients.phone,
          patientEmail: patients.email,
        })
        .from(appointments)
        .innerJoin(
          patients,
          and(eq(patients.id, appointments.patientId), eq(patients.clinicId, clinicId)),
        )
        .where(
          and(
            eq(appointments.clinicId, clinicId),
            inArray(appointments.status, ['booked', 'confirmed']),
            gte(appointments.startsAt, now),
            lte(appointments.startsAt, until),
            isNull(patients.deletedAt),
          ),
        );

      if (upcoming.length === 0) {
        return { matchedCount: 0, sentCount: 0, logs: [] as CommunicationLogRecord[] };
      }

      const apptIds = upcoming.map((u) => u.apptId);
      const alreadyReminded = await tx
        .select({ appointmentId: communicationLogs.appointmentId })
        .from(communicationLogs)
        .where(
          and(
            eq(communicationLogs.clinicId, clinicId),
            eq(communicationLogs.category, 'appointment_reminder'),
            inArray(communicationLogs.appointmentId, apptIds),
          ),
        );
      const remindedSet = new Set(alreadyReminded.map((r) => r.appointmentId).filter(Boolean));

      const logs: CommunicationLogRecord[] = [];
      for (const item of upcoming) {
        if (remindedSet.has(item.apptId)) continue;
        if (input.channel === 'email' && !item.patientEmail) continue;

        const apptTime = item.startsAt.toLocaleString('en-US', {
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          timeZone: 'UTC',
        });
        const log = await this.dispatchSingleInTx(tx, {
          clinicId,
          clinicName,
          actorUserId,
          patient: {
            id: item.patientId,
            name: item.patientName,
            phone: item.patientPhone,
            email: item.patientEmail,
          },
          appointmentId: item.apptId,
          appointmentTime: `${apptTime} UTC`,
          channel: input.channel,
          category: 'appointment_reminder',
          subject: `Appointment reminder from ${clinicName}`,
          body: 'Hi {{patientName}}, friendly reminder for your dental appointment at {{clinicName}} on {{appointmentTime}}. Visit the Patient Portal to confirm or reschedule.',
          meta,
        });
        logs.push(log);
      }

      return { matchedCount: upcoming.length, sentCount: logs.length, logs };
    });

    await this.enqueueAuditJob('appointment-reminders-batch', {
      clinicId,
      sentCount: outcome.sentCount,
    });
    return outcome;
  }

  async sendCampaign(
    clinicId: string,
    actorUserId: string,
    input: SendCampaignInput,
    meta: RequestMetadata,
  ): Promise<CampaignDispatchResponse> {
    const today = todayYmd();
    const monthToken = `-${today.slice(5, 7)}-`;

    const result = await this.dbService.withClinic(clinicId, async (tx) => {
      const [clinic] = await tx
        .select({ name: clinics.name })
        .from(clinics)
        .where(eq(clinics.id, clinicId))
        .limit(1);
      const clinicName = clinic?.name ?? 'Dental Clinic';

      const allPatients = await tx
        .select({
          id: patients.id,
          name: patients.name,
          phone: patients.phone,
          email: patients.email,
          dob: patients.dob,
          marketingOptIn: patients.marketingOptIn,
        })
        .from(patients)
        .where(and(eq(patients.clinicId, clinicId), isNull(patients.deletedAt)));

      let candidateIds: Set<string>;
      if (input.segment === 'overdue_recall') {
        const rows = await tx
          .select({ patientId: recallRules.patientId })
          .from(recallRules)
          .where(
            and(
              eq(recallRules.clinicId, clinicId),
              inArray(recallRules.status, ['pending', 'reminded']),
              lte(recallRules.dueDate, today),
            ),
          );
        candidateIds = new Set(rows.map((r) => r.patientId));
      } else if (input.segment === 'unaccepted_plans') {
        const rows = await tx
          .select({ patientId: treatmentPlans.patientId })
          .from(treatmentPlans)
          .where(
            and(
              eq(treatmentPlans.clinicId, clinicId),
              eq(treatmentPlans.status, 'presented'),
              isNull(treatmentPlans.deletedAt),
            ),
          );
        candidateIds = new Set(rows.map((r) => r.patientId));
      } else if (input.segment === 'birthdays_this_month') {
        candidateIds = new Set(
          allPatients.filter((p) => p.dob && p.dob.includes(monthToken)).map((p) => p.id),
        );
      } else {
        candidateIds = new Set(allPatients.map((p) => p.id));
      }

      const segmentPatients = allPatients.filter((p) => candidateIds.has(p.id));
      let skippedOptOutCount = 0;
      let failedCount = 0;
      const logs: CommunicationLogRecord[] = [];

      for (const p of segmentPatients) {
        if (!p.marketingOptIn) {
          skippedOptOutCount += 1;
          continue;
        }
        if (input.channel === 'email' && !p.email) {
          failedCount += 1;
          continue;
        }
        const log = await this.dispatchSingleInTx(tx, {
          clinicId,
          clinicName,
          actorUserId,
          patient: p,
          appointmentId: null,
          channel: input.channel,
          category: 'campaign',
          subject: input.subject ?? `Update from ${clinicName}`,
          body: input.body,
          meta,
        });
        logs.push(log);
        if (log.status === 'failed') failedCount += 1;
      }

      return {
        sentCount: logs.length,
        skippedOptOutCount,
        failedCount,
        logs,
      };
    });

    await this.enqueueAuditJob('campaign-dispatch', {
      clinicId,
      segment: input.segment,
      sentCount: result.sentCount,
    });
    return result;
  }

  // ---- Recalls ----

  async listRecalls(clinicId: string): Promise<RecallRuleRecord[]> {
    const today = todayYmd();
    return this.dbService.withClinic(clinicId, async (tx) => {
      const rows = await tx
        .select({
          recall: recallRules,
          patientName: patients.name,
          patientPhone: patients.phone,
          chartNumber: patients.chartNumber,
        })
        .from(recallRules)
        .innerJoin(
          patients,
          and(eq(patients.id, recallRules.patientId), eq(patients.clinicId, clinicId)),
        )
        .where(and(eq(recallRules.clinicId, clinicId), isNull(patients.deletedAt)))
        .orderBy(asc(recallRules.dueDate));

      const mapped = rows.map((r) =>
        mapRecall(
          r.recall,
          { name: r.patientName, phone: r.patientPhone, chartNumber: r.chartNumber },
          today,
        ),
      );
      mapped.sort((a, b) => Number(b.overdue) - Number(a.overdue));
      return mapped;
    });
  }

  async createRecall(
    clinicId: string,
    actorUserId: string,
    input: CreateRecallRuleInput,
    meta: RequestMetadata,
  ): Promise<RecallRuleRecord> {
    const today = todayYmd();
    return this.dbService.withClinic(clinicId, async (tx) => {
      const [patient] = await tx
        .select({
          id: patients.id,
          name: patients.name,
          phone: patients.phone,
          chartNumber: patients.chartNumber,
        })
        .from(patients)
        .where(
          and(
            eq(patients.clinicId, clinicId),
            eq(patients.id, input.patientId),
            isNull(patients.deletedAt),
          ),
        )
        .limit(1);

      if (!patient) {
        throw new AppException(ERROR_CODES.NOT_FOUND, 'Patient not found.', HttpStatus.NOT_FOUND);
      }

      const [created] = await tx
        .insert(recallRules)
        .values({
          clinicId,
          patientId: input.patientId,
          title: input.title,
          intervalMonths: input.intervalMonths,
          dueDate: input.dueDate,
          status: 'pending',
          notes: input.notes ?? null,
          createdBy: actorUserId,
        })
        .returning();

      if (!created) {
        throw new AppException(
          ERROR_CODES.INTERNAL_ERROR,
          'Unable to create recall rule.',
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'recall_rule',
        entityId: created.id,
        action: 'create',
        after: { patientId: input.patientId, title: created.title, dueDate: created.dueDate },
        meta,
      });

      return mapRecall(created, patient, today);
    });
  }

  async updateRecall(
    clinicId: string,
    actorUserId: string,
    id: string,
    input: UpdateRecallRuleInput,
    meta: RequestMetadata,
  ): Promise<RecallRuleRecord> {
    const today = todayYmd();
    return this.dbService.withClinic(clinicId, async (tx) => {
      const [existingRow] = await tx
        .select({
          recall: recallRules,
          patientName: patients.name,
          patientPhone: patients.phone,
          chartNumber: patients.chartNumber,
        })
        .from(recallRules)
        .innerJoin(
          patients,
          and(eq(patients.id, recallRules.patientId), eq(patients.clinicId, clinicId)),
        )
        .where(and(eq(recallRules.clinicId, clinicId), eq(recallRules.id, id)))
        .limit(1);

      if (!existingRow) {
        throw new AppException(
          ERROR_CODES.NOT_FOUND,
          'Recall rule not found.',
          HttpStatus.NOT_FOUND,
        );
      }

      const existing = existingRow.recall;
      const nextStatus = input.status ?? existing.status;

      const [updated] = await tx
        .update(recallRules)
        .set({
          title: input.title ?? existing.title,
          intervalMonths: input.intervalMonths ?? existing.intervalMonths,
          dueDate: input.dueDate ?? existing.dueDate,
          status: nextStatus,
          lastRemindedAt:
            input.status === 'reminded' && existing.status !== 'reminded'
              ? new Date()
              : existing.lastRemindedAt,
          notes: input.notes !== undefined ? input.notes : existing.notes,
          updatedAt: new Date(),
        })
        .where(and(eq(recallRules.clinicId, clinicId), eq(recallRules.id, id)))
        .returning();

      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'recall_rule',
        entityId: id,
        action: 'update',
        before: { status: existing.status, dueDate: existing.dueDate },
        after: { status: nextStatus, dueDate: updated?.dueDate ?? existing.dueDate },
        meta,
      });

      return mapRecall(
        updated ?? existing,
        {
          name: existingRow.patientName,
          phone: existingRow.patientPhone,
          chartNumber: existingRow.chartNumber,
        },
        today,
      );
    });
  }
}
