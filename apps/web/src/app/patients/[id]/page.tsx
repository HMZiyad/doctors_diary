'use client';

import * as React from 'react';
import type {
  AppointmentRecord,
  MedicalHistoryRecord,
  PatientDetail,
  PractitionerSummary,
  PrescriptionRecord,
  ProcedureCatalogItem,
  TreatmentPlanItemRecord,
} from '@dental-crm/shared';
import { DEFAULT_CHAIRS, formatMoney } from '@dental-crm/shared';
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  NoPermissionState,
  ResponsiveSheet,
  SkeletonCard,
  cn,
  useToast,
} from '@dental-crm/ui';
import {
  Archive,
  ArrowLeft,
  CalendarPlus,
  ClipboardList,
  CreditCard,
  Download,
  Edit,
  FileImage,
  FileSignature,
  FileText,
  HeartPulse,
  Phone,
  Pill,
  RotateCcw,
  Sparkles,
  User,
} from 'lucide-react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import {
  AppointmentFormSheet,
  type AppointmentPrefill,
} from '@/components/calendar/appointment-form-sheet';
import { AppointmentStatusBadge } from '@/components/calendar/calendar-status';
import { ConsentsTab } from '@/components/patients/consents-tab';
import { DentalChartTab } from '@/components/patients/dental-chart-tab';
import { FilesTab } from '@/components/patients/files-tab';
import { MedicalHistoryTab } from '@/components/patients/medical-history-tab';
import { PatientBillingTab } from '@/components/patients/patient-billing-tab';
import { PatientFormSheet } from '@/components/patients/patient-form-sheet';
import { PrescriptionComposerSheet } from '@/components/patients/prescription-composer-sheet';
import { PrescriptionPrintSheet } from '@/components/patients/prescription-print-sheet';
import { PrescriptionsTab } from '@/components/patients/prescriptions-tab';
import { TreatmentPlansTab } from '@/components/patients/treatment-plans-tab';
import { VisitsTab } from '@/components/patients/visits-tab';
import { appointmentsApi, billingApi, patientsApi, proceduresApi, usersApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';

type PatientTabId =
  | 'overview'
  | 'chart'
  | 'plans'
  | 'visits'
  | 'prescriptions'
  | 'billing'
  | 'medical'
  | 'consents'
  | 'files';

function formatAge(dob: string | null): string | null {
  if (!dob) return null;
  const birth = new Date(`${dob}T00:00:00Z`);
  if (Number.isNaN(birth.getTime())) return null;
  const now = new Date();
  let age = now.getUTCFullYear() - birth.getUTCFullYear();
  const m = now.getUTCMonth() - birth.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < birth.getUTCDate())) {
    age--;
  }
  return age >= 0 ? `${age} yrs` : null;
}

