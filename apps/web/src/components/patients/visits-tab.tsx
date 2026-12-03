'use client';

import * as React from 'react';
import {
  ALL_FDI_TEETH,
  ANESTHESIA_TYPES,
  CLINICAL_NOTE_TEMPLATES,
  TOOTH_SURFACES,
  formatMinorForInput,
  formatMoney,
  formatToothCode,
  parseMajorToMinorUnits,
  type AppointmentRecord,
  type AnesthesiaType,
  type ClinicalNoteTemplate,
  type FdiToothCode,
  type PractitionerSummary,
  type ProcedureCatalogItem,
  type ToothNumberingSystem,
  type ToothSurface,
  type TreatmentPlanRecord,
  type VisitProcedureItemInput,
  type VisitRecord,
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
  CalendarPlus,
  CheckCircle2,
  ClipboardCheck,
  Edit,
  FileText,
  Lock,
  Plus,
  Printer,
  Trash2,
} from 'lucide-react';
import { appointmentsApi, proceduresApi, treatmentPlansApi, usersApi, visitsApi } from '@/lib/api';

interface DraftVisitProcedure {
  key: string;
  procedureId: string;
  procedureCode: string;
  procedureName: string;
  toothCode: string;
  surface: ToothSurface;
  qty: string;
  unitPriceInput: string;
  discountInput: string;
  treatmentPlanItemId: string;
  recordInChart: boolean;
}

