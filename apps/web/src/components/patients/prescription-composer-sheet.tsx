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
  FormField,
  Input,
  ResponsiveSheet,
  useToast,
} from '@dental-crm/ui';
import { AlertTriangle, Pill, Plus, Printer, Search, Sparkles } from 'lucide-react';
import { patientsApi, prescriptionsApi } from '@/lib/api';

export interface PrescriptionComposerPatient {
  id: string;
  name: string;
  chartNumber: string;
  dob?: string | null;
  sex?: string | null;
  phone?: string | null;
  allergies: string[];
}

export interface PrescriptionComposerSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  patient?: PrescriptionComposerPatient | null;
  allowPatientSelect?: boolean;
  onSaved: (
    rx: PrescriptionRecord,
    meta: { patient: PrescriptionComposerPatient; printAfterSave: boolean },
  ) => void;
}

const EMPTY_ITEM: PrescriptionItemInput = {
  drugName: '',
  dosage: '',
  frequency: '',
  duration: '',
  instructions: '',
};

const FREQUENCY_SUGGESTIONS = [
  'Once daily (OD)',
  'Every 12 hours (BID)',
  'Every 8 hours (TID)',
  'Every 6 hours (QID)',
  'Every 6–8 hours as needed for pain',
  'Twice daily after brushing',
] as const;

const DURATION_SUGGESTIONS = [
  '3 days',
  '5 days',
  '7 days',
  '10 days',
  '14 days',
  'As needed',
] as const;

/**
 * Reusable prescription writer sheet supporting patient selection, 1-click templates,
 * allergy checking, and immediate Save & Print workflow.
 */
