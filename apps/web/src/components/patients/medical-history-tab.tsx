'use client';

import * as React from 'react';
import {
  COMMON_ALLERGIES,
  COMMON_HABITS,
  COMMON_MEDICAL_CONDITIONS,
  type MedicalHistoryRecord,
  type MedicalHistoryRevision,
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
  FormField,
  Input,
  SkeletonCard,
  useToast,
} from '@dental-crm/ui';
import { AlertTriangle, Plus, X } from 'lucide-react';
import { patientsApi } from '@/lib/api';

function toggleListItem(list: string[], item: string): string[] {
  return list.includes(item) ? list.filter((i) => i !== item) : [...list, item];
}

export function MedicalHistoryTab({
  patientId,
  canEdit,
  onSaved,
}: {
  patientId: string;
  canEdit: boolean;
  onSaved: (record: MedicalHistoryRecord) => void;
}) {
  const { toast } = useToast();
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [revisions, setRevisions] = React.useState<MedicalHistoryRevision[]>([]);

  const [allergies, setAllergies] = React.useState<string[]>([]);
  const [customAllergy, setCustomAllergy] = React.useState('');
  const [allergyNotes, setAllergyNotes] = React.useState('');
  const [conditions, setConditions] = React.useState<string[]>([]);
  const [medications, setMedications] = React.useState<string[]>([]);
  const [newMedication, setNewMedication] = React.useState('');
  const [habits, setHabits] = React.useState<string[]>([]);
  const [previousDentalHistory, setPreviousDentalHistory] = React.useState('');
  const [physicianConsultRequired, setPhysicianConsultRequired] = React.useState(false);
  const [physicianNotes, setPhysicianNotes] = React.useState('');
  const [notes, setNotes] = React.useState('');

  const loadData = React.useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [history, revList] = await Promise.all([
        patientsApi.getMedicalHistory(patientId),
        patientsApi.listMedicalHistoryRevisions(patientId),
      ]);
      setRevisions(revList);
      if (history) {
        setAllergies(history.allergies);
        setAllergyNotes(history.allergyNotes ?? '');
        setConditions(history.conditions);
        setMedications(history.medications);
        setHabits(history.habits);
        setPreviousDentalHistory(history.previousDentalHistory ?? '');
        setPhysicianConsultRequired(history.physicianConsultRequired);
        setPhysicianNotes(history.physicianNotes ?? '');
        setNotes(history.notes ?? '');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load medical history.');
    } finally {
      setLoading(false);
    }
  }, [patientId]);

  React.useEffect(() => {
    void loadData();
  }, [loadData]);

  const addCustomAllergy = () => {
    const val = customAllergy.trim();
    if (!val) return;
    if (!allergies.includes(val)) setAllergies((prev) => [...prev, val]);
    setCustomAllergy('');
  };

  const addMedication = () => {
    const val = newMedication.trim();
    if (!val) return;
    if (!medications.includes(val)) setMedications((prev) => [...prev, val]);
    setNewMedication('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSaving(true);
    try {
      const saved = await patientsApi.upsertMedicalHistory(patientId, {
        allergies,
        allergyNotes: allergyNotes.trim() || null,
        conditions,
        medications,
        habits,
        previousDentalHistory: previousDentalHistory.trim() || null,
        physicianConsultRequired,
        physicianNotes: physicianNotes.trim() || null,
        notes: notes.trim() || null,
      });
      onSaved(saved);
      const revList = await patientsApi.listMedicalHistoryRevisions(patientId);
      setRevisions(revList);
      toast({ title: 'Medical history updated', tone: 'success' });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save medical history.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <SkeletonCard />;
  }

  return (
    <div className="space-y-6">
      <form onSubmit={handleSave} className="space-y-6">
        {errorMsg ? <AlertBanner tone="danger">{errorMsg}</AlertBanner> : null}

        {/* Allergies */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-[var(--color-danger)]" aria-hidden="true" />
              <span>Allergies</span>
            </CardTitle>
            <CardDescription>
              Selected allergies display in a prominent warning banner across the patient record.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {COMMON_ALLERGIES.map((item) => {
                const active = allergies.includes(item);
                return (
                  <button
                    key={item}
                    type="button"
                    disabled={!canEdit}
                    aria-pressed={active}
                    onClick={() => setAllergies((prev) => toggleListItem(prev, item))}
                    className={`min-h-[44px] px-3.5 rounded-full border text-sm font-medium transition-colors ${
                      active
                        ? 'border-[var(--color-danger)] bg-[var(--color-danger-soft)] text-[var(--color-danger-text)]'
                        : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)] hover:bg-[var(--color-surface-subtle)]'
                    }`}
                  >
                    {item}
                  </button>
                );
              })}
              {allergies
                .filter((a) => !(COMMON_ALLERGIES as readonly string[]).includes(a))
                .map((custom) => (
                  <span
                    key={custom}
                    className="min-h-[44px] px-3.5 rounded-full border border-[var(--color-danger)] bg-[var(--color-danger-soft)] text-[var(--color-danger-text)] text-sm font-medium inline-flex items-center gap-1.5"
                  >
                    <span>{custom}</span>
                    {canEdit ? (
                      <button
                        type="button"
                        aria-label={`Remove ${custom}`}
                        onClick={() => setAllergies((prev) => prev.filter((a) => a !== custom))}
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    ) : null}
                  </span>
                ))}
            </div>

            {canEdit ? (
              <div className="flex gap-2 max-w-md">
                <Input
                  aria-label="Add custom allergy"
                  placeholder="Other allergy (e.g. Ibuprofen)"
                  value={customAllergy}
                  onChange={(e) => setCustomAllergy(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addCustomAllergy();
                    }
                  }}
                />
                <Button type="button" variant="secondary" onClick={addCustomAllergy}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add
                </Button>
              </div>
            ) : null}

            <FormField id="mh-allergy-notes" label="Allergy reaction details">
              <Input
                disabled={!canEdit}
                value={allergyNotes}
                onChange={(e) => setAllergyNotes(e.target.value)}
                placeholder="Reaction severity, anaphylaxis history, alternatives…"
              />
            </FormField>
          </CardContent>
        </Card>

        {/* Conditions & Medications */}
        <Card>
          <CardHeader>
            <CardTitle>Medical Conditions &amp; Medications</CardTitle>
            <CardDescription>Systemic conditions, medications, and habits.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-2">
              <p className="text-sm font-medium text-[var(--color-text-primary)]">
                Medical conditions
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {COMMON_MEDICAL_CONDITIONS.map((cond) => (
                  <label
                    key={cond}
                    className="min-h-[44px] px-3 rounded-[var(--radius-control)] border border-[var(--color-border)] flex items-center gap-2.5 text-sm cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      disabled={!canEdit}
                      checked={conditions.includes(cond)}
                      onChange={() => setConditions((prev) => toggleListItem(prev, cond))}
                      className="h-4 w-4"
                    />
                    <span>{cond}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-sm font-medium text-[var(--color-text-primary)]">
                Current medications
              </p>
              <div className="flex flex-wrap gap-2">
                {medications.map((med) => (
                  <Badge key={med} tone="info">
                    <span>{med}</span>
                    {canEdit ? (
                      <button
                        type="button"
                        className="ml-1"
                        aria-label={`Remove ${med}`}
                        onClick={() => setMedications((prev) => prev.filter((m) => m !== med))}
                      >
                        <X className="h-3 w-3" aria-hidden="true" />
                      </button>
                    ) : null}
                  </Badge>
                ))}
              </div>
              {canEdit ? (
                <div className="flex gap-2 max-w-md">
                  <Input
                    aria-label="Add medication"
                    placeholder="e.g. Metformin 500mg BD"
                    value={newMedication}
                    onChange={(e) => setNewMedication(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addMedication();
                      }
                    }}
                  />
                  <Button type="button" variant="secondary" onClick={addMedication}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Add
                  </Button>
                </div>
              ) : null}
            </div>

            <div className="space-y-2">
              <p className="text-sm font-medium text-[var(--color-text-primary)]">Habits</p>
              <div className="flex flex-wrap gap-2">
                {COMMON_HABITS.map((habit) => {
                  const active = habits.includes(habit);
                  return (
                    <button
                      key={habit}
                      type="button"
                      disabled={!canEdit}
                      aria-pressed={active}
                      onClick={() => setHabits((prev) => toggleListItem(prev, habit))}
                      className={`min-h-[44px] px-3.5 rounded-full border text-sm font-medium ${
                        active
                          ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)] text-[var(--color-primary-dark)] dark:text-[var(--color-primary)]'
                          : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)]'
                      }`}
                    >
                      {habit}
                    </button>
                  );
                })}
              </div>
            </div>

            <FormField id="mh-prev-dental" label="Previous dental history & complaints">
              <textarea
                rows={3}
                disabled={!canEdit}
                value={previousDentalHistory}
                onChange={(e) => setPreviousDentalHistory(e.target.value)}
                className="w-full px-3.5 py-2 text-base rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text-primary)] border border-[var(--color-border)]"
              />
            </FormField>

            <div className="rounded-[var(--radius-control)] border border-[var(--color-warning)] bg-[var(--color-warning-soft)]/40 p-4 space-y-3">
              <label className="flex items-center gap-2.5 text-sm font-medium min-h-[44px]">
                <input
                  type="checkbox"
                  disabled={!canEdit}
                  checked={physicianConsultRequired}
                  onChange={(e) => setPhysicianConsultRequired(e.target.checked)}
                  className="h-4 w-4"
                />
                <span>Physician consultation required before invasive treatment</span>
              </label>
              {physicianConsultRequired ? (
                <FormField id="mh-phys-notes" label="Clearance / consultation notes">
                  <Input
                    disabled={!canEdit}
                    value={physicianNotes}
                    onChange={(e) => setPhysicianNotes(e.target.value)}
                    placeholder="e.g. Confirm INR or cardiologist clearance"
                  />
                </FormField>
              ) : null}
            </div>

            <FormField id="mh-notes" label="Additional clinical alerts / notes">
              <Input disabled={!canEdit} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </FormField>

            {canEdit ? (
              <div className="flex justify-end">
                <Button type="submit" loading={saving}>
                  Save medical history
                </Button>
              </div>
            ) : null}
          </CardContent>
        </Card>
      </form>

      {/* Change history */}
      <Card>
        <CardHeader>
          <CardTitle>Medical History Change Log</CardTitle>
          <CardDescription>Every update is preserved with author and timestamp.</CardDescription>
        </CardHeader>
        <CardContent>
          {revisions.length === 0 ? (
            <p className="text-sm text-[var(--color-text-secondary)]">
              No medical history updates recorded yet.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--color-border)]">
              {revisions.map((rev) => (
                <li
                  key={rev.id}
                  className="py-3 flex flex-wrap items-center justify-between gap-2 text-sm"
                >
                  <div>
                    <span className="font-medium text-[var(--color-text-primary)]">
                      {rev.updatedByName ?? 'Staff member'}
                    </span>{' '}
                    <span className="text-[var(--color-text-secondary)]">
                      updated {rev.changedFields.join(', ')}
                    </span>
                  </div>
                  <span className="text-xs text-[var(--color-text-secondary)] tabular-nums">
                    {new Date(rev.createdAt).toLocaleString()}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