function addDaysToYmd(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function VisitsTab({
  patientId,
  patientName,
  currency,
  numberingSystem,
  canWrite,
  canFinalize,
  initialAppointmentId,
}: {
  patientId: string;
  patientName: string;
  currency: string;
  numberingSystem: ToothNumberingSystem;
  canWrite: boolean;
  canFinalize: boolean;
  initialAppointmentId?: string | null;
}) {
  const { toast } = useToast();

  const [visits, setVisits] = React.useState<VisitRecord[]>([]);
  const [procedures, setProcedures] = React.useState<ProcedureCatalogItem[]>([]);
  const [practitioners, setPractitioners] = React.useState<PractitionerSummary[]>([]);
  const [appointments, setAppointments] = React.useState<AppointmentRecord[]>([]);
  const [plans, setPlans] = React.useState<TreatmentPlanRecord[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  // Create / Edit Visit Sheet
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [editingVisit, setEditingVisit] = React.useState<VisitRecord | null>(null);
  const [appointmentId, setAppointmentId] = React.useState('');
  const [dentistId, setDentistId] = React.useState('');
  const [assistantId, setAssistantId] = React.useState('');
  const [chiefComplaint, setChiefComplaint] = React.useState('');
  const [examFindings, setExamFindings] = React.useState('');
  const [diagnosis, setDiagnosis] = React.useState('');
  const [treatmentSummary, setTreatmentSummary] = React.useState('');
  const [clinicalNotes, setClinicalNotes] = React.useState('');
  const [bp, setBp] = React.useState('');
  const [pulse, setPulse] = React.useState('');
  const [tempC, setTempC] = React.useState('');
  const [anesthesiaType, setAnesthesiaType] = React.useState<AnesthesiaType>('none');
  const [anesthesiaDose, setAnesthesiaDose] = React.useState('');
  const [anesthesiaSite, setAnesthesiaSite] = React.useState('');
  const [postOpInstructions, setPostOpInstructions] = React.useState('');
  const [followUpDate, setFollowUpDate] = React.useState('');
  const [followUpNotes, setFollowUpNotes] = React.useState('');
  const [draftProcs, setDraftProcs] = React.useState<DraftVisitProcedure[]>([]);
  const [saving, setSaving] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);

  // Finalize & Addendum state
  const [finalizeTarget, setFinalizeTarget] = React.useState<VisitRecord | null>(null);
  const [finalizing, setFinalizing] = React.useState(false);
  const [addendumVisit, setAddendumVisit] = React.useState<VisitRecord | null>(null);
  const [addendumText, setAddendumText] = React.useState('');
  const [savingAddendum, setSavingAddendum] = React.useState(false);
  const [printingVisit, setPrintingVisit] = React.useState<VisitRecord | null>(null);

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [visitList, procList, staff, apptList, planList] = await Promise.all([
        visitsApi.listPatientVisits(patientId),
        proceduresApi.list(),
        usersApi.listPractitioners(),
        appointmentsApi.list({ patientId }).catch(() => [] as AppointmentRecord[]),
        treatmentPlansApi.listPatientPlans(patientId).catch(() => [] as TreatmentPlanRecord[]),
      ]);
      setVisits(visitList);
      setProcedures(procList);
      setPractitioners(staff);
      setAppointments(apptList);
      setPlans(planList);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load clinical visits.');
    } finally {
      setLoading(false);
    }
  }, [patientId]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const pendingPlanItems = React.useMemo(() => {
    return plans.flatMap((p) =>
      p.items
        .filter((i) => i.status === 'planned' || i.status === 'in_progress')
        .map((i) => ({ ...i, planTitle: p.title })),
    );
  }, [plans]);

  const openCreateVisit = React.useCallback(
    (prefillApptId?: string | null) => {
      setEditingVisit(null);
      setFormError(null);
      const linkedAppt = prefillApptId
        ? appointments.find((a) => a.id === prefillApptId)
        : undefined;
      setAppointmentId(linkedAppt?.id ?? '');
      setDentistId(
        linkedAppt?.dentistId ?? practitioners.find((p) => p.role === 'dentist')?.id ?? '',
      );
      setAssistantId(practitioners.find((p) => p.role === 'assistant')?.id ?? '');
      setChiefComplaint('');
      setExamFindings('');
      setDiagnosis('');
      setTreatmentSummary('');
      setClinicalNotes('');
      setBp('');
      setPulse('');
      setTempC('');
      setAnesthesiaType('none');
      setAnesthesiaDose('');
      setAnesthesiaSite('');
      setPostOpInstructions('');
      setFollowUpDate('');
      setFollowUpNotes('');
      if (linkedAppt?.procedureId) {
        const proc = procedures.find((p) => p.id === linkedAppt.procedureId);
        setDraftProcs(
          proc
            ? [
                {
                  key: crypto.randomUUID(),
                  procedureId: proc.id,
                  procedureCode: proc.code,
                  procedureName: proc.name,
                  toothCode: '',
                  surface: 'ALL',
                  qty: '1',
                  unitPriceInput: formatMinorForInput(proc.defaultPrice),
                  discountInput: '0.00',
                  treatmentPlanItemId: linkedAppt.treatmentPlanItemId ?? '',
                  recordInChart: true,
                },
              ]
            : [],
        );
      } else {
        setDraftProcs([]);
      }
      setSheetOpen(true);
    },
    [appointments, practitioners, procedures],
  );

  // If navigated from Calendar with ?appointmentId=..., open draft visit automatically when no visit exists yet
  const autoOpenedRef = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (!initialAppointmentId || loading || !canWrite) return;
    if (autoOpenedRef.current === initialAppointmentId) return;
    const existing = visits.find((v) => v.appointmentId === initialAppointmentId);
    autoOpenedRef.current = initialAppointmentId;
    if (!existing) {
      openCreateVisit(initialAppointmentId);
    }
  }, [initialAppointmentId, loading, canWrite, visits, openCreateVisit]);

  const openEditVisit = (visit: VisitRecord) => {
    setEditingVisit(visit);
    setFormError(null);
    setAppointmentId(visit.appointmentId ?? '');
    setDentistId(visit.dentistId ?? '');
    setAssistantId(visit.assistantId ?? '');
    setChiefComplaint(visit.chiefComplaint ?? '');
    setExamFindings(visit.examFindings ?? '');
    setDiagnosis(visit.diagnosis ?? '');
    setTreatmentSummary(visit.treatmentSummary ?? '');
    setClinicalNotes(visit.clinicalNotes ?? '');
    setBp(visit.vitals?.bp ?? '');
    setPulse(
      visit.vitals?.pulse !== null && visit.vitals?.pulse !== undefined
        ? String(visit.vitals.pulse)
        : '',
    );
    setTempC(
      visit.vitals?.tempC !== null && visit.vitals?.tempC !== undefined
        ? String(visit.vitals.tempC)
        : '',
    );
    setAnesthesiaType(visit.anesthesia?.type ?? 'none');
    setAnesthesiaDose(visit.anesthesia?.dose ?? '');
    setAnesthesiaSite(visit.anesthesia?.site ?? '');
    setPostOpInstructions(visit.postOpInstructions ?? '');
    setFollowUpDate(visit.followUpDate ?? '');
    setFollowUpNotes(visit.followUpNotes ?? '');
    setDraftProcs(
      visit.procedures.map((p) => ({
        key: p.id,
        procedureId: p.procedureId ?? '',
        procedureCode: p.procedureCode ?? '',
        procedureName: p.procedureName,
        toothCode: p.toothCode ?? '',
        surface: (p.surface as ToothSurface) || 'ALL',
        qty: String(p.qty),
        unitPriceInput: formatMinorForInput(p.unitPrice),
        discountInput: formatMinorForInput(p.discount),
        treatmentPlanItemId: p.treatmentPlanItemId ?? '',
        recordInChart: Boolean(p.chartEntryId),
      })),
    );
    setSheetOpen(true);
  };

  const applyTemplate = (tpl: ClinicalNoteTemplate) => {
    setChiefComplaint(tpl.chiefComplaint);
    setExamFindings(tpl.examFindings);
    setDiagnosis(tpl.diagnosis);
    setClinicalNotes(tpl.clinicalNotes);
    setPostOpInstructions(tpl.postOpInstructions);
    if (tpl.defaultFollowUpDays) {
      setFollowUpDate(addDaysToYmd(tpl.defaultFollowUpDays));
    }
    toast({ title: `Applied "${tpl.name}" template` });
  };

  const addDraftProcedure = () => {
    const first = procedures[0];
    setDraftProcs((prev) => [
      ...prev,
      {
        key: crypto.randomUUID(),
        procedureId: first?.id ?? '',
        procedureCode: first?.code ?? '',
        procedureName: first?.name ?? '',
        toothCode: '',
        surface: 'ALL',
        qty: '1',
        unitPriceInput: first ? formatMinorForInput(first.defaultPrice) : '0.00',
        discountInput: '0.00',
        treatmentPlanItemId: '',
        recordInChart: true,
      },
    ]);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      const payloadProcedures: VisitProcedureItemInput[] = draftProcs.map((row) => ({
        procedureId: row.procedureId || null,
        procedureCode: row.procedureCode.trim() || null,
        procedureName: row.procedureName.trim() || 'Clinical procedure',
        toothCode: row.toothCode || null,
        surface: row.toothCode ? row.surface : null,
        qty: Number(row.qty) || 1,
        unitPrice: parseMajorToMinorUnits(row.unitPriceInput) ?? 0,
        discount: parseMajorToMinorUnits(row.discountInput) ?? 0,
        treatmentPlanItemId: row.treatmentPlanItemId || null,
        recordInChart: row.recordInChart,
      }));

      const payload = {
        appointmentId: appointmentId || null,
        dentistId: dentistId || null,
        assistantId: assistantId || null,
        chiefComplaint: chiefComplaint.trim() || null,
        examFindings: examFindings.trim() || null,
        diagnosis: diagnosis.trim() || null,
        treatmentSummary: treatmentSummary.trim() || null,
        clinicalNotes: clinicalNotes.trim() || null,
        vitals:
          bp || pulse || tempC
            ? {
                bp: bp.trim() || null,
                pulse: pulse ? Number(pulse) : null,
                tempC: tempC ? Number(tempC) : null,
              }
            : null,
        anesthesia:
          anesthesiaType !== 'none' || anesthesiaDose || anesthesiaSite
            ? {
                type: anesthesiaType,
                dose: anesthesiaDose.trim() || null,
                site: anesthesiaSite.trim() || null,
              }
            : null,
        postOpInstructions: postOpInstructions.trim() || null,
        followUpDate: followUpDate || null,
        followUpNotes: followUpNotes.trim() || null,
        procedures: payloadProcedures,
      };

      const saved = editingVisit
        ? await visitsApi.update(editingVisit.id, payload)
        : await visitsApi.create(patientId, payload);

      toast({
        title: editingVisit ? 'Visit note updated' : 'Clinical visit saved',
        tone: 'success',
      });
      setSheetOpen(false);
      setVisits((prev) =>
        editingVisit ? prev.map((v) => (v.id === saved.id ? saved : v)) : [saved, ...prev],
      );
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save clinical visit.');
    } finally {
      setSaving(false);
    }
  };

  const handleFinalize = async () => {
    if (!finalizeTarget) return;
    setFinalizing(true);
    try {
      const locked = await visitsApi.finalize(finalizeTarget.id);
      setVisits((prev) => prev.map((v) => (v.id === locked.id ? locked : v)));
      setFinalizeTarget(null);
      toast({
        title: 'Visit finalized and locked for medico-legal record',
        tone: 'success',
      });
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : 'Unable to finalize visit.',
        tone: 'danger',
      });
    } finally {
      setFinalizing(false);
    }
  };

  const handleAddAddendum = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addendumVisit || !addendumText.trim()) return;
    setSavingAddendum(true);
    try {
      const updated = await visitsApi.addAddendum(addendumVisit.id, {
        content: addendumText.trim(),
      });
      setVisits((prev) => prev.map((v) => (v.id === updated.id ? updated : v)));
      setAddendumVisit(null);
      setAddendumText('');
      toast({ title: 'Addendum added', tone: 'success' });
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : 'Unable to save addendum.',
        tone: 'danger',
      });
    } finally {
      setSavingAddendum(false);
    }
  };

  if (loading) return <SkeletonCard />;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-[var(--color-primary)]" aria-hidden="true" />
              <span>Visits &amp; Clinical Notes</span>
            </CardTitle>
            <CardDescription>
              Chairside encounters, templates, anesthesia, vitals, procedures done, and locked
              medico-legal notes.
            </CardDescription>
          </div>
          {canWrite ? (
            <Button onClick={() => openCreateVisit(null)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              New Visit Note
            </Button>
          ) : null}
        </CardHeader>
        <CardContent>
          {errorMsg ? (
            <AlertBanner tone="danger">{errorMsg}</AlertBanner>
          ) : visits.length === 0 ? (
            <EmptyState
              icon={<ClipboardCheck className="h-6 w-6" aria-hidden="true" />}
              title="No visit notes yet"
              description="Record examination findings, procedures performed, and post-operative advice."
              action={
                canWrite ? (
                  <Button onClick={() => openCreateVisit(null)}>+ Record First Visit</Button>
                ) : undefined
              }
            />
          ) : (
            <div className="space-y-4">
              {visits.map((visit) => {
                const isFinalized = Boolean(visit.finalizedAt);
                const totalMinor = visit.procedures.reduce((sum, p) => sum + p.lineTotal, 0);

                return (
                  <Card key={visit.id}>
                    <CardHeader className="pb-3 flex flex-row flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <CardTitle className="text-base">
                            {new Date(visit.visitDate).toLocaleString()}
                          </CardTitle>
                          {isFinalized ? (
                            <Badge
                              tone="success"
                              icon={<Lock className="h-3.5 w-3.5" aria-hidden="true" />}
                            >
                              Finalized &amp; Locked
                            </Badge>
                          ) : (
                            <Badge tone="warning">Draft</Badge>
                          )}
                          {visit.followUpDate ? (
                            <Badge
                              tone="info"
                              icon={<CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />}
                            >
                              Follow-up: {visit.followUpDate}
                            </Badge>
                          ) : null}
                        </div>
                        <CardDescription>
                          Dentist: {visit.dentistName ?? '—'}
                          {visit.assistantName ? ` · Assistant: ${visit.assistantName}` : ''}
                        </CardDescription>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => setPrintingVisit(visit)}
                        >
                          <Printer className="h-4 w-4" aria-hidden="true" />
                          Post-Op / Print
                        </Button>
                        {!isFinalized && canWrite ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => openEditVisit(visit)}
                          >
                            <Edit className="h-4 w-4" aria-hidden="true" />
                            Edit Draft
                          </Button>
                        ) : null}
                        {!isFinalized && canFinalize ? (
                          <Button size="sm" onClick={() => setFinalizeTarget(visit)}>
                            <Lock className="h-4 w-4" aria-hidden="true" />
                            Finalize &amp; Lock
                          </Button>
                        ) : null}
                        {isFinalized && canWrite ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => {
                              setAddendumText('');
                              setAddendumVisit(visit);
                            }}
                          >
                            <Plus className="h-4 w-4" aria-hidden="true" />
                            Add Addendum
                          </Button>
                        ) : null}
                      </div>
                    </CardHeader>

                    <CardContent className="space-y-3 text-sm">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {visit.chiefComplaint ? (
                          <div>
                            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-secondary)]">
                              Chief Complaint
                            </p>
                            <p className="text-[var(--color-text-primary)]">
                              {visit.chiefComplaint}
                            </p>
                          </div>
                        ) : null}
                        {visit.diagnosis ? (
                          <div>
                            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-secondary)]">
                              Diagnosis
                            </p>
                            <p className="text-[var(--color-text-primary)]">{visit.diagnosis}</p>
                          </div>
                        ) : null}
                      </div>

                      {visit.examFindings ? (
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-secondary)]">
                            Examination Findings
                          </p>
                          <p className="text-[var(--color-text-primary)] whitespace-pre-wrap">
                            {visit.examFindings}
                          </p>
                        </div>
                      ) : null}

                      {visit.clinicalNotes ? (
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-secondary)]">
                            Clinical Notes
                          </p>
                          <p className="text-[var(--color-text-primary)] whitespace-pre-wrap">
                            {visit.clinicalNotes}
                          </p>
                        </div>
                      ) : null}

                      {visit.vitals || visit.anesthesia ? (
                        <div className="flex flex-wrap gap-3 text-xs rounded-[var(--radius-control)] bg-[var(--color-surface-subtle)] p-2.5">
                          {visit.vitals?.bp ? <span>BP: {visit.vitals.bp}</span> : null}
                          {visit.vitals?.pulse ? (
                            <span>Pulse: {visit.vitals.pulse} bpm</span>
                          ) : null}
                          {visit.vitals?.tempC ? <span>Temp: {visit.vitals.tempC} °C</span> : null}
                          {visit.anesthesia && visit.anesthesia.type !== 'none' ? (
                            <span>
                              Anesthesia: {visit.anesthesia.type.replace(/_/g, ' ')}{' '}
                              {visit.anesthesia.dose ? `(${visit.anesthesia.dose})` : ''}{' '}
                              {visit.anesthesia.site ? `@ ${visit.anesthesia.site}` : ''}
                            </span>
                          ) : null}
                        </div>
                      ) : null}

                      {visit.procedures.length > 0 ? (
                        <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] overflow-hidden">
                          <div className="px-3 py-2 bg-[var(--color-surface-subtle)] flex items-center justify-between text-xs font-semibold">
                            <span>Procedures Performed</span>
                            <span className="tabular-nums">
                              Total: {formatMoney(totalMinor, currency)}
                            </span>
                          </div>
                          <ul className="divide-y divide-[var(--color-border)] text-xs">
                            {visit.procedures.map((proc) => (
                              <li
                                key={proc.id}
                                className="px-3 py-2 flex items-center justify-between gap-2"
                              >
                                <div>
                                  <span className="font-medium text-[var(--color-text-primary)]">
                                    {proc.procedureName}
                                  </span>{' '}
                                  {proc.toothCode ? (
                                    <span className="text-[var(--color-text-secondary)]">
                                      · Tooth{' '}
                                      {formatToothCode(
                                        proc.toothCode as FdiToothCode,
                                        numberingSystem,
                                      )}{' '}
                                      {proc.surface ? `(${proc.surface})` : ''}
                                    </span>
                                  ) : null}
                                  {proc.chartEntryId ? (
                                    <Badge tone="info" className="ml-2">
                                      Charted
                                    </Badge>
                                  ) : null}
                                </div>
                                <span className="font-semibold tabular-nums">
                                  {formatMoney(proc.lineTotal, currency)}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : null}

                      {visit.postOpInstructions ? (
                        <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] p-2.5 text-xs">
                          <span className="font-semibold">Post-Op Instructions: </span>
                          <span>{visit.postOpInstructions}</span>
                        </div>
                      ) : null}

                      {visit.addendums.length > 0 ? (
                        <div className="space-y-1.5 pt-2 border-t border-[var(--color-border)]">
                          <p className="text-xs font-semibold text-[var(--color-text-secondary)]">
                            Medico-Legal Addendums (Append-Only)
                          </p>
                          {visit.addendums.map((add) => (
                            <div
                              key={add.id}
                              className="rounded-[var(--radius-control)] bg-[var(--color-surface-subtle)] px-3 py-2 text-xs"
                            >
                              <p className="text-[var(--color-text-primary)]">{add.content}</p>
                              <p className="text-[11px] text-[var(--color-text-secondary)] mt-0.5">
                                {add.authorName ?? 'Clinician'} ·{' '}
                                {new Date(add.createdAt).toLocaleString()}
                              </p>
                            </div>
                          ))}
                        </div>
                      ) : null}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Visit Form Sheet */}
      <ResponsiveSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        title={editingVisit ? 'Edit Draft Visit Note' : `New Visit Note · ${patientName}`}
        description="Pick a template so you never start from a blank page, log procedures to the dental chart, and record post-op advice."
      >
        <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
          {formError ? <AlertBanner tone="danger">{formError}</AlertBanner> : null}

          <div className="space-y-1.5">
            <p className="text-xs font-medium text-[var(--color-text-secondary)]">
              Quick Clinical Note Templates
            </p>
            <div className="flex flex-wrap gap-1.5">
              {CLINICAL_NOTE_TEMPLATES.map((tpl) => (
                <Button
                  key={tpl.id}
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => applyTemplate(tpl)}
                >
                  {tpl.name}
                </Button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {!editingVisit ? (
              <FormField label="Linked Appointment" id="visit-appt">
                <select
                  id="visit-appt"
                  value={appointmentId}
                  onChange={(e) => setAppointmentId(e.target.value)}
                  className="w-full min-h-[44px] rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-bg)] px-3 text-sm"
                >
                  <option value="">Walk-in / Standalone visit</option>
                  {appointments
                    .filter((a) => !a.visitId && a.status !== 'cancelled')
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {new Date(a.startsAt).toLocaleString([], {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        — {a.title ?? a.procedureName ?? 'Visit'}
                      </option>
                    ))}
                </select>
              </FormField>
            ) : null}

            <FormField label="Dentist" id="visit-dentist">
              <select
                id="visit-dentist"
                value={dentistId}
                onChange={(e) => setDentistId(e.target.value)}
                className="w-full min-h-[44px] rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-bg)] px-3 text-sm"
              >
                <option value="">Select dentist</option>
                {practitioners
                  .filter((p) => p.role === 'dentist' || p.role === 'owner')
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            </FormField>

            <FormField label="Assistant" id="visit-assistant">
              <select
                id="visit-assistant"
                value={assistantId}
                onChange={(e) => setAssistantId(e.target.value)}
                className="w-full min-h-[44px] rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-bg)] px-3 text-sm"
              >
                <option value="">No assistant</option>
                {practitioners
                  .filter((p) => p.role === 'assistant' || p.role === 'dentist')
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label="Chief Complaint" id="visit-cc">
              <Input
                id="visit-cc"
                value={chiefComplaint}
                onChange={(e) => setChiefComplaint(e.target.value)}
                placeholder="Reason patient came today…"
              />
            </FormField>
            <FormField label="Diagnosis" id="visit-dx">
              <Input
                id="visit-dx"
                value={diagnosis}
                onChange={(e) => setDiagnosis(e.target.value)}
                placeholder="e.g. Reversible pulpitis, Tooth 36"
              />
            </FormField>
          </div>

          <FormField label="Examination Findings" id="visit-exam">
            <textarea
              id="visit-exam"
              rows={2}
              value={examFindings}
              onChange={(e) => setExamFindings(e.target.value)}
              className="w-full rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 text-sm"
            />
          </FormField>

          <FormField label="Clinical Notes / Procedure Details" id="visit-notes">
            <textarea
              id="visit-notes"
              rows={3}
              value={clinicalNotes}
              onChange={(e) => setClinicalNotes(e.target.value)}
              className="w-full rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 text-sm"
            />
          </FormField>

          {/* Vitals & Anesthesia */}
          <div className="grid grid-cols-3 gap-2">
            <FormField label="BP (mmHg)" id="visit-bp">
              <Input
                id="visit-bp"
                placeholder="120/80"
                value={bp}
                onChange={(e) => setBp(e.target.value)}
              />
            </FormField>
            <FormField label="Pulse (bpm)" id="visit-pulse">
              <Input
                id="visit-pulse"
                type="number"
                value={pulse}
                onChange={(e) => setPulse(e.target.value)}
              />
            </FormField>
            <FormField label="Temp (°C)" id="visit-temp">
              <Input
                id="visit-temp"
                type="number"
                step="0.1"
                value={tempC}
                onChange={(e) => setTempC(e.target.value)}
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <FormField label="Anesthesia Type" id="visit-la">
              <select
                id="visit-la"
                value={anesthesiaType}
                onChange={(e) => setAnesthesiaType(e.target.value as AnesthesiaType)}
                className="w-full min-h-[44px] rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-bg)] px-3 text-sm"
              >
                {ANESTHESIA_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t.replace(/_/g, ' ')}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Dose" id="visit-la-dose">
              <Input
                id="visit-la-dose"
                placeholder="1.8 mL"
                value={anesthesiaDose}
                onChange={(e) => setAnesthesiaDose(e.target.value)}
              />
            </FormField>
            <FormField label="Site" id="visit-la-site">
              <Input
                id="visit-la-site"
                placeholder="Left IANB / Infiltration"
                value={anesthesiaSite}
                onChange={(e) => setAnesthesiaSite(e.target.value)}
              />
            </FormField>
          </div>

          {/* Procedures Performed */}
          <div className="space-y-2 rounded-[var(--radius-control)] border border-[var(--color-border)] p-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">Procedures Performed</span>
              <Button type="button" size="sm" variant="secondary" onClick={addDraftProcedure}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add Procedure
              </Button>
            </div>
            {draftProcs.length === 0 ? (
              <p className="text-xs text-[var(--color-text-secondary)]">
                Add procedures performed during this visit to sync chart entries and treatment plan
                items.
              </p>
            ) : (
              <div className="space-y-3">
                {draftProcs.map((row, idx) => (
                  <div
                    key={row.key}
                    className="rounded-[var(--radius-control)] border border-[var(--color-border)] p-2.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <select
                        aria-label={`Procedure ${idx + 1}`}
                        value={row.procedureId}
                        onChange={(e) => {
                          const selected = procedures.find((p) => p.id === e.target.value);
                          setDraftProcs((prev) =>
                            prev.map((item) =>
                              item.key === row.key
                                ? {
                                    ...item,
                                    procedureId: selected?.id ?? '',
                                    procedureCode: selected?.code ?? '',
                                    procedureName: selected?.name ?? item.procedureName,
                                    unitPriceInput: selected
                                      ? formatMinorForInput(selected.defaultPrice)
                                      : item.unitPriceInput,
                                  }
                                : item,
                            ),
                          );
                        }}
                        className="flex-1 min-h-[40px] rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-bg)] px-2.5 text-sm"
                      >
                        <option value="">Custom procedure</option>
                        {procedures
                          .filter((p) => p.isActive)
                          .map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.code} — {p.name}
                            </option>
                          ))}
                      </select>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        aria-label="Remove procedure"
                        onClick={() =>
                          setDraftProcs((prev) => prev.filter((item) => item.key !== row.key))
                        }
                      >
                        <Trash2 className="h-4 w-4 text-[var(--color-danger)]" aria-hidden="true" />
                      </Button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <select
                        aria-label="Tooth"
                        value={row.toothCode}
                        onChange={(e) =>
                          setDraftProcs((prev) =>
                            prev.map((item) =>
                              item.key === row.key ? { ...item, toothCode: e.target.value } : item,
                            ),
                          )
                        }
                        className="min-h-[38px] rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-bg)] px-2 text-xs"
                      >
                        <option value="">General / No tooth</option>
                        {ALL_FDI_TEETH.map((t) => (
                          <option key={t} value={t}>
                            Tooth {formatToothCode(t, numberingSystem)}
                          </option>
                        ))}
                      </select>

                      <select
                        aria-label="Surface"
                        value={row.surface}
                        disabled={!row.toothCode}
                        onChange={(e) =>
                          setDraftProcs((prev) =>
                            prev.map((item) =>
                              item.key === row.key
                                ? { ...item, surface: e.target.value as ToothSurface }
                                : item,
                            ),
                          )
                        }
                        className="min-h-[38px] rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-bg)] px-2 text-xs disabled:opacity-50"
                      >
                        {TOOTH_SURFACES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>

                      <Input
                        aria-label="Fee"
                        value={row.unitPriceInput}
                        onChange={(e) =>
                          setDraftProcs((prev) =>
                            prev.map((item) =>
                              item.key === row.key
                                ? { ...item, unitPriceInput: e.target.value }
                                : item,
                            ),
                          )
                        }
                        placeholder="Fee"
                      />

                      {pendingPlanItems.length > 0 ? (
                        <select
                          aria-label="Link treatment plan item"
                          value={row.treatmentPlanItemId}
                          onChange={(e) =>
                            setDraftProcs((prev) =>
                              prev.map((item) =>
                                item.key === row.key
                                  ? { ...item, treatmentPlanItemId: e.target.value }
                                  : item,
                              ),
                            )
                          }
                          className="min-h-[38px] rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-bg)] px-2 text-xs"
                        >
                          <option value="">No plan link</option>
                          {pendingPlanItems.map((pi) => (
                            <option key={pi.id} value={pi.id}>
                              Plan: {pi.procedureName}
                              {pi.toothCode ? ` (${pi.toothCode})` : ''}
                            </option>
                          ))}
                        </select>
                      ) : null}
                    </div>

                    {row.toothCode ? (
                      <label className="flex items-center gap-2 text-xs text-[var(--color-text-secondary)]">
                        <input
                          type="checkbox"
                          checked={row.recordInChart}
                          onChange={(e) =>
                            setDraftProcs((prev) =>
                              prev.map((item) =>
                                item.key === row.key
                                  ? { ...item, recordInChart: e.target.checked }
                                  : item,
                              ),
                            )
                          }
                        />
                        <span>Record completed procedure on Dental Chart</span>
                      </label>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </div>

          <FormField label="Post-Operative Instructions" id="visit-postop">
            <textarea
              id="visit-postop"
              rows={2}
              value={postOpInstructions}
              onChange={(e) => setPostOpInstructions(e.target.value)}
              className="w-full rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 text-sm"
            />
          </FormField>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-[var(--color-text-secondary)]">
                Follow-up quick set:
              </span>
              {[
                { label: '7 days', days: 7 },
                { label: '14 days', days: 14 },
                { label: '1 month', days: 30 },
                { label: '6 months', days: 180 },
              ].map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => setFollowUpDate(addDaysToYmd(chip.days))}
                  className="px-2.5 py-1 rounded-full text-xs border border-[var(--color-border)] hover:bg-[var(--color-surface-subtle)]"
                >
                  +{chip.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FormField label="Follow-up Date" id="visit-followup-date">
                <Input
                  id="visit-followup-date"
                  type="date"
                  value={followUpDate}
                  onChange={(e) => setFollowUpDate(e.target.value)}
                />
              </FormField>
              <FormField label="Follow-up Reason" id="visit-followup-notes">
                <Input
                  id="visit-followup-notes"
                  placeholder="Suture removal, check sensitivity…"
                  value={followUpNotes}
                  onChange={(e) => setFollowUpNotes(e.target.value)}
                />
              </FormField>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setSheetOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              {editingVisit ? 'Save Draft Changes' : 'Save Visit Note'}
            </Button>
          </div>
        </form>
      </ResponsiveSheet>

      {/* Finalize Medico-Legal Confirmation */}
      <ResponsiveSheet
        open={Boolean(finalizeTarget)}
        onOpenChange={(open) => {
          if (!open) setFinalizeTarget(null);
        }}
        desktopMode="dialog"
        title="Finalize and lock this visit note?"
        description="Once finalized, the visit record cannot be edited. Any later corrections are appended as signed addendums, and linked appointments are marked completed."
      >
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setFinalizeTarget(null)}>
            Keep as Draft
          </Button>
          <Button loading={finalizing} onClick={() => void handleFinalize()}>
            <Lock className="h-4 w-4" aria-hidden="true" />
            Finalize &amp; Lock
          </Button>
        </div>
      </ResponsiveSheet>

      {/* Append Addendum Dialog */}
      <ResponsiveSheet
        open={Boolean(addendumVisit)}
        onOpenChange={(open) => {
          if (!open) setAddendumVisit(null);
        }}
        desktopMode="dialog"
        title="Add Clinical Addendum"
        description="Appends a timestamped follow-up note while preserving the finalized original record."
      >
        <form onSubmit={(e) => void handleAddAddendum(e)} className="space-y-4">
          <FormField label="Addendum Note" id="visit-addendum-text">
            <textarea
              id="visit-addendum-text"
              rows={3}
              required
              value={addendumText}
              onChange={(e) => setAddendumText(e.target.value)}
              placeholder="Patient reported improved comfort on phone follow-up…"
              className="w-full rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 text-sm"
            />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setAddendumVisit(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={savingAddendum}>
              Append Addendum
            </Button>
          </div>
        </form>
      </ResponsiveSheet>

      {/* Printable Visit & Post-Op Sheet */}
      <ResponsiveSheet
        open={Boolean(printingVisit)}
        onOpenChange={(open) => {
          if (!open) setPrintingVisit(null);
        }}
        desktopMode="dialog"
        title={`Visit & Post-Op Summary · ${patientName}`}
        description={printingVisit ? new Date(printingVisit.visitDate).toLocaleString() : ''}
      >
        {printingVisit ? (
          <div className="space-y-4 text-sm">
            {printingVisit.diagnosis ? (
              <div>
                <p className="font-semibold">Diagnosis</p>
                <p>{printingVisit.diagnosis}</p>
              </div>
            ) : null}
            {printingVisit.procedures.length > 0 ? (
              <div>
                <p className="font-semibold mb-1">Care Provided</p>
                <ul className="list-disc pl-4 space-y-0.5">
                  {printingVisit.procedures.map((p) => (
                    <li key={p.id}>
                      {p.procedureName}
                      {p.toothCode
                        ? ` (Tooth ${formatToothCode(p.toothCode as FdiToothCode, numberingSystem)})`
                        : ''}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            <div>
              <p className="font-semibold mb-1">Post-Operative Advice</p>
              <p className="whitespace-pre-wrap text-[var(--color-text-secondary)]">
                {printingVisit.postOpInstructions ??
                  'Resume gentle brushing tonight and call the clinic if discomfort persists.'}
              </p>
            </div>
            {printingVisit.followUpDate ? (
              <AlertBanner tone="info">
                Recommended follow-up visit: <strong>{printingVisit.followUpDate}</strong>
                {printingVisit.followUpNotes ? ` — ${printingVisit.followUpNotes}` : ''}
              </AlertBanner>
            ) : null}
            <div className="flex justify-end gap-2 pt-2 print:hidden">
              <Button variant="secondary" onClick={() => setPrintingVisit(null)}>
                Close
              </Button>
              <Button onClick={() => window.print()}>
                <Printer className="h-4 w-4" aria-hidden="true" />
                Print Instructions
              </Button>
            </div>
          </div>
        ) : null}
      </ResponsiveSheet>
    </div>
  );
}
