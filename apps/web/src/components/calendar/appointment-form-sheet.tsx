'use client';

import * as React from 'react';
import {
  APPOINTMENT_TYPES,
  type AppointmentConflictDetail,
  type AppointmentRecord,
  type AppointmentType,
  type ClinicChair,
  type PatientSummary,
  type PractitionerSummary,
  type ProcedureCatalogItem,
} from '@dental-crm/shared';
import { AlertBanner, Button, FormField, Input, ResponsiveSheet, useToast } from '@dental-crm/ui';
import { AlertTriangle, Calendar, Clock, Repeat, Search } from 'lucide-react';
import { ApiClientError, appointmentsApi, patientsApi } from '@/lib/api';

function toLocalDateStr(date: Date): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function toLocalTimeStr(date: Date): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function formatConflictWindow(c: AppointmentConflictDetail): string {
  const s = new Date(c.startsAt);
  const e = new Date(c.endsAt);
  const timeFmt = (d: Date) =>
    d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
  return `${c.patientName ?? c.title ?? 'Blocked time'} (${timeFmt(s)}–${timeFmt(e)}, ${
    c.reason === 'chair_busy' ? 'chair busy' : 'dentist busy'
  })`;
}

export interface AppointmentPrefill {
  appointment?: AppointmentRecord;
  patient?: { id: string; name: string; chartNumber?: string };
  date?: string;
  time?: string;
  chairId?: string;
  dentistId?: string;
  appointmentType?: AppointmentType;
  procedureId?: string;
  title?: string;
  treatmentPlanItemId?: string;
}

