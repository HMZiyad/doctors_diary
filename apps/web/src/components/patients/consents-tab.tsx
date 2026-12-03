'use client';

import * as React from 'react';
import { CONSENT_TEMPLATES, type ConsentRecord, type ConsentType } from '@dental-crm/shared';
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
import { FileSignature, Plus } from 'lucide-react';
import { filesApi, patientsApi } from '@/lib/api';
import { SignaturePad } from './signature-pad';

export function ConsentsTab({
  patientId,
  patientName,
  canEdit,
}: {
  patientId: string;
  patientName: string;
  canEdit: boolean;
}) {
  const { toast } = useToast();
  const [consents, setConsents] = React.useState<ConsentRecord[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const [createOpen, setCreateOpen] = React.useState(false);
  const [templateType, setTemplateType] = React.useState<ConsentType>('general_intake');
  const [title, setTitle] = React.useState(CONSENT_TEMPLATES[0]?.title ?? '');
  const [content, setContent] = React.useState(CONSENT_TEMPLATES[0]?.body ?? '');
  const [signedByName, setSignedByName] = React.useState(patientName);
  const [signatureDataUrl, setSignatureDataUrl] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);

  const [viewing, setViewing] = React.useState<ConsentRecord | null>(null);
  const [signaturePreviewUrl, setSignaturePreviewUrl] = React.useState<string | null>(null);

  const loadConsents = React.useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await patientsApi.listConsents(patientId);
      setConsents(list);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load consents.');
    } finally {
      setLoading(false);
    }
  }, [patientId]);

  React.useEffect(() => {
    void loadConsents();
  }, [loadConsents]);

  React.useEffect(() => {
    if (!viewing) {
      setSignaturePreviewUrl(null);
      return;
    }
    let active = true;
    let objectUrl: string | null = null;
    filesApi
      .fetchFileBlobUrl(viewing.signatureFileId)
      .then((url) => {
        objectUrl = url;
        if (active) setSignaturePreviewUrl(url);
      })
      .catch(() => {
        if (active) setSignaturePreviewUrl(null);
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [viewing]);

  const applyTemplate = (nextType: ConsentType) => {
    setTemplateType(nextType);
    const tpl = CONSENT_TEMPLATES.find((t) => t.type === nextType);
    if (tpl) {
      setTitle(tpl.title);
      setContent(tpl.body);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!signatureDataUrl) {
      setFormError('Please capture a signature on the pad before saving.');
      return;
    }

    setSaving(true);
    try {
      const created = await patientsApi.createConsent(patientId, {
        type: templateType,
        title: title.trim(),
        content: content.trim(),
        signedByName: signedByName.trim(),
        signatureDataUrl,
      });
      setConsents((prev) => [created, ...prev]);
      setCreateOpen(false);
      setSignatureDataUrl(null);
      toast({ title: 'Consent signed and saved', tone: 'success' });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save signed consent.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-4">
          <div>
            <CardTitle>Digital Consents</CardTitle>
            <CardDescription>
              Signed procedure and intake consents stored securely with signature capture.
            </CardDescription>
          </div>
          {canEdit ? (
            <Button
              onClick={() => {
                setFormError(null);
                setSignedByName(patientName);
                applyTemplate('general_intake');
                setCreateOpen(true);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              New consent
            </Button>
          ) : null}
        </CardHeader>
        <CardContent>
          {loading ? (
            <SkeletonCard />
          ) : errorMsg ? (
            <AlertBanner tone="danger">{errorMsg}</AlertBanner>
          ) : consents.length === 0 ? (
            <EmptyState
              icon={<FileSignature className="h-6 w-6" aria-hidden="true" />}
              title="No signed consents yet"
              description="Capture digital patient consent directly on a chairside tablet or desktop."
            />
          ) : (
            <div className="space-y-3">
              {consents.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-control)] border border-[var(--color-border)] p-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-[var(--color-text-primary)]">
                        {item.title}
                      </span>
                      <Badge tone="success">Signed</Badge>
                    </div>
                    <p className="text-xs text-[var(--color-text-secondary)]">
                      Signed by {item.signedByName} on {new Date(item.signedAt).toLocaleString()}
                    </p>
                  </div>
                  <Button variant="secondary" size="sm" onClick={() => setViewing(item)}>
                    View consent
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Capture digital consent */}
      <ResponsiveSheet
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="Capture digital consent"
        description="Review the consent text with the patient, then capture their signature."
      >
        <form onSubmit={handleCreate} className="space-y-4" noValidate>
          {formError ? <AlertBanner tone="danger">{formError}</AlertBanner> : null}

          <FormField id="consent-tpl" label="Consent template">
            <select
              value={templateType}
              onChange={(e) => applyTemplate(e.target.value as ConsentType)}
              className="w-full min-h-[44px] px-3.5 py-2 text-base rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text-primary)] border border-[var(--color-border)]"
            >
              {CONSENT_TEMPLATES.map((tpl) => (
                <option key={tpl.type} value={tpl.type}>
                  {tpl.label}
                </option>
              ))}
            </select>
          </FormField>

          <FormField id="consent-title" label="Document title" required>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} required />
          </FormField>

          <FormField id="consent-body" label="Consent statement" required>
            <textarea
              rows={5}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text-primary)] border border-[var(--color-border)]"
            />
          </FormField>

          <FormField id="consent-signer" label="Signer full name" required>
            <Input
              value={signedByName}
              onChange={(e) => setSignedByName(e.target.value)}
              required
            />
          </FormField>

          <SignaturePad onChange={setSignatureDataUrl} />

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Save signed consent
            </Button>
          </div>
        </form>
      </ResponsiveSheet>

      {/* View signed consent */}
      <ResponsiveSheet
        open={Boolean(viewing)}
        onOpenChange={(open) => {
          if (!open) setViewing(null);
        }}
        title={viewing?.title ?? 'Signed consent'}
        description={
          viewing
            ? `Signed by ${viewing.signedByName} · ${new Date(viewing.signedAt).toLocaleString()}`
            : undefined
        }
      >
        {viewing ? (
          <div className="space-y-4">
            <p className="text-sm leading-relaxed text-[var(--color-text-primary)] whitespace-pre-wrap">
              {viewing.content}
            </p>
            <div className="border-t border-[var(--color-border)] pt-4 space-y-2">
              <p className="text-xs font-medium text-[var(--color-text-secondary)]">
                Captured signature ({viewing.signedByName})
              </p>
              {signaturePreviewUrl ? (
                <img
                  src={signaturePreviewUrl}
                  alt={`Signature of ${viewing.signedByName}`}
                  className="max-h-40 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-white p-2"
                />
              ) : (
                <p className="text-xs text-[var(--color-text-secondary)]">Loading signature…</p>
              )}
            </div>
          </div>
        ) : null}
      </ResponsiveSheet>
    </div>
  );
}
