'use client';

import * as React from 'react';
import type { PatientDetail, PatientSummary, PrescriptionRecord } from '@dental-crm/shared';
import {
  AlertBanner,
  Badge,
  Button,
  EmptyState,
  Input,
  NoPermissionState,
  ResponsiveTable,
  SkeletonCard,
} from '@dental-crm/ui';
import { AlertTriangle, Phone, Pill, Plus, Search, Stethoscope, Users } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { PatientFormSheet } from '@/components/patients/patient-form-sheet';
import {
  PrescriptionComposerSheet,
  type PrescriptionComposerPatient,
} from '@/components/patients/prescription-composer-sheet';
import { PrescriptionPrintSheet } from '@/components/patients/prescription-print-sheet';
import { patientsApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';

function calculateAge(dob: string | null): string | null {
  if (!dob) return null;
  const birth = new Date(`${dob}T00:00:00Z`);
  if (Number.isNaN(birth.getTime())) return null;
  const now = new Date();
  let age = now.getUTCFullYear() - birth.getUTCFullYear();
  const m = now.getUTCMonth() - birth.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < birth.getUTCDate())) {
    age--;
  }
  return age >= 0 ? `${age}y` : null;
}

function toComposerPatient(patient: PatientSummary): PrescriptionComposerPatient {
  return {
    id: patient.id,
    name: patient.name,
    chartNumber: patient.chartNumber,
    dob: patient.dob,
    sex: patient.sex,
    phone: patient.phone,
    allergies: patient.allergies,
  };
}

function PatientsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { can, clinic } = useAuth();

  const canRead = can('patients:read');
  const canWrite = can('patients:write');
  const canPrescribe = can('clinical_notes:write');

  const [query, setQuery] = React.useState('');
  const [debouncedQuery, setDebouncedQuery] = React.useState('');
  const [includeArchived, setIncludeArchived] = React.useState(false);
  const [patients, setPatients] = React.useState<PatientSummary[]>([]);
  const [total, setTotal] = React.useState(0);
  const [loading, setLoading] = React.useState(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [createOpen, setCreateOpen] = React.useState(searchParams.get('new') === '1');
  const [rxOpen, setRxOpen] = React.useState(false);
  const [rxPatient, setRxPatient] = React.useState<PrescriptionComposerPatient | null>(null);
  const [printState, setPrintState] = React.useState<{
    rx: PrescriptionRecord;
    patient: PrescriptionComposerPatient;
    autoPrint: boolean;
  } | null>(null);

  React.useEffect(() => {
    if (searchParams.get('new') === '1' && canWrite) {
      setCreateOpen(true);
    }
  }, [searchParams, canWrite]);

  React.useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query.trim()), 200);
    return () => clearTimeout(timer);
  }, [query]);

  const loadPatients = React.useCallback(async () => {
    if (!canRead) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await patientsApi.list({
        ...(debouncedQuery ? { query: debouncedQuery } : {}),
        includeArchived,
        limit: 50,
      });
      setPatients(res.items);
      setTotal(res.total);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load patients.');
    } finally {
      setLoading(false);
    }
  }, [canRead, debouncedQuery, includeArchived]);

  React.useEffect(() => {
    void loadPatients();
  }, [loadPatients]);

  if (!canRead) {
    return <NoPermissionState area="patient records" />;
  }

  const handleCreated = (created: PatientDetail) => {
    router.push(`/patients/${created.id}`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-[var(--color-text-primary)]">
            Patients
          </h1>
          <p className="text-sm md:text-base text-[var(--color-text-secondary)]">
            {total} {total === 1 ? 'patient' : 'patients'} in clinic directory
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canPrescribe ? (
            <Button
              variant="secondary"
              onClick={() => {
                setRxPatient(null);
                setRxOpen(true);
              }}
            >
              <Pill className="h-4 w-4" aria-hidden="true" />
              Write Prescription
            </Button>
          ) : null}
          {canWrite ? (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              New patient
            </Button>
          ) : null}
        </div>
      </div>

      {/* Always-visible search & filter bar */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
        <div className="relative flex-1">
          <Search
            className="h-4 w-4 text-[var(--color-text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <Input
            type="search"
            aria-label="Search patients by name, phone, or chart ID"
            placeholder="Search by name, phone, or chart ID (e.g. PT-1001)…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-10"
          />
        </div>

        <label className="inline-flex items-center gap-2 text-sm text-[var(--color-text-secondary)] min-h-[44px] px-2 cursor-pointer">
          <input
            type="checkbox"
            checked={includeArchived}
            onChange={(e) => setIncludeArchived(e.target.checked)}
            className="h-4 w-4"
          />
          <span>Show archived</span>
        </label>
      </div>

      {loading ? (
        <div className="space-y-3">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : errorMsg ? (
        <AlertBanner
          tone="danger"
          action={
            <Button variant="secondary" size="sm" onClick={() => void loadPatients()}>
              Try again
            </Button>
          }
        >
          {errorMsg}
        </AlertBanner>
      ) : patients.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" aria-hidden="true" />}
          title={debouncedQuery ? `No patients match "${debouncedQuery}"` : 'No patients yet'}
          description={
            debouncedQuery
              ? 'Try a different spelling, phone number, or chart ID, or add a new patient.'
              : 'Add your first patient to get started with medical history, consents, and files.'
          }
          action={
            canWrite ? (
              <Button onClick={() => setCreateOpen(true)}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add patient
              </Button>
            ) : undefined
          }
        />
      ) : (
        <ResponsiveTable
          data={patients}
          getRowKey={(p) => p.id}
          caption="Clinic patients"
          onRowClick={(p) => router.push(`/patients/${p.id}`)}
          columns={[
            {
              key: 'patient',
              header: 'Patient',
              render: (p) => {
                const age = calculateAge(p.dob);
                return (
                  <div className="space-y-0.5">
                    <div className="font-medium text-[var(--color-text-primary)] flex items-center gap-2">
                      <span>{p.name}</span>
                      {p.deletedAt ? <Badge tone="neutral">Archived</Badge> : null}
                    </div>
                    <div className="text-xs text-[var(--color-text-secondary)]">
                      {p.chartNumber}
                      {age ? ` · ${age}` : ''}
                      {p.sex ? ` · ${p.sex.replace(/_/g, ' ')}` : ''}
                    </div>
                  </div>
                );
              },
            },
            {
              key: 'phone',
              header: 'Phone',
              render: (p) => <span className="tabular-nums">{p.phone}</span>,
            },
            {
              key: 'alerts',
              header: 'Medical alerts',
              render: (p) => (
                <div className="flex flex-wrap gap-1.5">
                  {p.allergies.length > 0 ? (
                    <Badge
                      tone="danger"
                      icon={<AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />}
                    >
                      Allergy: {p.allergies.join(', ')}
                    </Badge>
                  ) : null}
                  {p.physicianConsultRequired ? (
                    <Badge
                      tone="warning"
                      icon={<Stethoscope className="h-3.5 w-3.5" aria-hidden="true" />}
                    >
                      MD Consult
                    </Badge>
                  ) : null}
                  {p.allergies.length === 0 && !p.physicianConsultRequired ? (
                    <span className="text-xs text-[var(--color-text-secondary)]">None</span>
                  ) : null}
                </div>
              ),
            },
            {
              key: 'tags',
              header: 'Tags',
              desktopOnly: true,
              render: (p) => (
                <div className="flex flex-wrap gap-1">
                  {p.tags.length > 0 ? (
                    p.tags.map((tag) => (
                      <Badge key={tag} tone="info">
                        {tag}
                      </Badge>
                    ))
                  ) : (
                    <span className="text-xs text-[var(--color-text-secondary)]">—</span>
                  )}
                </div>
              ),
            },
            ...(canPrescribe
              ? [
                  {
                    key: 'actions',
                    header: 'Actions',
                    align: 'right' as const,
                    render: (p: PatientSummary) => (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        aria-label={`Prescribe for ${p.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setRxPatient(toComposerPatient(p));
                          setRxOpen(true);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.stopPropagation();
                          }
                        }}
                      >
                        <Pill className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Prescribe</span>
                      </Button>
                    ),
                  },
                ]
              : []),
          ]}
          renderMobileCard={(p) => {
            const age = calculateAge(p.dob);
            return (
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[var(--color-text-primary)]">{p.name}</div>
                    <div className="text-xs text-[var(--color-text-secondary)]">
                      {p.chartNumber}
                      {age ? ` · ${age}` : ''}
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs text-[var(--color-text-secondary)] tabular-nums">
                    <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                    {p.phone}
                  </span>
                </div>
                {p.allergies.length > 0 || p.physicianConsultRequired || p.deletedAt ? (
                  <div className="flex flex-wrap gap-1.5">
                    {p.allergies.length > 0 ? (
                      <Badge
                        tone="danger"
                        icon={<AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />}
                      >
                        {p.allergies.join(', ')}
                      </Badge>
                    ) : null}
                    {p.physicianConsultRequired ? (
                      <Badge
                        tone="warning"
                        icon={<Stethoscope className="h-3.5 w-3.5" aria-hidden="true" />}
                      >
                        MD Consult
                      </Badge>
                    ) : null}
                    {p.deletedAt ? <Badge tone="neutral">Archived</Badge> : null}
                  </div>
                ) : null}
                {canPrescribe ? (
                  <div className="pt-1 flex justify-end">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={(e) => {
                        e.stopPropagation();
                        setRxPatient(toComposerPatient(p));
                        setRxOpen(true);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.stopPropagation();
                        }
                      }}
                    >
                      <Pill className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Prescribe</span>
                    </Button>
                  </div>
                ) : null}
              </div>
            );
          }}
        />
      )}

      <PatientFormSheet open={createOpen} onOpenChange={setCreateOpen} onSaved={handleCreated} />

      <PrescriptionComposerSheet
        open={rxOpen}
        onOpenChange={setRxOpen}
        patient={rxPatient}
        allowPatientSelect={!rxPatient}
        onSaved={(created, meta) => {
          if (meta.printAfterSave) {
            setPrintState({ rx: created, patient: meta.patient, autoPrint: true });
          }
        }}
      />

      <PrescriptionPrintSheet
        rx={printState?.rx ?? null}
        autoPrint={printState?.autoPrint ?? false}
        onClose={() => setPrintState(null)}
        patientName={printState?.patient.name ?? ''}
        patientChartNumber={printState?.patient.chartNumber ?? ''}
        patientDob={printState?.patient.dob}
        patientSex={printState?.patient.sex}
        patientPhone={printState?.patient.phone}
        patientAllergies={printState?.patient.allergies}
        clinicName={clinic?.name ?? 'Dental Clinic'}
        clinicPhone={clinic?.phone}
        clinicAddress={clinic?.address}
        clinicLicense={clinic?.licenseNumber}
      />
    </div>
  );
}

export default function PatientsPage() {
  return (
    <React.Suspense
      fallback={<div className="text-sm text-[var(--color-text-secondary)]">Loading patients…</div>}
    >
      <PatientsContent />
    </React.Suspense>
  );
}
