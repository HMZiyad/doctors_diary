'use client';

import * as React from 'react';
import type { FileKind, PatientFileRecord } from '@dental-crm/shared';
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  FormField,
  Input,
  ResponsiveSheet,
  SkeletonCard,
  useToast,
} from '@dental-crm/ui';
import { Download, Eye, FileImage, FileText, Trash2, Upload } from 'lucide-react';
import { filesApi } from '@/lib/api';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function FilesTab({ patientId, canEdit }: { patientId: string; canEdit: boolean }) {
  const { toast } = useToast();
  const [items, setItems] = React.useState<PatientFileRecord[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [kindFilter, setKindFilter] = React.useState<string>('all');

  const [uploadOpen, setUploadOpen] = React.useState(false);
  const [uploadKind, setUploadKind] = React.useState<Exclude<FileKind, 'consent'>>('xray');
  const [uploadNotes, setUploadNotes] = React.useState('');
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [uploading, setUploading] = React.useState(false);
  const [uploadError, setUploadError] = React.useState<string | null>(null);

  const [previewItem, setPreviewItem] = React.useState<PatientFileRecord | null>(null);
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = React.useState<PatientFileRecord | null>(null);

  const loadFiles = React.useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await filesApi.listPatientFiles(patientId);
      setItems(list);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load files.');
    } finally {
      setLoading(false);
    }
  }, [patientId]);

  React.useEffect(() => {
    void loadFiles();
  }, [loadFiles]);

  React.useEffect(() => {
    if (!previewItem) {
      setPreviewUrl(null);
      return;
    }
    let active = true;
    let objectUrl: string | null = null;
    filesApi
      .fetchFileBlobUrl(previewItem.id)
      .then((url) => {
        objectUrl = url;
        if (active) setPreviewUrl(url);
      })
      .catch(() => {
        if (active) setPreviewUrl(null);
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [previewItem]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      setUploadError('Please choose a file to upload.');
      return;
    }
    setUploadError(null);
    setUploading(true);
    try {
      const created = await filesApi.uploadFile({
        patientId,
        kind: uploadKind,
        file: selectedFile,
        notes: uploadNotes,
      });
      setItems((prev) => [created, ...prev]);
      setUploadOpen(false);
      setSelectedFile(null);
      setUploadNotes('');
      toast({ title: `Uploaded ${created.filename}`, tone: 'success' });
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleDownload = async (item: PatientFileRecord) => {
    try {
      const url = await filesApi.fetchFileBlobUrl(item.id);
      const a = document.createElement('a');
      a.href = url;
      a.download = item.filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : 'Unable to download file',
        tone: 'danger',
      });
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete) return;
    try {
      await filesApi.deleteFile(confirmDelete.id);
      setItems((prev) => prev.filter((f) => f.id !== confirmDelete.id));
      toast({ title: `Removed ${confirmDelete.filename}` });
      setConfirmDelete(null);
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : 'Unable to remove file',
        tone: 'danger',
      });
    }
  };

  const visibleItems =
    kindFilter === 'all' ? items : items.filter((item) => item.kind === kindFilter);

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-4">
          <div>
            <CardTitle>X-Rays, Photos &amp; Documents</CardTitle>
            <CardDescription>
              Stored securely in object storage with clinic-scoped access control.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter files by type"
              value={kindFilter}
              onChange={(e) => setKindFilter(e.target.value)}
              className="min-h-[44px] px-3 py-2 text-sm rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text-primary)] border border-[var(--color-border)]"
            >
              <option value="all">All files</option>
              <option value="xray">X-Rays</option>
              <option value="photo">Clinical photos</option>
              <option value="doc">Documents</option>
              <option value="consent">Consent signatures</option>
            </select>
            {canEdit ? (
              <Button
                onClick={() => {
                  setUploadError(null);
                  setUploadOpen(true);
                }}
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                Upload file
              </Button>
            ) : null}
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <SkeletonCard />
          ) : errorMsg ? (
            <AlertBanner tone="danger">{errorMsg}</AlertBanner>
          ) : visibleItems.length === 0 ? (
            <EmptyState
              icon={<FileImage className="h-6 w-6" aria-hidden="true" />}
              title="No files uploaded yet"
              description="Upload X-rays, intraoral photos, referral letters, or insurance documents."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {visibleItems.map((item) => (
                <div
                  key={item.id}
                  className="rounded-[var(--radius-control)] border border-[var(--color-border)] p-4 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      {item.mime.startsWith('image/') ? (
                        <FileImage
                          className="h-4 w-4 shrink-0 text-[var(--color-primary)]"
                          aria-hidden="true"
                        />
                      ) : (
                        <FileText
                          className="h-4 w-4 shrink-0 text-[var(--color-primary)]"
                          aria-hidden="true"
                        />
                      )}
                      <span className="font-medium text-sm truncate">{item.filename}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--color-text-secondary)]">
                      <Badge tone="neutral" className="uppercase">
                        {item.kind}
                      </Badge>
                      <span>{formatBytes(item.size)}</span>
                      <span>{new Date(item.createdAt).toLocaleDateString()}</span>
                    </div>
                    {item.notes ? (
                      <p className="text-xs text-[var(--color-text-secondary)]">{item.notes}</p>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Preview ${item.filename}`}
                      onClick={() => setPreviewItem(item)}
                    >
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Download ${item.filename}`}
                      onClick={() => void handleDownload(item)}
                    >
                      <Download className="h-4 w-4" aria-hidden="true" />
                    </Button>
                    {canEdit && item.kind !== 'consent' ? (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Remove ${item.filename}`}
                        onClick={() => setConfirmDelete(item)}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Upload Sheet */}
      <ResponsiveSheet
        open={uploadOpen}
        onOpenChange={setUploadOpen}
        title="Upload patient file"
        description="Accepted formats: JPG, PNG, WebP, or PDF up to 25 MB."
      >
        <form onSubmit={handleUpload} className="space-y-4">
          {uploadError ? <AlertBanner tone="danger">{uploadError}</AlertBanner> : null}

          <FormField id="file-kind" label="Category" required>
            <select
              value={uploadKind}
              onChange={(e) => setUploadKind(e.target.value as Exclude<FileKind, 'consent'>)}
              className="w-full min-h-[44px] px-3.5 py-2 text-base rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text-primary)] border border-[var(--color-border)]"
            >
              <option value="xray">X-Ray / Radiograph</option>
              <option value="photo">Clinical / Intraoral Photo</option>
              <option value="doc">Document / Referral / ID</option>
            </select>
          </FormField>

          <FormField id="file-input" label="Select file" required>
            <Input
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
            />
          </FormField>

          <FormField id="file-notes" label="Notes (optional)">
            <Input
              value={uploadNotes}
              onChange={(e) => setUploadNotes(e.target.value)}
              placeholder="e.g. Bitewing right molar"
            />
          </FormField>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setUploadOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={uploading}>
              Upload
            </Button>
          </div>
        </form>
      </ResponsiveSheet>

      {/* Preview Sheet */}
      <ResponsiveSheet
        open={Boolean(previewItem)}
        onOpenChange={(open) => {
          if (!open) setPreviewItem(null);
        }}
        desktopMode="dialog"
        title={previewItem?.filename ?? 'File preview'}
        description={
          previewItem
            ? `${previewItem.kind.toUpperCase()} · ${formatBytes(previewItem.size)}`
            : undefined
        }
      >
        {previewItem ? (
          previewUrl ? (
            previewItem.mime === 'application/pdf' ? (
              <iframe
                src={previewUrl}
                title={previewItem.filename}
                className="w-full h-[65vh] rounded-[var(--radius-control)] border border-[var(--color-border)]"
              />
            ) : (
              <img
                src={previewUrl}
                alt={previewItem.filename}
                className="max-h-[65vh] mx-auto rounded-[var(--radius-control)]"
              />
            )
          ) : (
            <p className="text-sm text-[var(--color-text-secondary)]">Loading preview…</p>
          )
        ) : null}
      </ResponsiveSheet>

      {/* Confirm soft delete */}
      <ResponsiveSheet
        open={Boolean(confirmDelete)}
        onOpenChange={(open) => {
          if (!open) setConfirmDelete(null);
        }}
        desktopMode="dialog"
        title={confirmDelete ? `Remove ${confirmDelete.filename}?` : 'Remove file?'}
        description="The file will be removed from the patient's active record and logged in the audit trail."
      >
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setConfirmDelete(null)}>
            Cancel
          </Button>
          <Button variant="danger" onClick={() => void handleDelete()}>
            Remove file
          </Button>
        </div>
      </ResponsiveSheet>
    </div>
  );
}
