'use client';

import * as React from 'react';
import { APPOINTMENT_STATUS_LABELS, formatMoney, type ClinicalReportDto } from '@dental-crm/shared';
import { AlertBanner, Card, CardContent, CardHeader, CardTitle } from '@dental-crm/ui';
import { ChartCard, HorizontalBarList } from './chart-card';

const REFERRAL_SOURCE_LABELS: Record<string, string> = {
  walk_in: 'Walk-in',
  friend: 'Friend / Family',
  social_media: 'Social Media',
  ad: 'Advertisement',
  doctor_referral: 'Doctor Referral',
  other: 'Other',
  unspecified: 'Not specified',
};

export function ClinicalReportsTab({ report }: { report: ClinicalReportDto }) {
  const { period, kpis } = report;
  const currency = period.currency;

  const patientDelta = kpis.newPatientsCount - kpis.previousNewPatientsCount;
  const patientDeltaCopy =
    patientDelta > 0
      ? `up ${patientDelta} vs prior period`
      : patientDelta < 0
        ? `down ${Math.abs(patientDelta)} vs prior period`
        : 'even with prior period';

  return (
    <div className="space-y-6">
      <AlertBanner
        tone="info"
        title={`${kpis.completedAppointments} completed visits & ${kpis.newPatientsCount} new patient${kpis.newPatientsCount === 1 ? '' : 's'} (${period.dateFrom} to ${period.dateTo})`}
      >
        New patient intake is {patientDeltaCopy}. Chair utilization is{' '}
        <strong>{kpis.utilizationRatePct}%</strong> ({kpis.scheduledMinutes} of{' '}
        {kpis.availableMinutes} available chair minutes), treatment plan acceptance is{' '}
        <strong>{kpis.acceptanceRatePct}%</strong>, and no-show rate is{' '}
        <strong>{kpis.noShowRatePct}%</strong>.
      </AlertBanner>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-[var(--color-text-secondary)]">
              New Patients
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold tabular-nums text-[var(--color-text-primary)]">
              {kpis.newPatientsCount}
            </p>
            <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
              {kpis.totalActivePatients} active total · prior {kpis.previousNewPatientsCount}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-[var(--color-text-secondary)]">
              Chair Utilization
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold tabular-nums text-[var(--color-primary-dark)] dark:text-[var(--color-primary)]">
              {kpis.utilizationRatePct}%
            </p>
            <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
              {Math.round(kpis.scheduledMinutes / 60)}h booked /{' '}
              {Math.round(kpis.availableMinutes / 60)}h capacity
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-[var(--color-text-secondary)]">
              Plan Acceptance Rate
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
              {kpis.acceptanceRatePct}%
            </p>
            <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
              {kpis.treatmentPlansAccepted} of {kpis.treatmentPlansProposed} proposed plans
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-[var(--color-text-secondary)]">
              No-Show &amp; Cancellation
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold tabular-nums text-[var(--color-text-primary)]">
              {kpis.noShowRatePct}% / {kpis.cancellationRatePct}%
            </p>
            <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
              {kpis.noShowAppointments} no-show · {kpis.cancelledAppointments} cancelled of{' '}
              {kpis.totalAppointments}
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Appointments by Dentist */}
        <ChartCard
          title="Appointments & No-Shows by Dentist"
          insight="Workload and completion breakdown per practitioner."
          empty={report.appointmentsByDentist.length === 0}
          table={
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--color-border)] text-left text-xs text-[var(--color-text-secondary)]">
                  <th className="py-2 font-medium">Dentist</th>
                  <th className="py-2 font-medium text-right">Total</th>
                  <th className="py-2 font-medium text-right">Completed</th>
                  <th className="py-2 font-medium text-right">Cancelled</th>
                  <th className="py-2 font-medium text-right">No-show</th>
                </tr>
              </thead>
              <tbody>
                {report.appointmentsByDentist.map((d) => (
                  <tr
                    key={d.dentistId ?? 'unassigned'}
                    className="border-b border-[var(--color-border)]/60"
                  >
                    <td className="py-2 font-medium">{d.dentistName}</td>
                    <td className="py-2 text-right tabular-nums">{d.total}</td>
                    <td className="py-2 text-right tabular-nums text-emerald-700 dark:text-emerald-400">
                      {d.completed}
                    </td>
                    <td className="py-2 text-right tabular-nums">{d.cancelled}</td>
                    <td className="py-2 text-right tabular-nums text-[var(--color-danger)]">
                      {d.noShow}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          }
        >
          <HorizontalBarList
            items={report.appointmentsByDentist.map((d) => ({
              key: d.dentistId ?? 'unassigned',
              label: d.dentistName,
              secondaryLabel: `(${d.completed} done · ${d.noShow} no-show)`,
              value: d.total,
              formattedValue: `${d.total} appts`,
              tone: 'primary',
            }))}
          />
        </ChartCard>

        {/* Most Common Procedures */}
        <ChartCard
          title="Most Common Clinical Procedures"
          insight="Procedures recorded on patient visits during the selected period."
          empty={report.commonProcedures.length === 0}
          table={
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--color-border)] text-left text-xs text-[var(--color-text-secondary)]">
                  <th className="py-2 font-medium">Procedure</th>
                  <th className="py-2 font-medium text-right">Performed</th>
                  <th className="py-2 font-medium text-right">Value</th>
                </tr>
              </thead>
              <tbody>
                {report.commonProcedures.map((p) => (
                  <tr
                    key={`${p.procedureCode}-${p.procedureName}`}
                    className="border-b border-[var(--color-border)]/60"
                  >
                    <td className="py-2 font-medium">
                      {p.procedureCode} · {p.procedureName}
                    </td>
                    <td className="py-2 text-right tabular-nums">{p.count}</td>
                    <td className="py-2 text-right font-semibold tabular-nums">
                      {formatMoney(p.totalValue, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          }
        >
          <HorizontalBarList
            items={report.commonProcedures.slice(0, 8).map((p) => ({
              key: `${p.procedureCode}-${p.procedureName}`,
              label: `${p.procedureCode} · ${p.procedureName}`,
              secondaryLabel: `(${formatMoney(p.totalValue, currency)})`,
              value: p.count,
              formattedValue: `${p.count}×`,
              tone: 'success',
            }))}
          />
        </ChartCard>

        {/* New Patient Sources */}
        <ChartCard
          title="New Patient Sources"
          insight="Where newly registered patients discovered the clinic."
          empty={report.newPatientsBySource.length === 0}
          table={
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--color-border)] text-left text-xs text-[var(--color-text-secondary)]">
                  <th className="py-2 font-medium">Source</th>
                  <th className="py-2 font-medium text-right">Patients</th>
                </tr>
              </thead>
              <tbody>
                {report.newPatientsBySource.map((s) => (
                  <tr key={s.source} className="border-b border-[var(--color-border)]/60">
                    <td className="py-2 font-medium">
                      {REFERRAL_SOURCE_LABELS[s.source] ?? s.source}
                    </td>
                    <td className="py-2 text-right font-semibold tabular-nums">{s.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          }
        >
          <HorizontalBarList
            items={report.newPatientsBySource.map((s) => ({
              key: s.source,
              label: REFERRAL_SOURCE_LABELS[s.source] ?? s.source,
              value: s.count,
              formattedValue: `${s.count}`,
              tone: 'primary',
            }))}
          />
        </ChartCard>

        {/* Appointment Status Mix */}
        <ChartCard
          title="Appointment Status Breakdown"
          insight="Distribution of bookings across completion, arrival, cancellation, and no-show."
          empty={report.appointmentsByStatus.length === 0}
          table={
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--color-border)] text-left text-xs text-[var(--color-text-secondary)]">
                  <th className="py-2 font-medium">Status</th>
                  <th className="py-2 font-medium text-right">Count</th>
                </tr>
              </thead>
              <tbody>
                {report.appointmentsByStatus.map((s) => (
                  <tr key={s.status} className="border-b border-[var(--color-border)]/60">
                    <td className="py-2 font-medium">
                      {APPOINTMENT_STATUS_LABELS[s.status] ?? s.status}
                    </td>
                    <td className="py-2 text-right font-semibold tabular-nums">{s.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          }
        >
          <HorizontalBarList
            items={report.appointmentsByStatus.map((s) => ({
              key: s.status,
              label: APPOINTMENT_STATUS_LABELS[s.status] ?? s.status,
              value: s.count,
              formattedValue: `${s.count}`,
              tone:
                s.status === 'completed'
                  ? 'success'
                  : s.status === 'no_show' || s.status === 'cancelled'
                    ? 'danger'
                    : 'neutral',
            }))}
          />
        </ChartCard>
      </div>
    </div>
  );
}
