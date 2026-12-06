'use client';

import * as React from 'react';
import {
  DENTAL_MEDICATION_CATALOG,
  PRESCRIPTION_TEMPLATES,
  detectPrescriptionAllergyWarnings,
  type PrescriptionItemInput,
  type PrescriptionRecord,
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
import { AlertTriangle, Pill, Plus, Printer, Trash2 } from 'lucide-react';
import { prescriptionsApi } from '@/lib/api';

interface PrescriptionsTabProps {
  patientId: string;
  patientName: string;
  patientChartNumber: string;
  patientAllergies: string[];
  clinicName: string;
  clinicPhone?: string | null;
  clinicAddress?: string | null;
  clinicLicense?: string | null;
  canWrite: boolean;
}

const EMPTY_ITEM: PrescriptionItemInput = {
  drugName: '',
  dosage: '',
  frequency: '',
  duration: '',
  instructions: '',
};

export function PrescriptionsTab({
  patientId,
  patientName,
  patientChartNumber,
  patientAllergies,
  clinicName,
  clinicPhone,
  clinicAddress,
  clinicLicense,
  canWrite,
}: PrescriptionsTabProps) {
  const { toast } = useToast();
  const [items, setItems] = React.useState<PrescriptionRecord[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [writeOpen, setWriteOpen] = React.useState(false);
  const [printRx, setPrintRx] = React.useState<PrescriptionRecord | null>(null);

  const [diagnosis, setDiagnosis] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const [rxRows, setRxRows] = React.useState<PrescriptionItemInput[]>([{ ...EMPTY_ITEM }]);
  const [saving, setSaving] = React.useState(false);

  const loadPrescriptions = React.useCallback(async () => {
    setLoading(true);
    try {
      const data = await prescriptionsApi.listPatientPrescriptions(patientId);
      setItems(data);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [patientId]);

  React.useEffect(() => {
    void loadPrescriptions();
  }, [loadPrescriptions]);

  const liveWarnings = React.useMemo(
    () =>
      detectPrescriptionAllergyWarnings(
        patientAllergies,
        rxRows.filter((r) => r.drugName.trim().length > 0),
      ),
    [patientAllergies, rxRows],
  );

  const handleApplyTemplate = (tmplId: string) => {
    const t = PRESCRIPTION_TEMPLATES.find((item) => item.id === tmplId);
    if (!t) return;
    setDiagnosis(t.diagnosis);
    setNotes(t.notes);
    setRxRows(t.items.map((it) => ({ ...it })));
  };

  const handleAddFromCatalog = (drugName: string) => {
    const med = DENTAL_MEDICATION_CATALOG.find((m) => m.drugName === drugName);
    if (!med) return;
    setRxRows((prev) => {
      const nextItem: PrescriptionItemInput = {
        drugName: med.drugName,
        dosage: med.defaultDosage,
        frequency: med.defaultFrequency,
        duration: med.defaultDuration,
        instructions: med.defaultInstructions,
      };
      if (prev.length === 1 && !prev[0]?.drugName.trim()) {
        return [nextItem];
      }
      return [...prev, nextItem];
    });
  };

  const updateRow = (index: number, patch: Partial<PrescriptionItemInput>) => {
    setRxRows((prev) => prev.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validRows = rxRows.filter(
      (r) => r.drugName.trim() && r.dosage.trim() && r.frequency.trim(),
    );
    if (validRows.length === 0) {
      toast({ title: 'Add at least one complete medication', tone: 'danger' });
      return;
    }
    setSaving(true);
    try {
      const created = await prescriptionsApi.createPrescription(patientId, {
        diagnosis: diagnosis.trim() || null,
        notes: notes.trim() || null,
        items: validRows.map((r) => ({
          ...r,
          duration: r.duration.trim() || '5 days',
        })),
      });
      setItems((prev) => [created, ...prev]);
      setWriteOpen(false);
      setDiagnosis('');
      setNotes('');
      setRxRows([{ ...EMPTY_ITEM }]);
      toast({ title: `Prescription ${created.rxNumber} saved`, tone: 'success' });
    } catch (err) {
      toast({
        title: 'Unable to save prescription',
        description: err instanceof Error ? err.message : 'Please check entries.',
        tone: 'danger',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await prescriptionsApi.deletePrescription(id);
      setItems((prev) => prev.filter((item) => item.id !== id));
      toast({ title: 'Prescription removed', tone: 'default' });
    } catch (err) {
      toast({
        title: 'Unable to remove prescription',
        description: err instanceof Error ? err.message : 'Error deleting Rx.',
        tone: 'danger',
      });
    }
  };

  if (loading) {
    return <SkeletonCard />;
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Pill className="h-5 w-5 text-[var(--color-primary)]" aria-hidden="true" />
              <span>Prescriptions ({items.length})</span>
            </CardTitle>
            <CardDescription>
              Electronic Rx writing with allergy cross-checking and printable clinic letterhead.
            </CardDescription>
          </div>
          {canWrite ? (
            <Button type="button" onClick={() => setWriteOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Write Prescription</span>
            </Button>
          ) : null}
        </CardHeader>
        <CardContent>
          {items.length === 0 ? (
            <EmptyState
              icon={<Pill className="h-6 w-6" aria-hidden="true" />}
              title="No prescriptions written yet"
              description="Write an antibiotic, analgesic, or oral rinse Rx using quick dental templates."
              action={
                canWrite ? (
                  <Button type="button" onClick={() => setWriteOpen(true)}>
                    Write First Rx
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="space-y-3">
              {items.map((rx) => (
                <div
                  key={rx.id}
                  className="rounded-[var(--radius-control)] border border-[var(--color-border)] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-semibold text-sm text-[var(--color-text-primary)]">
                          {rx.rxNumber}
                        </span>
                        <Badge tone="info">{new Date(rx.prescribedAt).toLocaleDateString()}</Badge>
                        {rx.allergyWarnings.length > 0 ? (
                          <Badge
                            tone="danger"
                            icon={<AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />}
                          >
                            {rx.allergyWarnings.length} allergy warning
                          </Badge>
                        ) : null}
                      </div>
                      {rx.diagnosis ? (
                        <p className="text-sm font-medium text-[var(--color-text-primary)] mt-1">
                          Dx: {rx.diagnosis}
                        </p>
                      ) : null}
                      <p className="text-xs text-[var(--color-text-secondary)]">
                        Prescribed by {rx.dentistName ?? 'Clinic Dentist'}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => setPrintRx(rx)}
                      >
                        <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Print Rx</span>
                      </Button>
                      {canWrite ? (
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          aria-label={`Delete ${rx.rxNumber}`}
                          onClick={() => void handleDelete(rx.id)}
                        >
                          <Trash2
                            className="h-4 w-4 text-[var(--color-danger)]"
                            aria-hidden="true"
                          />
                        </Button>
                      ) : null}
                    </div>
                  </div>

                  {rx.allergyWarnings.length > 0 ? (
                    <AlertBanner tone="danger" title="Recorded Allergy Alert">
                      {rx.allergyWarnings.join(' ')}
                    </AlertBanner>
                  ) : null}

                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-[var(--color-border)] text-left text-xs text-[var(--color-text-secondary)]">
                          <th className="py-1.5 pr-3 font-medium">Medication</th>
                          <th className="py-1.5 pr-3 font-medium">Dosage</th>
                          <th className="py-1.5 pr-3 font-medium">Frequency</th>
                          <th className="py-1.5 pr-3 font-medium">Duration</th>
                          <th className="py-1.5 font-medium">Instructions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rx.items.map((item, idx) => (
                          <tr key={idx} className="border-b border-[var(--color-border)]/50">
                            <td className="py-1.5 pr-3 font-medium">{item.drugName}</td>
                            <td className="py-1.5 pr-3">{item.dosage}</td>
                            <td className="py-1.5 pr-3">{item.frequency}</td>
                            <td className="py-1.5 pr-3">{item.duration}</td>
                            <td className="py-1.5 text-xs text-[var(--color-text-secondary)]">
                              {item.instructions || '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {rx.notes ? (
                    <p className="text-xs text-[var(--color-text-secondary)]">Notes: {rx.notes}</p>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Write Prescription Sheet */}
      <ResponsiveSheet
        open={writeOpen}
        onOpenChange={setWriteOpen}
        title={`Write Prescription for ${patientName}`}
        description="Use a regimen template or add medications individually."
      >
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {liveWarnings.length > 0 ? (
            <AlertBanner tone="danger" title="Allergy Contraindication Alert">
              {liveWarnings.map((w, i) => (
                <p key={i}>{w}</p>
              ))}
            </AlertBanner>
          ) : null}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField id="rx-tmpl" label="Load Regimen Template">
              <select
                defaultValue=""
                onChange={(e) => {
                  if (e.target.value) handleApplyTemplate(e.target.value);
                }}
                className="min-h-[44px] w-full rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
              >
                <option value="">Choose a template…</option>
                {PRESCRIPTION_TEMPLATES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField id="rx-catalog" label="Quick-Add Dental Drug">
              <select
                value=""
                onChange={(e) => {
                  if (e.target.value) handleAddFromCatalog(e.target.value);
                }}
                className="min-h-[44px] w-full rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
              >
                <option value="">Add from drug catalog…</option>
                {DENTAL_MEDICATION_CATALOG.map((m) => (
                  <option key={m.drugName} value={m.drugName}>
                    {m.drugName}
                  </option>
                ))}
              </select>
            </FormField>
          </div>

          <FormField id="rx-diagnosis" label="Diagnosis / Indication">
            <Input
              value={diagnosis}
              onChange={(e) => setDiagnosis(e.target.value)}
              placeholder="e.g. Post-extraction pain management"
            />
          </FormField>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-[var(--color-text-primary)]">
                Medications ({rxRows.length})
              </span>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => setRxRows((prev) => [...prev, { ...EMPTY_ITEM }])}
              >
                + Add Drug
              </Button>
            </div>

            {rxRows.map((row, idx) => (
              <div
                key={idx}
                className="rounded-[var(--radius-control)] border border-[var(--color-border)] p-3 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--color-text-secondary)]">
                    Item #{idx + 1}
                  </span>
                  {rxRows.length > 1 ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setRxRows((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      Remove
                    </Button>
                  ) : null}
                </div>
                <Input
                  placeholder="Medication name & strength"
                  value={row.drugName}
                  onChange={(e) => updateRow(idx, { drugName: e.target.value })}
                />
                <div className="grid grid-cols-3 gap-2">
                  <Input
                    placeholder="Dosage (e.g. 500mg)"
                    value={row.dosage}
                    onChange={(e) => updateRow(idx, { dosage: e.target.value })}
                  />
                  <Input
                    placeholder="Frequency (e.g. TID)"
                    value={row.frequency}
                    onChange={(e) => updateRow(idx, { frequency: e.target.value })}
                  />
                  <Input
                    placeholder="Duration (e.g. 5 days)"
                    value={row.duration}
                    onChange={(e) => updateRow(idx, { duration: e.target.value })}
                  />
                </div>
                <Input
                  placeholder="Instructions (e.g. Take after meals)"
                  value={row.instructions ?? ''}
                  onChange={(e) => updateRow(idx, { instructions: e.target.value })}
                />
              </div>
            ))}
          </div>

          <FormField id="rx-notes" label="Additional Advice / Instructions">
            <Input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional precautions or follow-up instructions…"
            />
          </FormField>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setWriteOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Save Prescription
            </Button>
          </div>
        </form>
      </ResponsiveSheet>

      {/* Printable Letterhead Rx Sheet */}
      <ResponsiveSheet
        open={Boolean(printRx)}
        onOpenChange={(open) => {
          if (!open) setPrintRx(null);
        }}
        desktopMode="dialog"
        title={printRx ? `Prescription ${printRx.rxNumber}` : 'Prescription'}
      >
        {printRx ? (
          <div className="space-y-4">
            <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] p-5 space-y-4 bg-white text-slate-900">
              <div className="border-b border-slate-200 pb-3 flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold">{clinicName}</h2>
                  {clinicAddress ? <p className="text-xs text-slate-600">{clinicAddress}</p> : null}
                  {clinicPhone ? (
                    <p className="text-xs text-slate-600">Tel: {clinicPhone}</p>
                  ) : null}
                  {clinicLicense ? (
                    <p className="text-xs text-slate-500">Reg/License: {clinicLicense}</p>
                  ) : null}
                </div>
                <div className="text-right text-xs">
                  <p className="font-mono font-bold text-sm">{printRx.rxNumber}</p>
                  <p>{new Date(printRx.prescribedAt).toLocaleDateString()}</p>
                </div>
              </div>

              <div className="text-sm flex flex-wrap justify-between gap-2 bg-slate-50 p-2.5 rounded">
                <div>
                  <span className="text-slate-500">Patient: </span>
                  <strong>{patientName}</strong> ({patientChartNumber})
                </div>
                {printRx.diagnosis ? (
                  <div>
                    <span className="text-slate-500">Dx: </span>
                    <span>{printRx.diagnosis}</span>
                  </div>
                ) : null}
              </div>

              <div className="space-y-2">
                <p className="text-base font-serif font-bold">℞</p>
                <ol className="list-decimal pl-5 space-y-2 text-sm">
                  {printRx.items.map((item, idx) => (
                    <li key={idx}>
                      <div className="font-semibold">
                        {item.drugName} — {item.dosage}
                      </div>
                      <div className="text-xs text-slate-600">
                        {item.frequency} for {item.duration}
                        {item.instructions ? ` · ${item.instructions}` : ''}
                      </div>
                    </li>
                  ))}
                </ol>
              </div>

              {printRx.notes ? (
                <p className="text-xs text-slate-700 border-t border-slate-200 pt-2">
                  <strong>Notes:</strong> {printRx.notes}
                </p>
              ) : null}

              <div className="pt-6 flex justify-end text-xs text-slate-600">
                <div className="text-center border-t border-slate-400 pt-1 px-6">
                  {printRx.dentistName ?? 'Attending Dentist'}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 print:hidden">
              <Button type="button" variant="secondary" onClick={() => setPrintRx(null)}>
                Close
              </Button>
              <Button type="button" onClick={() => window.print()}>
                <Printer className="h-4 w-4" aria-hidden="true" />
                <span>Print / Save PDF</span>
              </Button>
            </div>
          </div>
        ) : null}
      </ResponsiveSheet>
    </div>
  );
}