export function PrescriptionComposerSheet({
  open,
  onOpenChange,
  patient = null,
  allowPatientSelect = false,
  onSaved,
}: PrescriptionComposerSheetProps) {
  const { toast } = useToast();

  const [selectedPatient, setSelectedPatient] = React.useState<PrescriptionComposerPatient | null>(
    patient,
  );
  const [patientQuery, setPatientQuery] = React.useState('');
  const [patientOptions, setPatientOptions] = React.useState<PrescriptionComposerPatient[]>([]);
  const [loadingPatients, setLoadingPatients] = React.useState(false);

  const [selectedTemplateId, setSelectedTemplateId] = React.useState<string | null>(null);
  const [diagnosis, setDiagnosis] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const [rxRows, setRxRows] = React.useState<PrescriptionItemInput[]>([{ ...EMPTY_ITEM }]);
  const [savingMode, setSavingMode] = React.useState<'save' | 'print' | null>(null);
  const submitModeRef = React.useRef<'save' | 'print'>('save');

  React.useEffect(() => {
    if (open) {
      setSelectedPatient(patient ?? null);
    } else {
      setPatientQuery('');
      setSelectedTemplateId(null);
      setDiagnosis('');
      setNotes('');
      setRxRows([{ ...EMPTY_ITEM }]);
      setSavingMode(null);
    }
  }, [open, patient]);

  React.useEffect(() => {
    if (!open || patient || !allowPatientSelect) return;
    let active = true;
    const timer = window.setTimeout(async () => {
      setLoadingPatients(true);
      try {
        const res = await patientsApi.list({
          ...(patientQuery.trim() ? { query: patientQuery.trim() } : {}),
          limit: 20,
        });
        if (!active) return;
        setPatientOptions(
          res.items.map((item) => ({
            id: item.id,
            name: item.name,
            chartNumber: item.chartNumber,
            dob: item.dob,
            sex: item.sex,
            phone: item.phone,
            allergies: item.allergies,
          })),
        );
      } catch {
        if (active) setPatientOptions([]);
      } finally {
        if (active) setLoadingPatients(false);
      }
    }, 180);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [open, patient, allowPatientSelect, patientQuery]);

  const activeAllergies = React.useMemo(
    () => selectedPatient?.allergies ?? [],
    [selectedPatient?.allergies],
  );

  const liveWarnings = React.useMemo(
    () =>
      detectPrescriptionAllergyWarnings(
        activeAllergies,
        rxRows.filter((row) => row.drugName.trim().length > 0),
      ),
    [activeAllergies, rxRows],
  );

  const handleApplyTemplate = (tmplId: string) => {
    const template = PRESCRIPTION_TEMPLATES.find((item) => item.id === tmplId);
    if (!template) return;
    setSelectedTemplateId(tmplId);
    setDiagnosis(template.diagnosis);
    setNotes(template.notes);
    setRxRows(template.items.map((it) => ({ ...it })));
  };

  const handleAddFromCatalog = (drugName: string) => {
    const med = DENTAL_MEDICATION_CATALOG.find((item) => item.drugName === drugName);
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
    setRxRows((prev) => prev.map((row, idx) => (idx === index ? { ...row, ...patch } : row)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPatient) {
      toast({ title: 'Select a patient first', tone: 'danger' });
      return;
    }

    const validRows = rxRows.filter(
      (row) => row.drugName.trim() && row.dosage.trim() && row.frequency.trim(),
    );
    if (validRows.length === 0) {
      toast({
        title: 'Add at least one complete medication',
        description: 'Medication name, dosage, and frequency are required.',
        tone: 'danger',
      });
      return;
    }

    const mode = submitModeRef.current;
    setSavingMode(mode);
    try {
      const created = await prescriptionsApi.createPrescription(selectedPatient.id, {
        diagnosis: diagnosis.trim() || null,
        notes: notes.trim() || null,
        items: validRows.map((row) => ({
          ...row,
          drugName: row.drugName.trim(),
          dosage: row.dosage.trim(),
          frequency: row.frequency.trim(),
          duration: row.duration.trim() || '5 days',
          instructions: row.instructions?.trim() || '',
        })),
      });
      onOpenChange(false);
      onSaved(created, { patient: selectedPatient, printAfterSave: mode === 'print' });
      toast({
        title:
          mode === 'print'
            ? `Prescription ${created.rxNumber} saved — opening print view`
            : `Prescription ${created.rxNumber} saved`,
        tone: 'success',
      });
    } catch (err) {
      toast({
        title: 'Unable to save prescription',
        description: err instanceof Error ? err.message : 'Please check entries.',
        tone: 'danger',
      });
    } finally {
      setSavingMode(null);
    }
  };

  const formId = React.useId();

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title={
        selectedPatient ? `Write Prescription — ${selectedPatient.name}` : 'Write Prescription'
      }
      description="Pick a dental regimen template or customize medications, then save or print on clinic letterhead."
      footer={
        <div className="w-full flex flex-wrap items-center justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => onOpenChange(false)}
            disabled={savingMode !== null}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form={formId}
            variant="secondary"
            loading={savingMode === 'save'}
            disabled={savingMode === 'print'}
            onClick={() => {
              submitModeRef.current = 'save';
            }}
          >
            Save Rx
          </Button>
          <Button
            type="submit"
            form={formId}
            loading={savingMode === 'print'}
            disabled={savingMode === 'save'}
            onClick={() => {
              submitModeRef.current = 'print';
            }}
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            <span>Save &amp; Print Rx</span>
          </Button>
        </div>
      }
    >
      <form id={formId} onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {/* Patient Selector when opened from /patients directory */}
        {!patient && allowPatientSelect ? (
          <div className="space-y-2 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-3">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor={`${formId}-patient-search`}
                className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-secondary)]"
              >
                1. Choose Patient
              </label>
              {selectedPatient ? (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setSelectedPatient(null)}
                >
                  Change patient
                </Button>
              ) : null}
            </div>

            {selectedPatient ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] bg-[var(--color-surface)] border border-[var(--color-border)] px-3 py-2">
                <div>
                  <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                    {selectedPatient.name}{' '}
                    <span className="font-mono text-xs font-normal text-[var(--color-text-secondary)]">
                      ({selectedPatient.chartNumber})
                    </span>
                  </p>
                  {selectedPatient.phone ? (
                    <p className="text-xs text-[var(--color-text-secondary)]">
                      {selectedPatient.phone}
                    </p>
                  ) : null}
                </div>
                {selectedPatient.allergies.length > 0 ? (
                  <Badge
                    tone="danger"
                    icon={<AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />}
                  >
                    Allergy: {selectedPatient.allergies.join(', ')}
                  </Badge>
                ) : (
                  <Badge tone="neutral">No known allergies</Badge>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                <div className="relative">
                  <Search
                    className="h-4 w-4 text-[var(--color-text-secondary)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <Input
                    id={`${formId}-patient-search`}
                    type="search"
                    placeholder="Search patient by name, phone, or chart ID…"
                    value={patientQuery}
                    onChange={(e) => setPatientQuery(e.target.value)}
                    className="pl-9"
                  />
                </div>
                <div className="max-h-40 overflow-y-auto divide-y divide-[var(--color-border)] rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)]">
                  {loadingPatients ? (
                    <p className="p-2.5 text-xs text-[var(--color-text-secondary)]">
                      Searching clinic directory…
                    </p>
                  ) : patientOptions.length === 0 ? (
                    <p className="p-2.5 text-xs text-[var(--color-text-secondary)]">
                      No matching patients found.
                    </p>
                  ) : (
                    patientOptions.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSelectedPatient(opt)}
                        className="w-full text-left px-3 py-2 hover:bg-[var(--color-surface-subtle)] flex items-center justify-between gap-2 transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[var(--color-text-primary)] truncate">
                            {opt.name}
                          </p>
                          <p className="text-xs text-[var(--color-text-secondary)] truncate">
                            {opt.chartNumber}
                            {opt.phone ? ` · ${opt.phone}` : ''}
                          </p>
                        </div>
                        {opt.allergies.length > 0 ? (
                          <Badge tone="danger">Allergy: {opt.allergies.join(', ')}</Badge>
                        ) : null}
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        ) : selectedPatient ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-subtle)] px-3 py-2 text-xs">
            <span className="font-medium text-[var(--color-text-primary)]">
              {selectedPatient.name} ·{' '}
              <span className="font-mono">{selectedPatient.chartNumber}</span>
            </span>
            {selectedPatient.allergies.length > 0 ? (
              <Badge
                tone="danger"
                icon={<AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                Allergy: {selectedPatient.allergies.join(', ')}
              </Badge>
            ) : (
              <span className="text-[var(--color-text-secondary)]">No known allergies</span>
            )}
          </div>
        ) : null}

        {liveWarnings.length > 0 ? (
          <AlertBanner tone="danger" title="Allergy Contraindication Alert">
            {liveWarnings.map((warning, idx) => (
              <p key={idx}>{warning}</p>
            ))}
          </AlertBanner>
        ) : null}

        {/* 1-Click Dental Regimen Templates */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--color-text-secondary)]">
            <Sparkles className="h-3.5 w-3.5 text-[var(--color-primary)]" aria-hidden="true" />
            <span>Quick Regimen Templates</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {PRESCRIPTION_TEMPLATES.map((template) => {
              const active = selectedTemplateId === template.id;
              return (
                <button
                  key={template.id}
                  type="button"
                  onClick={() => handleApplyTemplate(template.id)}
                  className={
                    active
                      ? 'rounded-full border border-[var(--color-primary)] bg-[var(--color-primary-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--color-primary-dark)] dark:text-[var(--color-primary)] transition-colors'
                      : 'rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 text-xs font-medium text-[var(--color-text-primary)] hover:border-[var(--color-primary)] hover:bg-[var(--color-surface-subtle)] transition-colors'
                  }
                >
                  {template.label}
                </button>
              );
            })}
          </div>
        </div>

        <FormField id={`${formId}-diagnosis`} label="Diagnosis / Indication">
          <Input
            id={`${formId}-diagnosis`}
            value={diagnosis}
            onChange={(e) => setDiagnosis(e.target.value)}
            placeholder="e.g. Post-extraction pain management / acute pulpitis"
          />
        </FormField>

        {/* Medications Builder */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-medium text-[var(--color-text-primary)] flex items-center gap-1.5">
              <Pill className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
              <span>Medications ({rxRows.length})</span>
            </span>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Quick-add from dental drug catalog"
                value=""
                onChange={(e) => {
                  if (e.target.value) handleAddFromCatalog(e.target.value);
                }}
                className="min-h-[38px] rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-xs"
              >
                <option value="">+ Add from dental catalog…</option>
                {DENTAL_MEDICATION_CATALOG.map((med) => (
                  <option key={med.drugName} value={med.drugName}>
                    {med.drugName}
                  </option>
                ))}
              </select>

              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => setRxRows((prev) => [...prev, { ...EMPTY_ITEM }])}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Blank row</span>
              </Button>
            </div>
          </div>

          <datalist id={`${formId}-freq-list`}>
            {FREQUENCY_SUGGESTIONS.map((item) => (
              <option key={item} value={item} />
            ))}
          </datalist>
          <datalist id={`${formId}-dur-list`}>
            {DURATION_SUGGESTIONS.map((item) => (
              <option key={item} value={item} />
            ))}
          </datalist>

          {rxRows.map((row, idx) => (
            <div
              key={idx}
              className="rounded-[var(--radius-control)] border border-[var(--color-border)] p-3 space-y-2.5 bg-[var(--color-surface)]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--color-text-secondary)]">
                  ℞ #{idx + 1}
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
                aria-label={`Medication ${idx + 1} name`}
                placeholder="Medication name & strength (e.g. Amoxicillin 500mg Capsule)"
                value={row.drugName}
                onChange={(e) => updateRow(idx, { drugName: e.target.value })}
              />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <Input
                  aria-label={`Medication ${idx + 1} dosage`}
                  placeholder="Dosage (e.g. 500 mg)"
                  value={row.dosage}
                  onChange={(e) => updateRow(idx, { dosage: e.target.value })}
                />
                <Input
                  aria-label={`Medication ${idx + 1} frequency`}
                  list={`${formId}-freq-list`}
                  placeholder="Frequency (e.g. TID)"
                  value={row.frequency}
                  onChange={(e) => updateRow(idx, { frequency: e.target.value })}
                />
                <Input
                  aria-label={`Medication ${idx + 1} duration`}
                  list={`${formId}-dur-list`}
                  placeholder="Duration (e.g. 5 days)"
                  value={row.duration}
                  onChange={(e) => updateRow(idx, { duration: e.target.value })}
                />
              </div>
              <Input
                aria-label={`Medication ${idx + 1} instructions`}
                placeholder="Patient instructions (e.g. Take after meals)"
                value={row.instructions ?? ''}
                onChange={(e) => updateRow(idx, { instructions: e.target.value })}
              />
            </div>
          ))}
        </div>

        <FormField id={`${formId}-notes`} label="Additional Doctor Advice / Precautions">
          <Input
            id={`${formId}-notes`}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional dietary advice, red-flag warnings, or follow-up timing…"
          />
        </FormField>
      </form>
    </ResponsiveSheet>
  );
}