function PatientDetailInner() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const patientId = params.id;
  const { can, clinic } = useAuth();
  const { toast } = useToast();

  const canRead = can('patients:read');
  const canWrite = can('patients:write');
  const canArchive = can('patients:archive');
  const canReadChart = can('chart:read');
  const canWriteChart = can('chart:write');
  const canReadPlans = can('treatment_plans:read');
  const canWritePlans = can('treatment_plans:write');
  const canReadAppts = can('appointments:read');
  const canWriteAppts = can('appointments:write');
  const canReadVisits = can('clinical_notes:read');
  const canWriteVisits = can('clinical_notes:write');
  const canFinalizeVisits = can('clinical_notes:finalize');
  const canReadBilling = can('billing:read');
  const canWriteBilling = can('billing:write');
  const canVoidBilling = can('billing:void');
  const canEditPrices = can('billing:edit_prices');

  const initialTabParam = searchParams.get('tab');
  const initialWriteParam = searchParams.get('write') === '1';
  const initialAppointmentId = searchParams.get('appointmentId');

  const [patient, setPatient] = React.useState<PatientDetail | null>(null);
  const [patientAppts, setPatientAppts] = React.useState<AppointmentRecord[]>([]);
  const [patientBalanceDue, setPatientBalanceDue] = React.useState<number | null>(null);
  const [practitioners, setPractitioners] = React.useState<PractitionerSummary[]>([]);
  const [procedures, setProcedures] = React.useState<ProcedureCatalogItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [activeTab, setActiveTab] = React.useState<PatientTabId>('overview');

  const [editOpen, setEditOpen] = React.useState(false);
  const [archiveConfirmOpen, setArchiveConfirmOpen] = React.useState(false);
  const [archiving, setArchiving] = React.useState(false);
  const [bookOpen, setBookOpen] = React.useState(false);
  const [bookPrefill, setBookPrefill] = React.useState<AppointmentPrefill | undefined>(undefined);
  const [quickRxOpen, setQuickRxOpen] = React.useState(false);
  const [quickPrintRx, setQuickPrintRx] = React.useState<PrescriptionRecord | null>(null);
  const [quickAutoPrint, setQuickAutoPrint] = React.useState(false);
  const [rxRefreshKey, setRxRefreshKey] = React.useState(0);
  const [autoOpenRxWrite, setAutoOpenRxWrite] = React.useState(false);

  React.useEffect(() => {
    if (initialTabParam === 'visits' && canReadVisits) {
      setActiveTab('visits');
    } else if (initialTabParam === 'prescriptions' && canReadVisits) {
      setActiveTab('prescriptions');
      if (initialWriteParam && canWriteVisits) {
        setAutoOpenRxWrite(true);
      }
    } else if (initialTabParam === 'chart' && canReadChart) {
      setActiveTab('chart');
    } else if (initialTabParam === 'plans' && canReadPlans) {
      setActiveTab('plans');
    } else if (initialTabParam === 'billing' && canReadBilling) {
      setActiveTab('billing');
    }
  }, [
    initialTabParam,
    initialWriteParam,
    canReadVisits,
    canWriteVisits,
    canReadChart,
    canReadPlans,
    canReadBilling,
  ]);

  const loadPatient = React.useCallback(async () => {
    if (!canRead || !patientId) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const [detail, appts, invList, staff, procs] = await Promise.all([
        patientsApi.get(patientId),
        canReadAppts ? appointmentsApi.list({ patientId }).catch(() => []) : Promise.resolve([]),
        canReadBilling
          ? billingApi.listPatientInvoices(patientId).catch(() => [])
          : Promise.resolve([]),
        canWriteAppts ? usersApi.listPractitioners().catch(() => []) : Promise.resolve([]),
        canWriteAppts ? proceduresApi.list().catch(() => []) : Promise.resolve([]),
      ]);
      setPatient(detail);
      setPatientAppts(appts);
      if (canReadBilling) {
        const due = invList.reduce(
          (sum, inv) =>
            inv.status === 'issued' || inv.status === 'partially_paid' ? sum + inv.balanceDue : sum,
          0,
        );
        setPatientBalanceDue(due);
      }
      setPractitioners(staff);
      setProcedures(procs);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load patient.');
    } finally {
      setLoading(false);
    }
  }, [canRead, canReadAppts, canReadBilling, canWriteAppts, patientId]);

  React.useEffect(() => {
    void loadPatient();
  }, [loadPatient]);

  if (!canRead) {
    return <NoPermissionState area="patient records" />;
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  if (errorMsg || !patient) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" asChild>
          <Link href="/patients">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Patients
          </Link>
        </Button>
        <AlertBanner tone="danger">{errorMsg ?? 'Patient not found.'}</AlertBanner>
      </div>
    );
  }

  const handleMedicalSaved = (record: MedicalHistoryRecord) => {
    setPatient((prev) =>
      prev
        ? {
            ...prev,
            allergies: record.allergies,
            physicianConsultRequired: record.physicianConsultRequired,
          }
        : prev,
    );
  };

  const handleExport = async () => {
    try {
      const data = await patientsApi.exportPatient(patient.id);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${patient.chartNumber}-${patient.name.toLowerCase().replace(/\s+/g, '-')}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      toast({ title: 'Patient record exported', tone: 'success' });
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : 'Unable to export patient data',
        tone: 'danger',
      });
    }
  };

  const handleArchiveToggle = async () => {
    setArchiving(true);
    try {
      const updated = patient.deletedAt
        ? await patientsApi.restore(patient.id)
        : await patientsApi.archive(patient.id);
      setPatient(updated);
      setArchiveConfirmOpen(false);
      toast({
        title: updated.deletedAt ? `${updated.name} archived` : `${updated.name} restored`,
      });
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : 'Action failed',
        tone: 'danger',
      });
    } finally {
      setArchiving(false);
    }
  };

  const age = formatAge(patient.dob);

  const openBookForPatient = (planItem?: TreatmentPlanItemRecord) => {
    setBookPrefill({
      patient: { id: patient.id, name: patient.name, chartNumber: patient.chartNumber },
      procedureId: planItem?.procedureId ?? undefined,
      title: planItem?.procedureName ?? undefined,
      treatmentPlanItemId: planItem?.id ?? undefined,
    });
    setBookOpen(true);
  };

  const tabs: Array<{
    id: PatientTabId;
    label: string;
    icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
    visible: boolean;
  }> = [
    { id: 'overview', label: 'Overview', icon: User, visible: true },
    { id: 'chart', label: 'Dental Chart', icon: Sparkles, visible: canReadChart },
    { id: 'plans', label: 'Treatment Plans', icon: ClipboardList, visible: canReadPlans },
    { id: 'visits', label: 'Visits & Notes', icon: FileText, visible: canReadVisits },
    { id: 'prescriptions', label: 'Prescriptions', icon: Pill, visible: canReadVisits },
    { id: 'billing', label: 'Billing', icon: CreditCard, visible: canReadBilling },
    { id: 'medical', label: 'Medical History', icon: HeartPulse, visible: true },
    { id: 'consents', label: 'Consents', icon: FileSignature, visible: true },
    { id: 'files', label: 'Files & X-Rays', icon: FileImage, visible: true },
  ];

  return (
    <div className="space-y-6">
      {/* Sticky Patient Header Banner */}
      <div className="sticky top-16 z-20 -mx-4 md:-mx-6 lg:-mx-8 px-4 md:px-6 lg:px-8 py-3 bg-[var(--color-bg)]/95 backdrop-blur border-b border-[var(--color-border)] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Button variant="ghost" size="icon" asChild aria-label="Back to patients">
              <Link href="/patients">
                <ArrowLeft className="h-5 w-5" aria-hidden="true" />
              </Link>
            </Button>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl md:text-2xl font-semibold text-[var(--color-text-primary)] truncate">
                  {patient.name}
                </h1>
                <Badge tone="neutral">{patient.chartNumber}</Badge>
                {patientBalanceDue !== null && patientBalanceDue > 0 ? (
                  <button type="button" onClick={() => setActiveTab('billing')}>
                    <Badge
                      tone="warning"
                      icon={<CreditCard className="h-3.5 w-3.5" aria-hidden="true" />}
                    >
                      Due: {formatMoney(patientBalanceDue, clinic?.currency ?? 'BDT')}
                    </Badge>
                  </button>
                ) : null}
                {patient.deletedAt ? <Badge tone="danger">Archived</Badge> : null}
              </div>
              <p className="text-xs md:text-sm text-[var(--color-text-secondary)]">
                {[age, patient.sex?.replace(/_/g, ' '), patient.phone].filter(Boolean).join(' · ')}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canWriteVisits ? (
              <Button size="sm" variant="secondary" onClick={() => setQuickRxOpen(true)}>
                <Pill className="h-4 w-4" aria-hidden="true" />
                Prescribe
              </Button>
            ) : null}
            {canWriteAppts ? (
              <Button size="sm" onClick={() => openBookForPatient()}>
                <CalendarPlus className="h-4 w-4" aria-hidden="true" />
                Book Appointment
              </Button>
            ) : null}
            <Button variant="secondary" size="sm" asChild>
              <a href={`tel:${patient.phone}`}>
                <Phone className="h-4 w-4" aria-hidden="true" />
                Call
              </a>
            </Button>
            {canWrite ? (
              <Button variant="secondary" size="sm" onClick={() => setEditOpen(true)}>
                <Edit className="h-4 w-4" aria-hidden="true" />
                Edit
              </Button>
            ) : null}
            <Button variant="secondary" size="sm" onClick={() => void handleExport()}>
              <Download className="h-4 w-4" aria-hidden="true" />
              Export
            </Button>
            {canArchive ? (
              <Button
                variant={patient.deletedAt ? 'secondary' : 'ghost'}
                size="sm"
                onClick={() => setArchiveConfirmOpen(true)}
              >
                {patient.deletedAt ? (
                  <>
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    Restore
                  </>
                ) : (
                  <>
                    <Archive className="h-4 w-4" aria-hidden="true" />
                    Archive
                  </>
                )}
              </Button>
            ) : null}
          </div>
        </div>

        {/* Unmissable medical alerts (never hidden on any screen or tab) */}
        {patient.allergies.length > 0 ? (
          <AlertBanner tone="danger" title="Medical Allergy Alert">
            Allergies: <strong>{patient.allergies.join(', ')}</strong>
          </AlertBanner>
        ) : null}
        {patient.physicianConsultRequired ? (
          <AlertBanner tone="warning" title="Physician Consultation Required">
            Verify medical clearance before performing invasive procedures.
          </AlertBanner>
        ) : null}
      </div>

      {/* Horizontal scrollable tabs */}
      <div
        role="tablist"
        aria-label="Patient sections"
        className="flex items-center gap-2 overflow-x-auto pb-1 border-b border-[var(--color-border)]"
      >
        {tabs
          .filter((t) => t.visible)
          .map((tab) => {
            const Icon = tab.icon;
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={selected}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'min-h-[44px] px-3.5 rounded-t-[var(--radius-control)] inline-flex items-center gap-2 text-sm font-medium whitespace-nowrap border-b-2 transition-colors',
                  'focus-visible:outline-2 focus-visible:outline-[var(--color-focus-ring)]',
                  selected
                    ? 'border-[var(--color-primary)] text-[var(--color-primary-dark)] dark:text-[var(--color-primary)] bg-[var(--color-primary-soft)]/50'
                    : 'border-transparent text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-subtle)]',
                )}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden={true} />
                <span>{tab.label}</span>
              </button>
            );
          })}
      </div>

      {/* Tab Content */}
      {activeTab === 'overview' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Demographics &amp; Contact</CardTitle>
              <CardDescription>Chart ID {patient.chartNumber}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div>
                <span className="text-[var(--color-text-secondary)]">Phone: </span>
                <span className="font-medium tabular-nums">{patient.phone}</span>
              </div>
              <div>
                <span className="text-[var(--color-text-secondary)]">Email: </span>
                <span>{patient.email ?? '—'}</span>
              </div>
              <div>
                <span className="text-[var(--color-text-secondary)]">Date of birth: </span>
                <span>{patient.dob ?? '—'}</span>
              </div>
              <div>
                <span className="text-[var(--color-text-secondary)]">Address: </span>
                <span>{patient.address ?? '—'}</span>
              </div>
              <div>
                <span className="text-[var(--color-text-secondary)]">Occupation: </span>
                <span>{patient.occupation ?? '—'}</span>
              </div>
              <div>
                <span className="text-[var(--color-text-secondary)]">Referral: </span>
                <span className="capitalize">
                  {patient.referralSource ? patient.referralSource.replace(/_/g, ' ') : '—'}
                </span>
              </div>
              {patient.tags.length > 0 ? (
                <div className="flex flex-wrap gap-1.5 pt-2">
                  {patient.tags.map((tag) => (
                    <Badge key={tag} tone="info">
                      {tag}
                    </Badge>
                  ))}
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Emergency &amp; Guardian</CardTitle>
              <CardDescription>Primary contacts for urgent situations</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div>
                <p className="font-medium text-[var(--color-text-primary)]">Emergency contact</p>
                {patient.emergencyContact ? (
                  <p className="text-[var(--color-text-secondary)]">
                    {patient.emergencyContact.name}
                    {patient.emergencyContact.relationship
                      ? ` (${patient.emergencyContact.relationship})`
                      : ''}{' '}
                    · {patient.emergencyContact.phone}
                  </p>
                ) : (
                  <p className="text-[var(--color-text-secondary)]">Not recorded</p>
                )}
              </div>
              <div>
                <p className="font-medium text-[var(--color-text-primary)]">Guardian (minors)</p>
                {patient.guardianName || patient.guardianPhone ? (
                  <p className="text-[var(--color-text-secondary)]">
                    {patient.guardianName ?? '—'} · {patient.guardianPhone ?? '—'}
                  </p>
                ) : (
                  <p className="text-[var(--color-text-secondary)]">Not applicable</p>
                )}
              </div>
              {patient.notes ? (
                <div>
                  <p className="font-medium text-[var(--color-text-primary)]">Reception notes</p>
                  <p className="text-[var(--color-text-secondary)]">{patient.notes}</p>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card className="md:col-span-2 lg:col-span-1">
            <CardHeader>
              <CardTitle>Clinical Modules</CardTitle>
              <CardDescription>Quick actions &amp; upcoming phases</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {canReadChart ? (
                <Button
                  variant="secondary"
                  className="w-full justify-start"
                  onClick={() => setActiveTab('chart')}
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  Open Dental Chart
                </Button>
              ) : null}
              {canReadPlans ? (
                <Button
                  variant="secondary"
                  className="w-full justify-start"
                  onClick={() => setActiveTab('plans')}
                >
                  <ClipboardList className="h-4 w-4" aria-hidden="true" />
                  View Treatment Plans
                </Button>
              ) : null}
              <Button
                variant="secondary"
                className="w-full justify-start"
                onClick={() => setActiveTab('medical')}
              >
                <HeartPulse className="h-4 w-4" aria-hidden="true" />
                Review Medical History
              </Button>
              <Button
                variant="secondary"
                className="w-full justify-start"
                onClick={() => setActiveTab('consents')}
              >
                <FileSignature className="h-4 w-4" aria-hidden="true" />
                Capture Digital Consent
              </Button>
              <Button
                variant="secondary"
                className="w-full justify-start"
                onClick={() => setActiveTab('files')}
              >
                <FileImage className="h-4 w-4" aria-hidden="true" />
                Upload X-Rays &amp; Photos
              </Button>
              {canReadVisits ? (
                <Button
                  variant="secondary"
                  className="w-full justify-start"
                  onClick={() => setActiveTab('visits')}
                >
                  <FileText className="h-4 w-4" aria-hidden="true" />
                  Open Visits &amp; Notes
                </Button>
              ) : null}
              {canReadVisits ? (
                <Button
                  variant="secondary"
                  className="w-full justify-start"
                  onClick={() => {
                    setActiveTab('prescriptions');
                    if (canWriteVisits) setAutoOpenRxWrite(true);
                  }}
                >
                  <Pill className="h-4 w-4" aria-hidden="true" />
                  {canWriteVisits ? 'Write & Print Prescription' : 'View Prescriptions'}
                </Button>
              ) : null}
              {canReadAppts ? (
                <div className="pt-2 border-t border-[var(--color-border)] space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-secondary)]">
                    Appointments ({patientAppts.length})
                  </p>
                  {patientAppts.length === 0 ? (
                    <p className="text-xs text-[var(--color-text-secondary)]">
                      No appointments booked yet.
                    </p>
                  ) : (
                    <ul className="space-y-1.5 text-xs">
                      {patientAppts.slice(0, 3).map((appt) => (
                        <li
                          key={appt.id}
                          className="flex items-center justify-between gap-2 rounded-[var(--radius-control)] border border-[var(--color-border)] px-2.5 py-2"
                        >
                          <div className="min-w-0">
                            <p className="font-medium truncate">
                              {new Date(appt.startsAt).toLocaleString([], {
                                month: 'short',
                                day: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </p>
                            <p className="text-[var(--color-text-secondary)] truncate">
                              {appt.title ?? appt.procedureName ?? 'Consultation'}
                            </p>
                          </div>
                          <AppointmentStatusBadge status={appt.status} />
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : null}
              {canReadBilling ? (
                <Button
                  variant="secondary"
                  className="w-full justify-between"
                  onClick={() => setActiveTab('billing')}
                >
                  <span className="inline-flex items-center gap-2">
                    <CreditCard className="h-4 w-4" aria-hidden="true" />
                    <span>Invoices &amp; Payments</span>
                  </span>
                  {patientBalanceDue !== null ? (
                    <span className="text-xs font-semibold tabular-nums">
                      Due: {formatMoney(patientBalanceDue, clinic?.currency ?? 'BDT')}
                    </span>
                  ) : null}
                </Button>
              ) : null}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {activeTab === 'chart' && canReadChart ? (
        <DentalChartTab
          patientId={patient.id}
          defaultNumberingSystem={clinic?.toothNumberingSystem ?? 'FDI'}
          canWrite={canWriteChart}
        />
      ) : null}

      {activeTab === 'plans' && canReadPlans ? (
        <TreatmentPlansTab
          patientId={patient.id}
          patientName={patient.name}
          currency={clinic?.currency ?? 'BDT'}
          numberingSystem={clinic?.toothNumberingSystem ?? 'FDI'}
          canWrite={canWritePlans}
          onScheduleItem={canWriteAppts ? openBookForPatient : undefined}
        />
      ) : null}

      {activeTab === 'visits' && canReadVisits ? (
        <VisitsTab
          patientId={patient.id}
          patientName={patient.name}
          currency={clinic?.currency ?? 'BDT'}
          numberingSystem={clinic?.toothNumberingSystem ?? 'FDI'}
          canWrite={canWriteVisits}
          canFinalize={canFinalizeVisits}
          initialAppointmentId={initialAppointmentId}
        />
      ) : null}

      {activeTab === 'prescriptions' && canReadVisits ? (
        <PrescriptionsTab
          patientId={patient.id}
          patientName={patient.name}
          patientChartNumber={patient.chartNumber}
          patientDob={patient.dob}
          patientSex={patient.sex}
          patientPhone={patient.phone}
          patientAllergies={patient.allergies}
          clinicName={clinic?.name ?? 'Dental Clinic'}
          clinicPhone={clinic?.phone}
          clinicAddress={clinic?.address}
          clinicLicense={clinic?.licenseNumber}
          canWrite={canWriteVisits}
          autoOpenWrite={autoOpenRxWrite}
          onAutoOpenHandled={() => setAutoOpenRxWrite(false)}
          refreshTrigger={rxRefreshKey}
        />
      ) : null}

      {activeTab === 'billing' && canReadBilling ? (
        <PatientBillingTab
          patientId={patient.id}
          patientName={patient.name}
          patientChartNumber={patient.chartNumber}
          clinicName={clinic?.name ?? 'Dental Clinic'}
          currency={clinic?.currency ?? 'BDT'}
          numberingSystem={clinic?.toothNumberingSystem ?? 'FDI'}
          canWrite={canWriteBilling}
          canVoid={canVoidBilling}
          canEditPrices={canEditPrices}
          onBalanceChanged={setPatientBalanceDue}
        />
      ) : null}

      {activeTab === 'medical' ? (
        <MedicalHistoryTab patientId={patient.id} canEdit={canWrite} onSaved={handleMedicalSaved} />
      ) : null}

      {activeTab === 'consents' ? (
        <ConsentsTab patientId={patient.id} patientName={patient.name} canEdit={canWrite} />
      ) : null}

      {activeTab === 'files' ? <FilesTab patientId={patient.id} canEdit={canWrite} /> : null}

      <PrescriptionComposerSheet
        open={quickRxOpen}
        onOpenChange={setQuickRxOpen}
        patient={{
          id: patient.id,
          name: patient.name,
          chartNumber: patient.chartNumber,
          dob: patient.dob,
          sex: patient.sex,
          phone: patient.phone,
          allergies: patient.allergies,
        }}
        onSaved={(created, meta) => {
          setRxRefreshKey((k) => k + 1);
          if (meta.printAfterSave) {
            setQuickAutoPrint(true);
            setQuickPrintRx(created);
          }
        }}
      />

      <PrescriptionPrintSheet
        rx={quickPrintRx}
        autoPrint={quickAutoPrint}
        onClose={() => {
          setQuickPrintRx(null);
          setQuickAutoPrint(false);
        }}
        patientName={patient.name}
        patientChartNumber={patient.chartNumber}
        patientDob={patient.dob}
        patientSex={patient.sex}
        patientPhone={patient.phone}
        patientAllergies={patient.allergies}
        clinicName={clinic?.name ?? 'Dental Clinic'}
        clinicPhone={clinic?.phone}
        clinicAddress={clinic?.address}
        clinicLicense={clinic?.licenseNumber}
      />

      <PatientFormSheet
        open={editOpen}
        onOpenChange={setEditOpen}
        initialPatient={patient}
        onSaved={setPatient}
      />

      <ResponsiveSheet
        open={archiveConfirmOpen}
        onOpenChange={setArchiveConfirmOpen}
        desktopMode="dialog"
        title={patient.deletedAt ? `Restore ${patient.name}?` : `Archive ${patient.name}?`}
        description={
          patient.deletedAt
            ? 'The patient record will return to the active directory.'
            : 'Archived patients are hidden from active search, while clinical history, consents, and files are preserved.'
        }
      >
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setArchiveConfirmOpen(false)}>
            Cancel
          </Button>
          <Button
            variant={patient.deletedAt ? 'primary' : 'danger'}
            loading={archiving}
            onClick={() => void handleArchiveToggle()}
          >
            {patient.deletedAt ? 'Restore patient' : 'Archive patient'}
          </Button>
        </div>
      </ResponsiveSheet>
      <AppointmentFormSheet
        open={bookOpen}
        onOpenChange={setBookOpen}
        prefill={bookPrefill}
        chairs={
          clinic?.settings.chairs && clinic.settings.chairs.length > 0
            ? clinic.settings.chairs
            : DEFAULT_CHAIRS
        }
        practitioners={practitioners}
        procedures={procedures}
        onSaved={(created) => {
          setPatientAppts((prev) => [...created, ...prev]);
        }}
      />
    </div>
  );
}

export default function PatientDetailPage() {
  return (
    <React.Suspense fallback={<SkeletonCard />}>
      <PatientDetailInner />
    </React.Suspense>
  );
}
