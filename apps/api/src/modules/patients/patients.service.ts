import { HttpStatus, Injectable } from '@nestjs/common';
import {
  ERROR_CODES,
  type ConsentRecord,
  type CreateConsentInput,
  type CreatePatientInput,
  type DuplicateCheckQuery,
  type DuplicatePatientMatch,
  type MedicalHistoryRecord,
  type MedicalHistoryRevision,
  type PatientDetail,
  type PatientListResponse,
  type PatientQueryInput,
  type PatientSummary,
  type UpdatePatientInput,
  type UpsertMedicalHistoryInput,
} from '@dental-crm/shared';
import { and, desc, eq, ilike, isNull, ne, or, sql, type SQL } from 'drizzle-orm';
import type { RequestMetadata } from '../../common/auth/types';
import { AppException } from '../../common/filters/http-exception.filter';
import { DbService, type AppDatabase } from '../../db/db.service';
import {
  consents,
  files,
  medicalHistory,
  medicalHistoryRevisions,
  patients,
  users,
  type MedicalHistoryRow,
  type PatientRow,
} from '../../db/schema';
import { AuditService } from '../audit/audit.service';
import { FilesService } from '../files/files.service';

function normalizePhoneDigits(phone: string): string {
  return phone.replace(/\D/g, '');
}