export function AppointmentFormSheet({
  open,
  onOpenChange,
  prefill,
  chairs,
  practitioners,
  procedures,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  prefill?: AppointmentPrefill;
  chairs: ClinicChair[];
  practitioners: PractitionerSummary[];
  procedures: ProcedureCatalogItem[];
  onSaved: (items: AppointmentRecord[]) => void;
}) {
  const { toast } = useToast();
  const editing = prefill?.appointment ?? null;

  const [appointmentType, setAppointmentType] = React.useState<AppointmentType>('regular');
  const [selectedPatient, setSelectedPatient] = React.useState<{
    id: string;
    name: string;
    chartNumber?: string;
  } | null>(null);
  const [patientSearch, setPatientSearch] = React.useState('');
  const [patientResults, setPatientResults] = React.useState<PatientSummary[]>([]);
  const [searchingPatients, setSearchingPatients] = React.useState(false);

  const [dentistId, setDentistId] = React.useState('');
  const [chairId, setChairId] = React.useState('');
  const [procedureId, setProcedureId] = React.useState('');
  const [treatmentPlanItemId, setTreatmentPlanItemId] = React.useState<string | null>(null);
  const [title, setTitle] = React.useState('');
  const [dateStr, setDateStr] = React.useState(() => toLocalDateStr(new Date()));
  const [timeStr, setTimeStr] = React.useState('09:30');
  const [durationMin, setDurationMin] = React.useState('30');
  const [bufferAfterMin, setBufferAfterMin] = React.useState('0');
  const [notes, setNotes] = React.useState('');
  const [recurrenceCount, setRecurrenceCount] = React.useState('1');
  const [recurrenceIntervalDays, setRecurrenceIntervalDays] = React.useState('7');

  const [conflicts, setConflicts] = React.useState<AppointmentConflictDetail[]>([]);
  const [allowConflict, setAllowConflict] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setConflicts([]);
    setAllowConflict(false);
    setErrorMsg(null);
    setPatientSearch('');
    setPatientResults([]);

    if (editing) {
      const start = new Date(editing.startsAt);
      setAppointmentType(editing.appointmentType);
      setSelectedPatient(
        editing.patientId
          ? {
              id: editing.patientId,
              name: editing.patientName ?? 'Patient',
              chartNumber: editing.patientChartNumber ?? undefined,
            }
          : null,
      );
      setDentistId(editing.dentistId ?? '');
      setChairId(editing.chairId ?? '');
      setProcedureId(editing.procedureId ?? '');
      setTreatmentPlanItemId(editing.treatmentPlanItemId);
      setTitle(editing.title ?? '');
      setDateStr(toLocalDateStr(start));
      setTimeStr(toLocalTimeStr(start));
      setDurationMin(String(editing.durationMin));
      setBufferAfterMin(String(editing.bufferAfterMin));
      setNotes(editing.notes ?? '');
      setRecurrenceCount('1');
      setRecurrenceIntervalDays('7');
    } else {
      const defaultChair = prefill?.chairId ?? chairs[0]?.id ?? '';
      const matchedChair = chairs.find((c) => c.id === defaultChair);
      const defaultDentist =
        prefill?.dentistId ??
        matchedChair?.defaultDentistId ??
        practitioners.find((p) => p.role === 'dentist')?.id ??
        '';
      setAppointmentType(prefill?.appointmentType ?? 'regular');
      setSelectedPatient(prefill?.patient ?? null);
      setDentistId(defaultDentist);
      setChairId(defaultChair);
      setProcedureId(prefill?.procedureId ?? '');
      setTreatmentPlanItemId(prefill?.treatmentPlanItemId ?? null);
      setTitle(prefill?.title ?? '');
      setDateStr(prefill?.date ?? toLocalDateStr(new Date()));
      setTimeStr(prefill?.time ?? '09:30');
      const prefilledProc = procedures.find((p) => p.id === prefill?.procedureId);
      setDurationMin(String(prefilledProc?.estDurationMin ?? 30));
      setBufferAfterMin('0');
      setNotes('');
      setRecurrenceCount('1');
      setRecurrenceIntervalDays('7');
    }
  }, [open, editing, prefill, chairs, practitioners, procedures]);

  React.useEffect(() => {
    if (!open || selectedPatient || appointmentType === 'blocked') return;
    const trimmed = patientSearch.trim();
    if (trimmed.length === 0) {
      setPatientResults([]);
      return;
    }
    let active = true;
    const timer = setTimeout(async () => {
      setSearchingPatients(true);
      try {
        const res = await patientsApi.list({ query: trimmed, limit: 8 });
        if (active) setPatientResults(res.items);
      } catch {
        if (active) setPatientResults([]);
      } finally {
        if (active) setSearchingPatients(false);
      }
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [open, patientSearch, selectedPatient, appointmentType]);

  const handleChairChange = (nextChairId: string) => {
    setChairId(nextChairId);
    const chair = chairs.find((c) => c.id === nextChairId);
    if (!dentistId && chair?.defaultDentistId) {
      setDentistId(chair.defaultDentistId);
    }
  };

  const handleProcedureChange = (nextProcId: string) => {
    setProcedureId(nextProcId);
    const proc = procedures.find((p) => p.id === nextProcId);
    if (proc) {
      setDurationMin(String(proc.estDurationMin));
      if (!title.trim()) {
        setTitle(proc.name);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (appointmentType !== 'blocked' && !selectedPatient) {
      setErrorMsg('Please select a patient for this appointment.');
      return;
    }
    if (appointmentType === 'blocked' && !title.trim()) {
      setErrorMsg('Please add a label for blocked time (e.g. Lunch break or Meeting).');
      return;
    }

    const startLocal = new Date(`${dateStr}T${timeStr}:00`);
    if (Number.isNaN(startLocal.getTime())) {
      setErrorMsg('Please enter a valid date and start time.');
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        const updated = await appointmentsApi.update(editing.id, {
          dentistId: dentistId || null,
          chairId: chairId || null,
          appointmentType,
          title: title.trim() || null,
          procedureId: procedureId || null,
          treatmentPlanItemId: treatmentPlanItemId ?? null,
          startsAt: startLocal.toISOString(),
          durationMin: Number(durationMin) || 30,
          bufferAfterMin: Number(bufferAfterMin) || 0,
          notes: notes.trim() || null,
          allowConflict,
        });
        toast({ title: 'Appointment updated', tone: 'success' });
        onSaved([updated]);
        onOpenChange(false);
      } else {
        const created = await appointmentsApi.create({
          patientId: appointmentType === 'blocked' ? null : selectedPatient?.id,
          dentistId: dentistId || null,
          chairId: chairId || null,
          appointmentType,
          title: title.trim() || null,
          procedureId: procedureId || null,
          treatmentPlanItemId: treatmentPlanItemId ?? null,
          startsAt: startLocal.toISOString(),
          durationMin: Number(durationMin) || 30,
          bufferAfterMin: Number(bufferAfterMin) || 0,
          notes: notes.trim() || null,
          allowConflict,
          recurrenceCount: Number(recurrenceCount) || 1,
          recurrenceIntervalDays: Number(recurrenceIntervalDays) || 7,
        });
        toast({
          title:
            created.items.length > 1
              ? `Booked ${created.items.length} recurring appointments`
              : appointmentType === 'blocked'
                ? 'Blocked time added'
                : 'Appointment booked',
          tone: 'success',
        });
        onSaved(created.items);
        onOpenChange(false);
      }
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'CONFLICT') {
        const details = Array.isArray(err.details)
          ? (err.details as AppointmentConflictDetail[])
          : [];
        setConflicts(details);
        setErrorMsg(err.message);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to save appointment.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title={
        editing
          ? 'Reschedule / Edit Appointment'
          : appointmentType === 'blocked'
            ? 'Block Calendar Time'
            : 'New Appointment'
      }
      description="Schedule by chair and dentist with automatic conflict checking."
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {errorMsg ? (
          <AlertBanner
            tone="warning"
            title={conflicts.length > 0 ? 'Schedule conflict' : 'Check details'}
          >
            <p>{errorMsg}</p>
            {conflicts.length > 0 ? (
              <ul className="mt-1.5 list-disc pl-4 text-xs space-y-0.5">
                {conflicts.map((c) => (
                  <li key={`${c.id}-${c.reason}`}>{formatConflictWindow(c)}</li>
                ))}
              </ul>
            ) : null}
          </AlertBanner>
        ) : null}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {APPOINTMENT_TYPES.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => {
                setAppointmentType(t);
                if (t === 'blocked') {
                  setSelectedPatient(null);
                }
              }}
              className={`min-h-[40px] px-2.5 rounded-[var(--radius-control)] border text-xs font-medium capitalize transition-colors ${
                appointmentType === t
                  ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)] text-[var(--color-primary-dark)] dark:text-[var(--color-primary)]'
                  : 'border-[var(--color-border)] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-subtle)]'
              }`}
            >
              {t.replace('_', ' ')}
            </button>
          ))}
        </div>

        {appointmentType !== 'blocked' ? (
          <div className="space-y-2">
            <label className="block text-sm font-medium text-[var(--color-text-primary)]">
              Patient
            </label>
            {selectedPatient ? (
              <div className="flex items-center justify-between gap-2 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-subtle)] px-3 py-2.5">
                <div>
                  <p className="text-sm font-medium text-[var(--color-text-primary)]">
                    {selectedPatient.name}
                  </p>
                  {selectedPatient.chartNumber ? (
                    <p className="text-xs text-[var(--color-text-secondary)]">
                      {selectedPatient.chartNumber}
                    </p>
                  ) : null}
                </div>
                {!editing && !prefill?.patient ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setSelectedPatient(null)}
                  >
                    Change
                  </Button>
                ) : null}
              </div>
            ) : (
              <div className="space-y-2">
                <div className="relative">
                  <Search
                    className="h-4 w-4 text-[var(--color-text-secondary)] absolute left-3 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <Input
                    type="search"
                    className="pl-9"
                    placeholder="Search patient by name, phone, or PT-1001…"
                    value={patientSearch}
                    onChange={(e) => setPatientSearch(e.target.value)}
                  />
                </div>
                {searchingPatients ? (
                  <p className="text-xs text-[var(--color-text-secondary)]">Searching patients…</p>
                ) : patientResults.length > 0 ? (
                  <ul className="max-h-40 overflow-y-auto divide-y divide-[var(--color-border)] rounded-[var(--radius-control)] border border-[var(--color-border)]">
                    {patientResults.map((p) => (
                      <li key={p.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedPatient({
                              id: p.id,
                              name: p.name,
                              chartNumber: p.chartNumber,
                            });
                            setPatientResults([]);
                            setPatientSearch('');
                          }}
                          className="w-full text-left px-3 py-2 hover:bg-[var(--color-surface-subtle)] flex items-center justify-between gap-2"
                        >
                          <div>
                            <div className="text-sm font-medium text-[var(--color-text-primary)]">
                              {p.name}
                            </div>
                            <div className="text-xs text-[var(--color-text-secondary)]">
                              {p.chartNumber} · {p.phone}
                            </div>
                          </div>
                          {p.allergies.length > 0 ? (
                            <span className="text-xs font-medium text-[var(--color-danger)] inline-flex items-center gap-1">
                              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                              Allergy
                            </span>
                          ) : null}
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : patientSearch.trim().length > 0 ? (
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    No active patients matched &ldquo;{patientSearch.trim()}&rdquo;.
                  </p>
                ) : null}
              </div>
            )}
          </div>
        ) : null}

        {appointmentType !== 'blocked' ? (
          <FormField label="Procedure (auto-sets duration)" id="appt-procedure">
            <select
              id="appt-procedure"
              value={procedureId}
              onChange={(e) => handleProcedureChange(e.target.value)}
              className="w-full min-h-[44px] rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-bg)] px-3 text-sm"
            >
              <option value="">General visit / custom duration</option>
              {procedures
                .filter((p) => p.isActive)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {p.name} ({p.estDurationMin} min)
                  </option>
                ))}
            </select>
          </FormField>
        ) : null}

        <FormField
          label={appointmentType === 'blocked' ? 'Block Label *' : 'Appointment Reason / Title'}
          id="appt-title"
        >
          <Input
            id="appt-title"
            placeholder={
              appointmentType === 'blocked'
                ? 'Lunch break, Staff meeting, Doctor leave…'
                : 'e.g. Tooth 36 composite filling'
            }
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </FormField>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <FormField label="Chair / Room" id="appt-chair">
            <select
              id="appt-chair"
              value={chairId}
              onChange={(e) => handleChairChange(e.target.value)}
              className="w-full min-h-[44px] rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-bg)] px-3 text-sm"
            >
              <option value="">Unassigned chair</option>
              {chairs.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </FormField>

          <FormField label="Dentist" id="appt-dentist">
            <select
              id="appt-dentist"
              value={dentistId}
              onChange={(e) => setDentistId(e.target.value)}
              className="w-full min-h-[44px] rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-bg)] px-3 text-sm"
            >
              <option value="">Unassigned dentist</option>
              {practitioners
                .filter((p) => p.role === 'dentist' || p.role === 'owner')
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.role})
                  </option>
                ))}
            </select>
          </FormField>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <FormField label="Date" id="appt-date" className="col-span-2 sm:col-span-1">
            <Input
              id="appt-date"
              type="date"
              value={dateStr}
              onChange={(e) => setDateStr(e.target.value)}
            />
          </FormField>
          <FormField label="Start Time" id="appt-time">
            <Input
              id="appt-time"
              type="time"
              value={timeStr}
              onChange={(e) => setTimeStr(e.target.value)}
            />
          </FormField>
          <FormField label="Duration (min)" id="appt-duration">
            <Input
              id="appt-duration"
              type="number"
              min={5}
              max={480}
              step={5}
              value={durationMin}
              onChange={(e) => setDurationMin(e.target.value)}
            />
          </FormField>
          <FormField label="Cleanup Buffer" id="appt-buffer">
            <Input
              id="appt-buffer"
              type="number"
              min={0}
              max={120}
              step={5}
              value={bufferAfterMin}
              onChange={(e) => setBufferAfterMin(e.target.value)}
            />
          </FormField>
        </div>

        {!editing ? (
          <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] p-3 space-y-2">
            <div className="flex items-center gap-2 text-xs font-medium text-[var(--color-text-secondary)]">
              <Repeat className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Recurring Visits (optional, e.g. ortho / multi-step)</span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Visits" id="appt-repeat-count">
                <Input
                  id="appt-repeat-count"
                  type="number"
                  min={1}
                  max={12}
                  value={recurrenceCount}
                  onChange={(e) => setRecurrenceCount(e.target.value)}
                />
              </FormField>
              <FormField label="Repeat every (days)" id="appt-repeat-days">
                <select
                  id="appt-repeat-days"
                  value={recurrenceIntervalDays}
                  onChange={(e) => setRecurrenceIntervalDays(e.target.value)}
                  disabled={Number(recurrenceCount) <= 1}
                  className="w-full min-h-[44px] rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-bg)] px-3 text-sm disabled:opacity-50"
                >
                  <option value="7">7 days (Weekly)</option>
                  <option value="14">14 days (Bi-weekly)</option>
                  <option value="28">28 days (4 weeks)</option>
                  <option value="30">30 days (Monthly)</option>
                </select>
              </FormField>
            </div>
          </div>
        ) : null}

        <FormField label="Notes" id="appt-notes">
          <textarea
            id="appt-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Special preparation, anxious patient note, lab case due…"
            className="w-full rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 text-sm"
          />
        </FormField>

        {conflicts.length > 0 ? (
          <label className="flex items-center gap-2 rounded-[var(--radius-control)] border border-amber-300 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800 px-3 py-2.5 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={allowConflict}
              onChange={(e) => setAllowConflict(e.target.checked)}
              className="h-4 w-4"
            />
            <span>Override overlap conflict and double-book this emergency slot</span>
          </label>
        ) : null}

        <div className="flex items-center justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" loading={saving}>
            {editing ? (
              <>
                <Clock className="h-4 w-4" aria-hidden="true" />
                Save Changes
              </>
            ) : (
              <>
                <Calendar className="h-4 w-4" aria-hidden="true" />
                {appointmentType === 'blocked' ? 'Block Time' : 'Book Appointment'}
              </>
            )}
          </Button>
        </div>
      </form>
    </ResponsiveSheet>
  );
}
