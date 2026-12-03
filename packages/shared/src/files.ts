import { z } from 'zod';

export const FILE_KINDS = ['xray', 'photo', 'doc', 'consent'] as const;
export type FileKind = (typeof FILE_KINDS)[number];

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
  notes: z.string().trim().max(500).optional(),
});

export type UploadFileMetadataInput = z.infer<typeof uploadFileMetadataSchema>;

export interface PatientFileRecord {
  id: string;
  clinicId: string;
  patientId: string | null;
  kind: FileKind;
  filename: string;
  mime: string;
  size: number;
  notes: string | null;
  uploadedBy: string | null;
  uploadedByName: string | null;
  createdAt: string;
}
