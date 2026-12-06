'use client';

import * as React from 'react';
import {
  IMAGING_SCAN_TYPES,
  IMAGING_SCAN_TYPE_LABELS,
  type FileKind,
  type ImagingScanType,
  type PatientFileRecord,
} from '@dental-crm/shared';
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
import {
  Columns2,
  Download,
  Eye,
  FileImage,
  FileText,
  RotateCcw,
  RotateCw,
  Tag,
  Trash2,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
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
  const [uploadToothCode, setUploadToothCode] = React.useState('');
  const [uploadScanType, setUploadScanType] = React.useState<ImagingScanType>('iopa');
  const [uploadCapturedDate, setUploadCapturedDate] = React.useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [uploadNotes, setUploadNotes] = React.useState('');
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [uploading, setUploading] = React.useState(false);
  const [uploadError, setUploadError] = React.useState<string | null>(null);

  // Interactive X-Ray / Photo viewer controls
  const [previewItem, setPreviewItem] = React.useState<PatientFileRecord | null>(null);
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);
  const [zoomPct, setZoomPct] = React.useState(100);
  const [rotationDeg, setRotationDeg] = React.useState(0);
  const [brightnessPct, setBrightnessPct] = React.useState(100);
  const [contrastPct, setContrastPct] = React.useState(100);

  // Tag metadata sheet
  const [editingMeta, setEditingMeta] = React.useState<PatientFileRecord | null>(null);
  const [metaTooth, setMetaTooth] = React.useState('');
  const [metaScanType, setMetaScanType] = React.useState<string>('');
  const [metaCapturedDate, setMetaCapturedDate] = React.useState('');
  const [metaNotes, setMetaNotes] = React.useState('');

  // Before / After Comparison modal
  const [compareOpen, setCompareOpen] = React.useState(false);
  const [compareLeftId, setCompareLeftId] = React.useState('');
  const [compareRightId, setCompareRightId] = React.useState('');
  const [compareLeftUrl, setCompareLeftUrl] = React.useState<string | null>(null);
  const [compareRightUrl, setCompareRightUrl] = React.useState<string | null>(null);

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

  const resetViewerControls = () => {
    setZoomPct(100);
    setRotationDeg(0);
    setBrightnessPct(100);
    setContrastPct(100);
  };

  React.useEffect(() => {
    if (!previewItem) {
      setPreviewUrl(null);
      return;
    }
    resetViewerControls();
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

  const imageFiles = React.useMemo(
    () => items.filter((f) => f.mime.startsWith('image/') && f.kind !== 'consent'),
    [items],
  );

  React.useEffect(() => {
    if (!compareOpen) {
      setCompareLeftUrl(null);
      setCompareRightUrl(null);
      return;
    }
    if (!compareLeftId && imageFiles[1]) setCompareLeftId(imageFiles[1].id);
    else if (!compareLeftId && imageFiles[0]) setCompareLeftId(imageFiles[0].id);
    if (!compareRightId && imageFiles[0]) setCompareRightId(imageFiles[0].id);
  }, [compareOpen, imageFiles, compareLeftId, compareRightId]);

  React.useEffect(() => {
    if (!compareOpen || !compareLeftId) return;
    let active = true;
    let url: string | null = null;
    filesApi
      .fetchFileBlobUrl(compareLeftId)
      .then((u) => {
        url = u;
        if (active) setCompareLeftUrl(u);
      })
      .catch(() => undefined);
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [compareOpen, compareLeftId]);

  React.useEffect(() => {
    if (!compareOpen || !compareRightId) return;
    let active = true;
    let url: string | null = null;
    filesApi
      .fetchFileBlobUrl(compareRightId)
      .then((u) => {
        url = u;
        if (active) setCompareRightUrl(u);
      })
      .catch(() => undefined);
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [compareOpen, compareRightId]);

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
        toothCode: uploadToothCode.trim() || undefined,
        scanType: uploadKind === 'doc' ? 'document' : uploadScanType,
        capturedDate: uploadCapturedDate || undefined,
        notes: uploadNotes,
      });
      setItems((prev) => [created, ...prev]);
      setUploadOpen(false);
      setSelectedFile(null);
      setUploadToothCode('');
      setUploadNotes('');
      toast({ title: `Uploaded ${created.filename}`, tone: 'success' });
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const openEditMeta = (item: PatientFileRecord) => {
    setEditingMeta(item);
    setMetaTooth(item.toothCode ?? '');
    setMetaScanType(item.scanType ?? '');
    setMetaCapturedDate(item.capturedDate ?? '');
    setMetaNotes(item.notes ?? '');
  };

  const handleSaveMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMeta) return;
    try {
      const updated = await filesApi.updateMetadata(editingMeta.id, {
        toothCode: metaTooth.trim() || null,
        scanType: (metaScanType || null) as ImagingScanType | null,
        capturedDate: metaCapturedDate || null,
        notes: metaNotes.trim() || null,
      });
      setItems((prev) => prev.map((it) => (it.id === updated.id ? updated : it)));
      setEditingMeta(null);
      toast({ title: 'Image tags updated', tone: 'success' });
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : 'Unable to update tags',
        tone: 'danger',
      });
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
              Tag radiographs by tooth &amp; scan type, adjust X-ray contrast, and compare images
              before/after.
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
            {imageFiles.length >= 2 ? (
              <Button variant="secondary" onClick={() => setCompareOpen(true)}>
                <Columns2 className="h-4 w-4" aria-hidden="true" />
                <span>Compare</span>
              </Button>
            ) : null}
            {canEdit ? (
              <Button
                onClick={() => {
                  setUploadError(null);
                  setUploadOpen(true);
                }}
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                <span>Upload file</span>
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
              description="Upload X-rays (IOPA, OPG, Bitewing), intraoral photos, or referral documents."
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
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--color-text-secondary)]">
                      <Badge tone="neutral" className="uppercase">
                        {item.kind}
                      </Badge>
                      {item.scanType ? (
                        <Badge tone="info">{IMAGING_SCAN_TYPE_LABELS[item.scanType]}</Badge>
                      ) : null}
                      {item.toothCode ? <Badge tone="warning">Tooth {item.toothCode}</Badge> : null}
                      <span>{formatBytes(item.size)}</span>
                      <span>
                        {item.capturedDate ?? new Date(item.createdAt).toLocaleDateString()}
                      </span>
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
                    {canEdit && item.kind !== 'consent' ? (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Edit tags for ${item.filename}`}
                        onClick={() => openEditMeta(item)}
                      >
                        <Tag className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    ) : null}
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
        title="Upload patient image or document"
        description="Accepted formats: JPG, PNG, WebP, or PDF up to 25 MB."
      >
        <form onSubmit={handleUpload} className="space-y-4">
          {uploadError ? <AlertBanner tone="danger">{uploadError}</AlertBanner> : null}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField id="file-kind" label="Category" required>
              <select
                value={uploadKind}
                onChange={(e) => setUploadKind(e.target.value as Exclude<FileKind, 'consent'>)}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text-primary)] border border-[var(--color-border)]"
              >
                <option value="xray">X-Ray / Radiograph</option>
                <option value="photo">Clinical / Intraoral Photo</option>
                <option value="doc">Document / Referral / ID</option>
              </select>
            </FormField>

            <FormField id="file-scan-type" label="Scan / View Type">
              <select
                value={uploadScanType}
                onChange={(e) => setUploadScanType(e.target.value as ImagingScanType)}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text-primary)] border border-[var(--color-border)]"
              >
                {IMAGING_SCAN_TYPES.map((st) => (
                  <option key={st} value={st}>
                    {IMAGING_SCAN_TYPE_LABELS[st]}
                  </option>
                ))}
              </select>
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField id="file-tooth" label="Tooth Code (Optional)">
              <Input
                maxLength={4}
                value={uploadToothCode}
                onChange={(e) => setUploadToothCode(e.target.value)}
                placeholder="e.g. 46"
              />
            </FormField>
            <FormField id="file-date" label="Capture Date">
              <Input
                type="date"
                value={uploadCapturedDate}
                onChange={(e) => setUploadCapturedDate(e.target.value)}
              />
            </FormField>
          </div>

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
              placeholder="e.g. Pre-op periapical radiograph"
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

      {/* Edit Metadata Tags Sheet */}
      <ResponsiveSheet
        open={Boolean(editingMeta)}
        onOpenChange={(open) => {
          if (!open) setEditingMeta(null);
        }}
        title={editingMeta ? `Edit Tags — ${editingMeta.filename}` : 'Edit Image Tags'}
      >
        <form onSubmit={(e) => void handleSaveMeta(e)} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <FormField id="meta-tooth" label="Tooth Code">
              <Input
                maxLength={4}
                value={metaTooth}
                onChange={(e) => setMetaTooth(e.target.value)}
                placeholder="e.g. 46"
              />
            </FormField>
            <FormField id="meta-date" label="Capture Date">
              <Input
                type="date"
                value={metaCapturedDate}
                onChange={(e) => setMetaCapturedDate(e.target.value)}
              />
            </FormField>
          </div>
          <FormField id="meta-scan" label="Scan Type">
            <select
              value={metaScanType}
              onChange={(e) => setMetaScanType(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text-primary)] border border-[var(--color-border)]"
            >
              <option value="">None</option>
              {IMAGING_SCAN_TYPES.map((st) => (
                <option key={st} value={st}>
                  {IMAGING_SCAN_TYPE_LABELS[st]}
                </option>
              ))}
            </select>
          </FormField>
          <FormField id="meta-notes" label="Notes">
            <Input value={metaNotes} onChange={(e) => setMetaNotes(e.target.value)} />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setEditingMeta(null)}>
              Cancel
            </Button>
            <Button type="submit">Save Tags</Button>
          </div>
        </form>
      </ResponsiveSheet>

      {/* Interactive Preview Viewer Sheet */}
      <ResponsiveSheet
        open={Boolean(previewItem)}
        onOpenChange={(open) => {
          if (!open) setPreviewItem(null);
        }}
        desktopMode="dialog"
        title={previewItem?.filename ?? 'File preview'}
        description={
          previewItem
            ? [
                previewItem.kind.toUpperCase(),
                previewItem.scanType ? IMAGING_SCAN_TYPE_LABELS[previewItem.scanType] : null,
                previewItem.toothCode ? `Tooth ${previewItem.toothCode}` : null,
                formatBytes(previewItem.size),
              ]
                .filter(Boolean)
                .join(' · ')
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
              <div className="space-y-3">
                {/* Radiograph Enhancement Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-2.5 text-xs">
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      aria-label="Zoom out"
                      onClick={() => setZoomPct((z) => Math.max(50, z - 25))}
                    >
                      <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                    <span className="w-12 text-center font-mono tabular-nums">{zoomPct}%</span>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      aria-label="Zoom in"
                      onClick={() => setZoomPct((z) => Math.min(250, z + 25))}
                    >
                      <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      aria-label="Rotate 90 degrees"
                      onClick={() => setRotationDeg((r) => (r + 90) % 360)}
                    >
                      <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <label className="flex items-center gap-1.5">
                      <span>Brightness</span>
                      <input
                        type="range"
                        min={50}
                        max={180}
                        value={brightnessPct}
                        onChange={(e) => setBrightnessPct(Number(e.target.value))}
                        className="w-20"
                      />
                    </label>
                    <label className="flex items-center gap-1.5">
                      <span>Contrast</span>
                      <input
                        type="range"
                        min={50}
                        max={200}
                        value={contrastPct}
                        onChange={(e) => setContrastPct(Number(e.target.value))}
                        className="w-20"
                      />
                    </label>
                    <Button type="button" size="sm" variant="ghost" onClick={resetViewerControls}>
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Reset</span>
                    </Button>
                  </div>
                </div>

                <div className="overflow-auto max-h-[60vh] flex items-center justify-center rounded-[var(--radius-control)] bg-slate-950 p-4">
                  <img
                    src={previewUrl}
                    alt={previewItem.filename}
                    className="max-h-[55vh] transition-transform duration-150"
                    style={{
                      transform: `scale(${zoomPct / 100}) rotate(${rotationDeg}deg)`,
                      filter: `brightness(${brightnessPct}%) contrast(${contrastPct}%)`,
                    }}
                  />
                </div>
              </div>
            )
          ) : (
            <p className="text-sm text-[var(--color-text-secondary)]">Loading preview…</p>
          )
        ) : null}
      </ResponsiveSheet>

      {/* Before / After Side-by-Side Comparison Sheet */}
      <ResponsiveSheet
        open={compareOpen}
        onOpenChange={setCompareOpen}
        desktopMode="dialog"
        title="Before & After Image Comparison"
        description="Compare any two radiographs or intraoral photos side by side."
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField id="cmp-left" label="Before (Left)">
              <select
                value={compareLeftId}
                onChange={(e) => setCompareLeftId(e.target.value)}
                className="min-h-[44px] w-full rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
              >
                {imageFiles.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.capturedDate ?? f.createdAt.slice(0, 10)} · {f.filename}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField id="cmp-right" label="After (Right)">
              <select
                value={compareRightId}
                onChange={(e) => setCompareRightId(e.target.value)}
                className="min-h-[44px] w-full rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
              >
                {imageFiles.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.capturedDate ?? f.createdAt.slice(0, 10)} · {f.filename}
                  </option>
                ))}
              </select>
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-[var(--radius-control)] bg-slate-950 p-3 flex items-center justify-center min-h-[240px]">
              {compareLeftUrl ? (
                <img
                  src={compareLeftUrl}
                  alt="Before comparison"
                  className="max-h-[45vh] object-contain"
                />
              ) : (
                <span className="text-xs text-slate-400">Select left image</span>
              )}
            </div>
            <div className="rounded-[var(--radius-control)] bg-slate-950 p-3 flex items-center justify-center min-h-[240px]">
              {compareRightUrl ? (
                <img
                  src={compareRightUrl}
                  alt="After comparison"
                  className="max-h-[45vh] object-contain"
                />
              ) : (
                <span className="text-xs text-slate-400">Select right image</span>
              )}
            </div>
          </div>
        </div>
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
