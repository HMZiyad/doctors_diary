import { randomUUID } from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import {
  ALLOWED_UPLOAD_MIME_TYPES,
  ERROR_CODES,
  MAX_FILE_UPLOAD_BYTES,
  type FileKind,
  type ImagingScanType,
  type PatientFileRecord,
  type UpdateFileMetadataInput,
} from '@dental-crm/shared';
import { and, desc, eq, isNull } from 'drizzle-orm';
import type { RequestMetadata } from '../../common/auth/types';
import { AppException } from '../../common/filters/http-exception.filter';
import { DbService, type AppDatabase } from '../../db/db.service';
import { files, patients, users } from '../../db/schema';
import { AuditService } from '../audit/audit.service';
import { StorageService, type StoredObjectResult } from '../storage/storage.service';

export interface SaveFileInput {
  clinicId: string;
  patientId: string;
  actorUserId: string;
  kind: FileKind;
  filename: string;
  mime: string;
  buffer: Buffer;
  toothCode?: string | null;
  scanType?: ImagingScanType | null;
  capturedDate?: string | null;
  notes?: string | null;
  meta: RequestMetadata;
}

function sanitizeFilename(raw: string): string {
  const cleaned = raw
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
  return (cleaned || 'file').slice(0, 120);
}

@Injectable()
export class FilesService {
  constructor(
    private readonly dbService: DbService,
    private readonly storageService: StorageService,
    private readonly auditService: AuditService,
  ) {}

  async listPatientFiles(clinicId: string, patientId: string): Promise<PatientFileRecord[]> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const [patient] = await tx
        .select({ id: patients.id })
        .from(patients)
        .where(and(eq(patients.id, patientId), eq(patients.clinicId, clinicId)))
        .limit(1);

      if (!patient) {
        throw new AppException(ERROR_CODES.NOT_FOUND, 'Patient not found.', HttpStatus.NOT_FOUND);
      }

      const rows = await tx
        .select({
          file: files,
          uploaderName: users.name,
        })
        .from(files)
        .leftJoin(users, eq(users.id, files.uploadedBy))
        .where(
          and(
            eq(files.clinicId, clinicId),
            eq(files.patientId, patientId),
            isNull(files.deletedAt),
          ),
        )
        .orderBy(desc(files.createdAt));