function mapPatientSummary(
  row: PatientRow,
  med?: { allergies: string[]; physicianConsultRequired: boolean } | null,
): PatientSummary {
  return {
    id: row.id,
    clinicId: row.clinicId,
    chartNumber: row.chartNumber,
    name: row.name,
    dob: row.dob,
    sex: row.sex,
    phone: row.phone,
    email: row.email,
    tags: row.tags ?? [],
    allergies: med?.allergies ?? [],
    physicianConsultRequired: med?.physicianConsultRequired ?? false,
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapPatientDetail(
  row: PatientRow,
  med?: { allergies: string[]; physicianConsultRequired: boolean } | null,
): PatientDetail {
  return {
    ...mapPatientSummary(row, med),
    address: row.address,
    occupation: row.occupation,
    emergencyContact: row.emergencyContact ?? null,
    guardianName: row.guardianName,
    guardianPhone: row.guardianPhone,
    referralSource: row.referralSource,
    notes: row.notes,
    photoFileId: row.photoFileId,
  };
}

function mapMedicalHistory(
  row: MedicalHistoryRow,
  updatedByName: string | null,
): MedicalHistoryRecord {
  return {
    id: row.id,
    clinicId: row.clinicId,
    patientId: row.patientId,
    allergies: row.allergies ?? [],
    allergyNotes: row.allergyNotes,
    conditions: row.conditions ?? [],
    medications: row.medications ?? [],
    previousDentalHistory: row.previousDentalHistory,
    habits: row.habits ?? [],
    physicianConsultRequired: row.physicianConsultRequired,
    physicianNotes: row.physicianNotes,
    notes: row.notes,
    updatedBy: row.updatedBy,
    updatedByName,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function computeChangedMedicalFields(
  prev: MedicalHistoryRow | null,
  next: UpsertMedicalHistoryInput,
): string[] {
  if (!prev) {
    return [
      ...(next.allergies.length ? ['allergies'] : []),
      ...(next.allergyNotes ? ['allergyNotes'] : []),
      ...(next.conditions.length ? ['conditions'] : []),
      ...(next.medications.length ? ['medications'] : []),
      ...(next.previousDentalHistory ? ['previousDentalHistory'] : []),
      ...(next.habits.length ? ['habits'] : []),
      ...(next.physicianConsultRequired ? ['physicianConsultRequired'] : []),
      ...(next.physicianNotes ? ['physicianNotes'] : []),
      ...(next.notes ? ['notes'] : []),
    ];
  }

  const changed: string[] = [];
  if (JSON.stringify(prev.allergies ?? []) !== JSON.stringify(next.allergies))
    changed.push('allergies');
  if ((prev.allergyNotes ?? null) !== (next.allergyNotes ?? null)) changed.push('allergyNotes');
  if (JSON.stringify(prev.conditions ?? []) !== JSON.stringify(next.conditions))
    changed.push('conditions');
  if (JSON.stringify(prev.medications ?? []) !== JSON.stringify(next.medications))
    changed.push('medications');
  if ((prev.previousDentalHistory ?? null) !== (next.previousDentalHistory ?? null)) {
    changed.push('previousDentalHistory');
  }
  if (JSON.stringify(prev.habits ?? []) !== JSON.stringify(next.habits)) changed.push('habits');
  if (prev.physicianConsultRequired !== next.physicianConsultRequired) {
    changed.push('physicianConsultRequired');
  }
  if ((prev.physicianNotes ?? null) !== (next.physicianNotes ?? null)) {
    changed.push('physicianNotes');
  }
  if ((prev.notes ?? null) !== (next.notes ?? null)) changed.push('notes');
  return changed;
}

@Injectable()
export class PatientsService {
  constructor(
    private readonly dbService: DbService,
    private readonly auditService: AuditService,
    private readonly filesService: FilesService,
  ) {}

  async listPatients(clinicId: string, query: PatientQueryInput): Promise<PatientListResponse> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const conditions: SQL[] = [eq(patients.clinicId, clinicId)];

      if (!query.includeArchived) {
        conditions.push(isNull(patients.deletedAt));
      }

      if (query.query) {
        const pattern = `%${query.query}%`;
        const searchCond = or(
          ilike(patients.name, pattern),
          ilike(patients.phone, pattern),
          ilike(patients.chartNumber, pattern),
        );
        if (searchCond) conditions.push(searchCond);
      }

      if (query.tag) {
        conditions.push(sql`${patients.tags} @> ${JSON.stringify([query.tag])}::jsonb`);
      }

      const whereClause = and(...conditions);

      const [rows, countRows] = await Promise.all([
        tx
          .select({
            patient: patients,
            allergies: medicalHistory.allergies,
            physicianConsultRequired: medicalHistory.physicianConsultRequired,
          })
          .from(patients)
          .leftJoin(
            medicalHistory,
            and(
              eq(medicalHistory.patientId, patients.id),
              eq(medicalHistory.clinicId, patients.clinicId),
            ),
          )
          .where(whereClause)
          .orderBy(desc(patients.createdAt))
          .limit(query.limit)
          .offset(query.offset),
        tx
          .select({ count: sql<number>`count(*)::int` })
          .from(patients)
          .where(whereClause),
      ]);

      return {
        items: rows.map((r) =>
          mapPatientSummary(r.patient, {
            allergies: r.allergies ?? [],
            physicianConsultRequired: r.physicianConsultRequired ?? false,
          }),
        ),
        total: countRows[0]?.count ?? 0,
        limit: query.limit,
        offset: query.offset,
      };
    });
  }

  async checkDuplicates(
    clinicId: string,
    query: DuplicateCheckQuery,
  ): Promise<DuplicatePatientMatch[]> {
    const normalizedPhone = query.phone ? normalizePhoneDigits(query.phone) : '';
    const trimmedName = query.name?.trim().toLowerCase() ?? '';

    if (normalizedPhone.length < 6 && trimmedName.length < 2) {
      return [];
    }

    return this.dbService.withClinic(clinicId, async (tx) => {
      const conditions: SQL[] = [eq(patients.clinicId, clinicId), isNull(patients.deletedAt)];
      if (query.excludeId) {
        conditions.push(ne(patients.id, query.excludeId));
      }

      const candidates = await tx
        .select({
          id: patients.id,
          chartNumber: patients.chartNumber,
          name: patients.name,
          phone: patients.phone,
          dob: patients.dob,
        })
        .from(patients)
        .where(and(...conditions))
        .limit(500);

      const matches: DuplicatePatientMatch[] = [];
      for (const candidate of candidates) {
        const candidateDigits = normalizePhoneDigits(candidate.phone);
        const phoneMatch =
          normalizedPhone.length >= 6 &&
          candidateDigits.length >= 6 &&
          (candidateDigits === normalizedPhone ||
            candidateDigits.endsWith(normalizedPhone.slice(-7)) ||
            normalizedPhone.endsWith(candidateDigits.slice(-7)));

        const nameMatch =
          trimmedName.length >= 2 && candidate.name.trim().toLowerCase() === trimmedName;
        const dobMatch = Boolean(query.dob && candidate.dob && candidate.dob === query.dob);

        if (phoneMatch) {
          matches.push({ ...candidate, matchReason: 'Same phone number' });
        } else if (nameMatch && dobMatch) {
          matches.push({ ...candidate, matchReason: 'Same name and date of birth' });
        } else if (nameMatch) {
          matches.push({ ...candidate, matchReason: 'Similar name' });
        }
      }

      return matches.slice(0, 5);
    });
  }

  async createPatient(
    clinicId: string,
    actorUserId: string,
    input: CreatePatientInput,
    meta: RequestMetadata,
  ): Promise<PatientDetail> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const chartNumber = await this.generateNextChartNumber(tx, clinicId);

      const [created] = await tx
        .insert(patients)
        .values({
          clinicId,
          chartNumber,
          name: input.name,
          dob: input.dob ?? null,
          sex: input.sex ?? null,
          phone: input.phone,
          email: input.email ? input.email : null,
          address: input.address ?? null,
          occupation: input.occupation ?? null,
          emergencyContact: input.emergencyContact ?? null,
          guardianName: input.guardianName ?? null,
          guardianPhone: input.guardianPhone ?? null,
          referralSource: input.referralSource ?? null,
          tags: input.tags ?? [],
          notes: input.notes ?? null,
          createdBy: actorUserId,
        })
        .returning();

      if (!created) {
        throw new AppException(
          ERROR_CODES.INTERNAL_ERROR,
          'Could not create patient record.',
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      const detail = mapPatientDetail(created, null);
      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'patient',
        entityId: created.id,
        action: 'create',
        after: detail as unknown as Record<string, unknown>,
        meta,
      });

      return detail;
    });
  }

  async getPatient(
    clinicId: string,
    actorUserId: string,
    patientId: string,
    meta: RequestMetadata,
  ): Promise<PatientDetail> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const row = await this.findPatientWithAlerts(tx, clinicId, patientId);

      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'patient',
        entityId: patientId,
        action: 'read_sensitive',
        meta,
      });

      return row;
    });
  }

  async updatePatient(
    clinicId: string,
    actorUserId: string,
    patientId: string,
    input: UpdatePatientInput,
    meta: RequestMetadata,
  ): Promise<PatientDetail> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const [existing] = await tx
        .select()
        .from(patients)
        .where(and(eq(patients.id, patientId), eq(patients.clinicId, clinicId)))
        .limit(1);

      if (!existing) {
        throw new AppException(ERROR_CODES.NOT_FOUND, 'Patient not found.', HttpStatus.NOT_FOUND);
      }

      const [updated] = await tx
        .update(patients)
        .set({
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.dob !== undefined ? { dob: input.dob } : {}),
          ...(input.sex !== undefined ? { sex: input.sex } : {}),
          ...(input.phone !== undefined ? { phone: input.phone } : {}),
          ...(input.email !== undefined ? { email: input.email ? input.email : null } : {}),
          ...(input.address !== undefined ? { address: input.address } : {}),
          ...(input.occupation !== undefined ? { occupation: input.occupation } : {}),
          ...(input.emergencyContact !== undefined
            ? { emergencyContact: input.emergencyContact }
            : {}),
          ...(input.guardianName !== undefined ? { guardianName: input.guardianName } : {}),
          ...(input.guardianPhone !== undefined ? { guardianPhone: input.guardianPhone } : {}),
          ...(input.referralSource !== undefined ? { referralSource: input.referralSource } : {}),
          ...(input.tags !== undefined ? { tags: input.tags } : {}),
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
          updatedAt: new Date(),
        })
        .where(and(eq(patients.id, patientId), eq(patients.clinicId, clinicId)))
        .returning();

      if (!updated) {
        throw new AppException(ERROR_CODES.NOT_FOUND, 'Patient not found.', HttpStatus.NOT_FOUND);
      }

      const detail = await this.findPatientWithAlerts(tx, clinicId, patientId);

      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'patient',
        entityId: patientId,
        action: 'update',
        before: mapPatientDetail(existing, null) as unknown as Record<string, unknown>,
        after: detail as unknown as Record<string, unknown>,
        meta,
      });

      return detail;
    });
  }

  async archivePatient(
    clinicId: string,
    actorUserId: string,
    patientId: string,
    meta: RequestMetadata,
  ): Promise<PatientDetail> {
    return this.setArchiveState(clinicId, actorUserId, patientId, true, meta);
  }

  async restorePatient(
    clinicId: string,
    actorUserId: string,
    patientId: string,
    meta: RequestMetadata,
  ): Promise<PatientDetail> {
    return this.setArchiveState(clinicId, actorUserId, patientId, false, meta);
  }

  async getMedicalHistory(
    clinicId: string,
    patientId: string,
  ): Promise<MedicalHistoryRecord | null> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      await this.ensurePatientExists(tx, clinicId, patientId);

      const [row] = await tx
        .select({
          history: medicalHistory,
          updatedByName: users.name,
        })
        .from(medicalHistory)
        .leftJoin(users, eq(users.id, medicalHistory.updatedBy))
        .where(and(eq(medicalHistory.clinicId, clinicId), eq(medicalHistory.patientId, patientId)))
        .limit(1);

      return row ? mapMedicalHistory(row.history, row.updatedByName ?? null) : null;
    });
  }

  async upsertMedicalHistory(
    clinicId: string,
    actorUserId: string | null,
    patientId: string,
    input: UpsertMedicalHistoryInput,
    meta: RequestMetadata,
  ): Promise<MedicalHistoryRecord> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      await this.ensurePatientExists(tx, clinicId, patientId);

      const [existing] = await tx
        .select()
        .from(medicalHistory)
        .where(and(eq(medicalHistory.clinicId, clinicId), eq(medicalHistory.patientId, patientId)))
        .limit(1);

      const changedFields = computeChangedMedicalFields(existing ?? null, input);
      const now = new Date();

      let saved: MedicalHistoryRow | undefined;
      if (existing) {
        const [updated] = await tx
          .update(medicalHistory)
          .set({
            allergies: input.allergies,
            allergyNotes: input.allergyNotes ?? null,
            conditions: input.conditions,
            medications: input.medications,
            previousDentalHistory: input.previousDentalHistory ?? null,
            habits: input.habits,
            physicianConsultRequired: input.physicianConsultRequired,
            physicianNotes: input.physicianNotes ?? null,
            notes: input.notes ?? null,
            updatedBy: actorUserId,
            updatedAt: now,
          })
          .where(eq(medicalHistory.id, existing.id))
          .returning();
        saved = updated;
      } else {
        const [created] = await tx
          .insert(medicalHistory)
          .values({
            clinicId,
            patientId,
            allergies: input.allergies,
            allergyNotes: input.allergyNotes ?? null,
            conditions: input.conditions,
            medications: input.medications,
            previousDentalHistory: input.previousDentalHistory ?? null,
            habits: input.habits,
            physicianConsultRequired: input.physicianConsultRequired,
            physicianNotes: input.physicianNotes ?? null,
            notes: input.notes ?? null,
            updatedBy: actorUserId,
            updatedAt: now,
          })
          .returning();
        saved = created;
      }

      if (!saved) {
        throw new AppException(
          ERROR_CODES.INTERNAL_ERROR,
          'Unable to save medical history.',
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      await tx.insert(medicalHistoryRevisions).values({
        clinicId,
        patientId,
        medicalHistoryId: saved.id,
        changedFields: changedFields.length > 0 ? changedFields : ['verified'],
        snapshot: input,
        updatedBy: actorUserId,
      });

      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'medical_history',
        entityId: patientId,
        action: existing ? 'update' : 'create',
        before: existing ? (existing as unknown as Record<string, unknown>) : null,
        after: saved as unknown as Record<string, unknown>,
        meta,
      });

      const actor = actorUserId
        ? (
            await tx
              .select({ name: users.name })
              .from(users)
              .where(eq(users.id, actorUserId))
              .limit(1)
          )[0]
        : null;

      return mapMedicalHistory(saved, actor?.name ?? null);
    });
  }

  async listMedicalHistoryRevisions(
    clinicId: string,
    patientId: string,
  ): Promise<MedicalHistoryRevision[]> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      await this.ensurePatientExists(tx, clinicId, patientId);

      const rows = await tx
        .select({
          rev: medicalHistoryRevisions,
          updatedByName: users.name,
        })
        .from(medicalHistoryRevisions)
        .leftJoin(users, eq(users.id, medicalHistoryRevisions.updatedBy))
        .where(
          and(
            eq(medicalHistoryRevisions.clinicId, clinicId),
            eq(medicalHistoryRevisions.patientId, patientId),
          ),
        )
        .orderBy(desc(medicalHistoryRevisions.createdAt))
        .limit(50);

      return rows.map((r) => ({
        id: r.rev.id,
        patientId: r.rev.patientId,
        changedFields: r.rev.changedFields ?? [],
        snapshot: r.rev.snapshot,
        updatedBy: r.rev.updatedBy,
        updatedByName: r.updatedByName ?? null,
        createdAt: r.rev.createdAt.toISOString(),
      }));
    });
  }

  async listConsents(clinicId: string, patientId: string): Promise<ConsentRecord[]> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      await this.ensurePatientExists(tx, clinicId, patientId);

      const rows = await tx
        .select({
          consent: consents,
          createdByName: users.name,
        })
        .from(consents)
        .leftJoin(users, eq(users.id, consents.createdBy))
        .where(and(eq(consents.clinicId, clinicId), eq(consents.patientId, patientId)))
        .orderBy(desc(consents.signedAt));

      return rows.map((r) => ({
        id: r.consent.id,
        clinicId: r.consent.clinicId,
        patientId: r.consent.patientId,
        type: r.consent.type,
        title: r.consent.title,
        content: r.consent.content,
        signedByName: r.consent.signedByName,
        signatureFileId: r.consent.signatureFileId,
        signedAt: r.consent.signedAt.toISOString(),
        createdBy: r.consent.createdBy,
        createdByName: r.createdByName ?? null,
      }));
    });
  }

  async createConsent(
    clinicId: string,
    actorUserId: string | null,
    patientId: string,
    input: CreateConsentInput,
    meta: RequestMetadata,
  ): Promise<ConsentRecord> {
    const match = /^data:(image\/(?:png|svg\+xml));base64,([A-Za-z0-9+/=]+)$/.exec(
      input.signatureDataUrl,
    );
    if (!match || !match[1] || !match[2]) {
      throw new AppException(
        ERROR_CODES.VALIDATION_ERROR,
        'Invalid signature image format.',
        HttpStatus.BAD_REQUEST,
      );
    }

    const mime = match[1];
    const ext = mime === 'image/png' ? 'png' : 'svg';
    const buffer = Buffer.from(match[2], 'base64');

    return this.dbService.withClinic(clinicId, async (tx) => {
      await this.ensurePatientExists(tx, clinicId, patientId);

      const signatureFile = await this.filesService.uploadSignatureBufferInTx(tx, {
        clinicId,
        patientId,
        actorUserId,
        filename: `consent-signature-${Date.now()}.${ext}`,
        mime,
        buffer,
        meta,
      });

      const [created] = await tx
        .insert(consents)
        .values({
          clinicId,
          patientId,
          type: input.type,
          title: input.title,
          content: input.content,
          signedByName: input.signedByName,
          signatureFileId: signatureFile.id,
          createdBy: actorUserId,
        })
        .returning();

      if (!created) {
        throw new AppException(
          ERROR_CODES.INTERNAL_ERROR,
          'Unable to save consent record.',
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'consent',
        entityId: created.id,
        action: 'create',
        after: {
          patientId,
          type: created.type,
          title: created.title,
          signedByName: created.signedByName,
        },
        meta,
      });

      const actor = actorUserId
        ? (
            await tx
              .select({ name: users.name })
              .from(users)
              .where(eq(users.id, actorUserId))
              .limit(1)
          )[0]
        : null;

      return {
        id: created.id,
        clinicId: created.clinicId,
        patientId: created.patientId,
        type: created.type,
        title: created.title,
        content: created.content,
        signedByName: created.signedByName,
        signatureFileId: created.signatureFileId,
        signedAt: created.signedAt.toISOString(),
        createdBy: created.createdBy,
        createdByName: actor?.name ?? null,
      };
    });
  }

  async exportPatientData(
    clinicId: string,
    actorUserId: string,
    patientId: string,
    meta: RequestMetadata,
  ) {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const patient = await this.findPatientWithAlerts(tx, clinicId, patientId);

      const [medRow] = await tx
        .select()
        .from(medicalHistory)
        .where(and(eq(medicalHistory.clinicId, clinicId), eq(medicalHistory.patientId, patientId)))
        .limit(1);

      const consentRows = await tx
        .select()
        .from(consents)
        .where(and(eq(consents.clinicId, clinicId), eq(consents.patientId, patientId)))
        .orderBy(desc(consents.signedAt));

      const fileRows = await tx
        .select({
          id: files.id,
          kind: files.kind,
          filename: files.filename,
          mime: files.mime,
          size: files.size,
          createdAt: files.createdAt,
        })
        .from(files)
        .where(
          and(
            eq(files.clinicId, clinicId),
            eq(files.patientId, patientId),
            isNull(files.deletedAt),
          ),
        )
        .orderBy(desc(files.createdAt));

      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'patient',
        entityId: patientId,
        action: 'export',
        meta,
      });

      return {
        exportedAt: new Date().toISOString(),
        patient,
        medicalHistory: medRow ? mapMedicalHistory(medRow, null) : null,
        consents: consentRows.map((c) => ({
          id: c.id,
          type: c.type,
          title: c.title,
          content: c.content,
          signedByName: c.signedByName,
          signedAt: c.signedAt.toISOString(),
        })),
        files: fileRows.map((f) => ({
          id: f.id,
          kind: f.kind,
          filename: f.filename,
          mime: f.mime,
          size: f.size,
          createdAt: f.createdAt.toISOString(),
        })),
      };
    });
  }

  private async setArchiveState(
    clinicId: string,
    actorUserId: string,
    patientId: string,
    archive: boolean,
    meta: RequestMetadata,
  ): Promise<PatientDetail> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const [existing] = await tx
        .select()
        .from(patients)
        .where(and(eq(patients.id, patientId), eq(patients.clinicId, clinicId)))
        .limit(1);

      if (!existing) {
        throw new AppException(ERROR_CODES.NOT_FOUND, 'Patient not found.', HttpStatus.NOT_FOUND);
      }

      const now = new Date();
      await tx
        .update(patients)
        .set({
          deletedAt: archive ? now : null,
          updatedAt: now,
        })
        .where(and(eq(patients.id, patientId), eq(patients.clinicId, clinicId)));

      const detail = await this.findPatientWithAlerts(tx, clinicId, patientId);

      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'patient',
        entityId: patientId,
        action: archive ? 'delete' : 'update',
        before: { deletedAt: existing.deletedAt?.toISOString() ?? null },
        after: { deletedAt: detail.deletedAt },
        meta,
      });

      return detail;
    });
  }

  private async ensurePatientExists(
    tx: AppDatabase,
    clinicId: string,
    patientId: string,
  ): Promise<void> {
    const [row] = await tx
      .select({ id: patients.id })
      .from(patients)
      .where(and(eq(patients.id, patientId), eq(patients.clinicId, clinicId)))
      .limit(1);
    if (!row) {
      throw new AppException(ERROR_CODES.NOT_FOUND, 'Patient not found.', HttpStatus.NOT_FOUND);
    }
  }

  private async findPatientWithAlerts(
    tx: AppDatabase,
    clinicId: string,
    patientId: string,
  ): Promise<PatientDetail> {
    const [row] = await tx
      .select({
        patient: patients,
        allergies: medicalHistory.allergies,
        physicianConsultRequired: medicalHistory.physicianConsultRequired,
      })
      .from(patients)
      .leftJoin(
        medicalHistory,
        and(
          eq(medicalHistory.patientId, patients.id),
          eq(medicalHistory.clinicId, patients.clinicId),
        ),
      )
      .where(and(eq(patients.id, patientId), eq(patients.clinicId, clinicId)))
      .limit(1);

    if (!row) {
      throw new AppException(ERROR_CODES.NOT_FOUND, 'Patient not found.', HttpStatus.NOT_FOUND);
    }

    return mapPatientDetail(row.patient, {
      allergies: row.allergies ?? [],
      physicianConsultRequired: row.physicianConsultRequired ?? false,
    });
  }

  private async generateNextChartNumber(tx: AppDatabase, clinicId: string): Promise<string> {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${clinicId}))`);
    const res = await tx.execute(
      sql`SELECT COALESCE(MAX((substring(chart_number from 'PT-([0-9]+)$'))::int), 1000) AS max_num
          FROM patients
          WHERE clinic_id = ${clinicId}`,
    );
    const maxNum = Number(
      (res.rows[0] as { max_num?: number | string } | undefined)?.max_num ?? 1000,
    );
    return `PT-${maxNum + 1}`;
  }
}
