import { z } from 'zod';

export const FILE_KINDS = ['xray', 'photo', 'doc', 'consent'] as const;
export type FileKind = (typeof FILE_KINDS)[number];

export const IMAGING_SCAN_TYPES = [
  'iopa',
  'opg',
  'bitewing',
  'cbct',
  'intraoral_photo',
  'document',
] as const;
export type ImagingScanType = (typeof IMAGING_SCAN_TYPES)[number];

export const IMAGING_SCAN_TYPE_LABELS: Record<ImagingScanType, string> = {
  iopa: 'IOPA X-Ray',
  opg: 'OPG (Panoramic)',
  bitewing: 'Bitewing X-Ray',
  cbct: 'CBCT 3D Scan',
  intraoral_photo: 'Intraoral Photo',
  document: 'Document / Report',
};

export const ALLOWED_UPLOAD_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const;

export const MAX_FILE_UPLOAD_BYTES = 25 * 1024 * 1024;

export const uploadFileMetadataSchema = z.object({
  patientId: z.string().uuid(),
  kind: z.enum(['xray', 'photo', 'doc']).default('doc'),
  toothCode: z.string().trim().max(4).optional(),
  scanType: z.enum(IMAGING_SCAN_TYPES).optional(),
  capturedDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  notes: z.string().trim().max(500).optional(),
});

export type UploadFileMetadataInput = z.infer<typeof uploadFileMetadataSchema>;

export const updateFileMetadataSchema = z.object({
  toothCode: z.string().trim().max(4).nullable().optional(),
  scanType: z.enum(IMAGING_SCAN_TYPES).nullable().optional(),
  capturedDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});

export type UpdateFileMetadataInput = z.infer<typeof updateFileMetadataSchema>;

export interface PatientFileRecord {
  id: string;
  clinicId: string;
  patientId: string | null;
  kind: FileKind;
  filename: string;
  mime: string;
  size: number;
  toothCode: string | null;
  scanType: ImagingScanType | null;
  capturedDate: string | null;
  notes: string | null;
  uploadedBy: string | null;
  uploadedByName: string | null;
  createdAt: string;
}