      return rows.map((r) => ({
        id: r.file.id,
        clinicId: r.file.clinicId,
        patientId: r.file.patientId,
        kind: r.file.kind,
        filename: r.file.filename,
        mime: r.file.mime,
        size: r.file.size,
        toothCode: r.file.toothCode,
        scanType: r.file.scanType,
        capturedDate: r.file.capturedDate,
        notes: r.file.notes,
        uploadedBy: r.file.uploadedBy,
        uploadedByName: r.uploaderName ?? null,
        createdAt: r.file.createdAt.toISOString(),
      }));
    });
  }

  async uploadPatientFile(input: SaveFileInput): Promise<PatientFileRecord> {
    if (
      input.kind !== 'consent' &&
      !(ALLOWED_UPLOAD_MIME_TYPES as readonly string[]).includes(input.mime)
    ) {
      throw new AppException(
        ERROR_CODES.VALIDATION_ERROR,
        'Unsupported file type. Please upload JPG, PNG, WebP, or PDF.',
        HttpStatus.BAD_REQUEST,
      );
    }

    if (input.buffer.length === 0 || input.buffer.length > MAX_FILE_UPLOAD_BYTES) {
      throw new AppException(
        ERROR_CODES.VALIDATION_ERROR,
        'File must be between 1 byte and 25 MB.',
        HttpStatus.BAD_REQUEST,
      );
    }

    // Verify patient exists before uploading to S3.
    await this.dbService.withClinic(input.clinicId, async (tx) => {
      const [patient] = await tx
        .select({ id: patients.id })
        .from(patients)
        .where(
          and(
            eq(patients.id, input.patientId),
            eq(patients.clinicId, input.clinicId),
            isNull(patients.deletedAt),
          ),
        )
        .limit(1);

      if (!patient) {
        throw new AppException(ERROR_CODES.NOT_FOUND, 'Patient not found.', HttpStatus.NOT_FOUND);
      }
    });

    const safeName = sanitizeFilename(input.filename);
    const storageKey = `clinics/${input.clinicId}/patients/${input.patientId}/${randomUUID()}-${safeName}`;

    await this.storageService.putObject(storageKey, input.buffer, input.mime);

    try {
      return await this.dbService.withClinic(input.clinicId, async (tx) =>
        this.insertFileRecordInTx(tx, {
          clinicId: input.clinicId,
          patientId: input.patientId,
          actorUserId: input.actorUserId,
          kind: input.kind,
          storageKey,
          filename: safeName,
          mime: input.mime,
          size: input.buffer.length,
          toothCode: input.toothCode ?? null,
          scanType: input.scanType ?? null,
          capturedDate: input.capturedDate ?? null,
          notes: input.notes ?? null,
          meta: input.meta,
        }),
      );
    } catch (err) {
      await this.storageService.deleteObject(storageKey).catch(() => undefined);
      throw err;
    }
  }

  async uploadSignatureBufferInTx(
    tx: AppDatabase,
    input: {
      clinicId: string;
      patientId: string;
      actorUserId: string | null;
      filename: string;
      mime: string;
      buffer: Buffer;
      meta: RequestMetadata;
    },
  ): Promise<PatientFileRecord> {
    const safeName = sanitizeFilename(input.filename);
    const storageKey = `clinics/${input.clinicId}/patients/${input.patientId}/consents/${randomUUID()}-${safeName}`;
    await this.storageService.putObject(storageKey, input.buffer, input.mime);
    return this.insertFileRecordInTx(tx, {
      clinicId: input.clinicId,
      patientId: input.patientId,
      actorUserId: input.actorUserId,
      kind: 'consent',
      storageKey,
      filename: safeName,
      mime: input.mime,
      size: input.buffer.length,
      notes: 'Digital consent signature',
      meta: input.meta,
    });
  }

  async uploadClinicDocument(input: {
    clinicId: string;
    actorUserId: string;
    filename: string;
    mime: string;
    buffer: Buffer;
    notes?: string | null;
    meta: RequestMetadata;
  }): Promise<PatientFileRecord> {
    if (!(ALLOWED_UPLOAD_MIME_TYPES as readonly string[]).includes(input.mime)) {
      throw new AppException(
        ERROR_CODES.VALIDATION_ERROR,
        'Unsupported file type. Please upload JPG, PNG, WebP, or PDF.',
        HttpStatus.BAD_REQUEST,
      );
    }

    if (input.buffer.length === 0 || input.buffer.length > MAX_FILE_UPLOAD_BYTES) {
      throw new AppException(
        ERROR_CODES.VALIDATION_ERROR,
        'File must be between 1 byte and 25 MB.',
        HttpStatus.BAD_REQUEST,
      );
    }

    const safeName = sanitizeFilename(input.filename);
    const storageKey = `clinics/${input.clinicId}/documents/${randomUUID()}-${safeName}`;
    await this.storageService.putObject(storageKey, input.buffer, input.mime);

    try {
      return await this.dbService.withClinic(input.clinicId, async (tx) =>
        this.insertFileRecordInTx(tx, {
          clinicId: input.clinicId,
          patientId: null,
          actorUserId: input.actorUserId,
          kind: 'doc',
          storageKey,
          filename: safeName,
          mime: input.mime,
          size: input.buffer.length,
          notes: input.notes ?? 'Clinic document / receipt',
          meta: input.meta,
        }),
      );
    } catch (err) {
      await this.storageService.deleteObject(storageKey).catch(() => undefined);
      throw err;
    }
  }

  async getFileContent(
    clinicId: string,
    actorUserId: string | null,
    fileId: string,
    meta: RequestMetadata,
  ): Promise<{ filename: string; mime: string; size: number; object: StoredObjectResult }> {
    const fileRow = await this.dbService.withClinic(clinicId, async (tx) => {
      const [row] = await tx
        .select()
        .from(files)
        .where(and(eq(files.id, fileId), eq(files.clinicId, clinicId), isNull(files.deletedAt)))
        .limit(1);

      if (!row) {
        throw new AppException(ERROR_CODES.NOT_FOUND, 'File not found.', HttpStatus.NOT_FOUND);
      }

      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'file',
        entityId: fileId,
        action: 'read_sensitive',
        after: { filename: row.filename, kind: row.kind },
        meta,
      });

      return row;
    });

    const object = await this.storageService.getObject(fileRow.storageKey);
    return {
      filename: fileRow.filename,
      mime: fileRow.mime,
      size: fileRow.size,
      object,
    };
  }

  async deleteFile(
    clinicId: string,
    actorUserId: string,
    fileId: string,
    meta: RequestMetadata,
  ): Promise<void> {
    await this.dbService.withClinic(clinicId, async (tx) => {
      const [row] = await tx
        .select()
        .from(files)
        .where(and(eq(files.id, fileId), eq(files.clinicId, clinicId), isNull(files.deletedAt)))
        .limit(1);

      if (!row) {
        throw new AppException(ERROR_CODES.NOT_FOUND, 'File not found.', HttpStatus.NOT_FOUND);
      }

      await tx
        .update(files)
        .set({ deletedAt: new Date() })
        .where(and(eq(files.id, fileId), eq(files.clinicId, clinicId)));

      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'file',
        entityId: fileId,
        action: 'delete',
        before: { filename: row.filename, kind: row.kind, patientId: row.patientId },
        meta,
      });
    });
  }

  private async insertFileRecordInTx(
    tx: AppDatabase,
    params: {
      clinicId: string;
      patientId: string | null;
      actorUserId: string | null;
      kind: FileKind;
      storageKey: string;
      filename: string;
      mime: string;
      size: number;
      toothCode?: string | null;
      scanType?: ImagingScanType | null;
      capturedDate?: string | null;
      notes: string | null;
      meta: RequestMetadata;
    },
  ): Promise<PatientFileRecord> {
    const [created] = await tx
      .insert(files)
      .values({
        clinicId: params.clinicId,
        patientId: params.patientId,
        kind: params.kind,
        storageKey: params.storageKey,
        filename: params.filename,
        mime: params.mime,
        size: params.size,
        toothCode: params.toothCode ?? null,
        scanType: params.scanType ?? null,
        capturedDate: params.capturedDate ?? null,
        notes: params.notes,
        uploadedBy: params.actorUserId,
      })
      .returning();

    if (!created) {
      throw new AppException(
        ERROR_CODES.INTERNAL_ERROR,
        'Unable to record uploaded file.',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    await this.auditService.writeInTx(tx, {
      clinicId: params.clinicId,
      userId: params.actorUserId,
      entity: 'file',
      entityId: created.id,
      action: 'create',
      after: {
        patientId: created.patientId,
        kind: created.kind,
        filename: created.filename,
        size: created.size,
      },
      meta: params.meta,
    });

    return {
      id: created.id,
      clinicId: created.clinicId,
      patientId: created.patientId,
      kind: created.kind,
      filename: created.filename,
      mime: created.mime,
      size: created.size,
      toothCode: created.toothCode,
      scanType: created.scanType,
      capturedDate: created.capturedDate,
      notes: created.notes,
      uploadedBy: created.uploadedBy,
      uploadedByName: null,
      createdAt: created.createdAt.toISOString(),
    };
  }

  async updateFileMetadata(
    clinicId: string,
    actorUserId: string,
    fileId: string,
    input: UpdateFileMetadataInput,
    meta: RequestMetadata,
  ): Promise<PatientFileRecord> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const [existing] = await tx
        .select()
        .from(files)
        .where(and(eq(files.clinicId, clinicId), eq(files.id, fileId), isNull(files.deletedAt)))
        .limit(1);

      if (!existing) {
        throw new AppException(ERROR_CODES.NOT_FOUND, 'File not found.', HttpStatus.NOT_FOUND);
      }

      const [updated] = await tx
        .update(files)
        .set({
          toothCode: input.toothCode !== undefined ? input.toothCode : existing.toothCode,
          scanType: input.scanType !== undefined ? input.scanType : existing.scanType,
          capturedDate:
            input.capturedDate !== undefined ? input.capturedDate : existing.capturedDate,
          notes: input.notes !== undefined ? input.notes : existing.notes,
        })
        .where(and(eq(files.clinicId, clinicId), eq(files.id, fileId)))
        .returning();

      const row = updated ?? existing;

      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'file',
        entityId: fileId,
        action: 'update',
        after: {
          toothCode: row.toothCode,
          scanType: row.scanType,
          capturedDate: row.capturedDate,
        },
        meta,
      });

      return {
        id: row.id,
        clinicId: row.clinicId,
        patientId: row.patientId,
        kind: row.kind,
        filename: row.filename,
        mime: row.mime,
        size: row.size,
        toothCode: row.toothCode,
        scanType: row.scanType,
        capturedDate: row.capturedDate,
        notes: row.notes,
        uploadedBy: row.uploadedBy,
        uploadedByName: null,
        createdAt: row.createdAt.toISOString(),
      };
    });
  }
}
