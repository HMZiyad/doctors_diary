'use client';

import { useQuery } from '@tanstack/react-query';
import { formatMoney } from '@dental-crm/shared';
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
  SkeletonCard,
  useToast,
} from '@dental-crm/ui';
import {
  BarChart3,
  Building2,
  Calendar,
  CheckCircle2,
  CreditCard,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { appointmentsApi, billingApi, fetchApiHealth, operationsApi, reportsApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { AppointmentStatusBadge } from '@/components/calendar/calendar-status';

export default function HomePage() {
  const { toast } = useToast();
  const { user, clinic, can } = useAuth();
  const canReadAppts = can('appointments:read');
  const canReadBilling = can('billing:read');
  const canReadOps = can('inventory:read');
  const canReadReports = can('reports:financial') || can('reports:clinical');
  const canReadSnapshot = canReadReports || can('patients:read');
  const healthQuery = useQuery({
    queryKey: ['api-health'],
    queryFn: fetchApiHealth,
  });
  const queueQuery = useQuery({
    queryKey: ['today-queue'],
    queryFn: () => appointmentsApi.queue(),
    enabled: canReadAppts,
    refetchInterval: 20_000,
  });
  const billingQuery = useQuery({
    queryKey: ['billing-summary'],
    queryFn: () => billingApi.summary(),
    enabled: canReadBilling,
  });
  const opsAlertsQuery = useQuery({
    queryKey: ['operations-alerts'],
    queryFn: () => operationsApi.getAlerts(),
    enabled: canReadOps,
  });
  const dashboardQuery = useQuery({
    queryKey: ['dashboard-snapshot'],
    queryFn: () => reportsApi.getDashboardSnapshot(),
    enabled: canReadSnapshot,
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-[var(--color-text-primary)]">
            Welcome, {user?.name ?? 'Doctor'}
          </h1>
          <p className="text-sm md:text-base text-[var(--color-text-secondary)]">
            {clinic
              ? `${clinic.name} · ${clinic.toothNumberingSystem} notation · ${clinic.currency} · ${clinic.timezone}`
              : 'Foundation workspace ready for chairside and reception.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {healthQuery.isPending ? (
            <Badge tone="neutral">Checking API…</Badge>
          ) : healthQuery.isError ? (
            <Badge tone="danger">API unreachable</Badge>
          ) : (
            <Badge
              tone="success"
              icon={<CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              API healthy
            </Badge>
          )}
          <Button
            variant="secondary"
            onClick={() =>
              toast({
                title: 'Sample notification',
                description: 'Reversible actions show an Undo option.',
                tone: 'success',
                undoLabel: 'Undo',
                onUndo: () => {
                  toast({ title: 'Action undone' });
                },
              })
            }
          >
            Test Undo Toast
          </Button>
        </div>
      </div>

      <AlertBanner tone="info" title="Phase 9: Prescriptions & Enhanced Imaging active">
        Electronic Rx writer with allergy warnings &amp; printable letterhead, tooth-tagged
        radiographs, brightness/contrast X-ray viewer, and before/after comparisons are live.
      </AlertBanner>

      {healthQuery.isPending ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-[var(--color-primary)]" aria-hidden="true" />
                <span>Account Security</span>
              </CardTitle>
              <CardDescription>Two-factor authentication &amp; sessions</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm text-[var(--color-text-secondary)]">
                {user?.totpEnabled
                  ? 'Two-factor authentication is active on your account.'
                  : 'Protect your clinic login by turning on TOTP two-factor authentication.'}
              </p>
              <Button variant="secondary" asChild>
                <Link href="/settings?tab=security">
                  {user?.totpEnabled ? 'Manage security' : 'Enable 2FA'}
                </Link>
              </Button>
            </CardContent>
          </Card>

          {can('clinic:manage') || can('users:manage') ? (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Settings className="h-5 w-5 text-[var(--color-primary)]" aria-hidden="true" />
                  <span>Clinic &amp; Team Setup</span>
                </CardTitle>
                <CardDescription>
                  {clinic?.settings.chairs?.length ?? 0} chairs configured
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-sm text-[var(--color-text-secondary)]">
                  Update tooth numbering, working hours, chairs, and staff role permissions.
                </p>
                <Button variant="secondary" asChild>
                  <Link href="/settings">Open Settings</Link>
                </Button>
              </CardContent>
            </Card>
          ) : null}

          {canReadAppts ? (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Calendar className="h-5 w-5 text-[var(--color-primary)]" aria-hidden="true" />
                  <span>Today&apos;s Schedule</span>
                </CardTitle>
                <CardDescription>
                  {queueQuery.data
                    ? `${queueQuery.data.counts.total} booked · ${queueQuery.data.counts.waiting} waiting · ${queueQuery.data.counts.inTreatment} in chair`
                    : 'Multi-chair day & week views'}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {queueQuery.data && queueQuery.data.appointments.length > 0 ? (
                  <ul className="space-y-1.5 text-xs">
                    {queueQuery.data.appointments
                      .filter((a) => a.appointmentType !== 'blocked')
                      .slice(0, 3)
                      .map((a) => (
                        <li
                          key={a.id}
                          className="flex items-center justify-between gap-2 rounded-[var(--radius-control)] border border-[var(--color-border)] px-2.5 py-2"
                        >
                          <div className="min-w-0">
                            <p className="font-medium truncate text-[var(--color-text-primary)]">
                              {new Date(a.startsAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                                hour12: false,
                              })}{' '}
                              · {a.patientName}
                            </p>
                            <p className="text-[var(--color-text-secondary)] truncate">
                              {a.title ?? a.procedureName ?? 'Consultation'}
                            </p>
                          </div>
                          <AppointmentStatusBadge status={a.status} />
                        </li>
                      ))}
                  </ul>
                ) : (
                  <p className="text-sm text-[var(--color-text-secondary)]">
                    No patient appointments queued yet today.
                  </p>
                )}
                <Button variant="secondary" asChild>
                  <Link href="/calendar">Open Calendar</Link>
                </Button>
              </CardContent>
            </Card>
          ) : null}

          {canReadBilling ? (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <CreditCard className="h-5 w-5 text-[var(--color-primary)]" aria-hidden="true" />
                  <span>Billing &amp; Collections</span>
                </CardTitle>
                <CardDescription>
                  {billingQuery.data
                    ? `${billingQuery.data.openInvoicesCount} open invoice(s) · ${billingQuery.data.overdueCount} overdue`
                    : 'Invoices, installments & cash closing'}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {billingQuery.data ? (
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] p-2.5">
                      <p className="text-[var(--color-text-secondary)]">Today Collected</p>
                      <p className="text-base font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                        {formatMoney(billingQuery.data.todayCollected, billingQuery.data.currency)}
                      </p>
                    </div>
                    <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] p-2.5">
                      <p className="text-[var(--color-text-secondary)]">Outstanding</p>
                      <p className="text-base font-bold tabular-nums text-[var(--color-danger)]">
                        {formatMoney(
                          billingQuery.data.totalOutstanding,
                          billingQuery.data.currency,
                        )}
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-[var(--color-text-secondary)]">
                    Collect payments, manage installment plans, and close the daily register.
                  </p>
                )}
                <Button variant="secondary" asChild>
                  <Link href="/billing">Open Billing</Link>
                </Button>
              </CardContent>
            </Card>
          ) : null}

          {canReadOps || can('expenses:read') ? (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Building2 className="h-5 w-5 text-[var(--color-primary)]" aria-hidden="true" />
                  <span>Clinic Operations</span>
                </CardTitle>
                <CardDescription>Inventory, equipment, lab &amp; expenses</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {opsAlertsQuery.data ? (
                  <div className="flex flex-wrap gap-1.5 text-xs">
                    {opsAlertsQuery.data.lowStockCount > 0 ? (
                      <Badge tone="danger">{opsAlertsQuery.data.lowStockCount} low stock</Badge>
                    ) : null}
                    {opsAlertsQuery.data.expiringInventoryCount > 0 ? (
                      <Badge tone="warning">
                        {opsAlertsQuery.data.expiringInventoryCount} expiring soon
                      </Badge>
                    ) : null}
                    {opsAlertsQuery.data.overdueMaintenanceCount > 0 ? (
                      <Badge tone="warning">
                        {opsAlertsQuery.data.overdueMaintenanceCount} maintenance due
                      </Badge>
                    ) : null}
                    {opsAlertsQuery.data.lowStockCount === 0 &&
                    opsAlertsQuery.data.expiringInventoryCount === 0 &&
                    opsAlertsQuery.data.overdueMaintenanceCount === 0 ? (
                      <Badge tone="success">All stocks &amp; equipment healthy</Badge>
                    ) : null}
                  </div>
                ) : (
                  <p className="text-sm text-[var(--color-text-secondary)]">
                    Manage expenses, equipment servicing, consumables, and lab cases.
                  </p>
                )}
                <Button variant="secondary" asChild>
                  <Link href="/clinic">Open Clinic Ops</Link>
                </Button>
              </CardContent>
            </Card>
          ) : null}

          {canReadSnapshot ? (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <BarChart3 className="h-5 w-5 text-[var(--color-primary)]" aria-hidden="true" />
                  <span>Monthly Performance</span>
                </CardTitle>
                <CardDescription>
                  {dashboardQuery.data
                    ? `${dashboardQuery.data.monthRange.dateFrom} to ${dashboardQuery.data.monthRange.dateTo}`
                    : 'Revenue, expenses, utilization & intake'}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {dashboardQuery.data ? (
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    {dashboardQuery.data.financial ? (
                      <>
                        <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] p-2.5">
                          <p className="text-[var(--color-text-secondary)]">Net Cash Profit</p>
                          <p className="text-base font-bold tabular-nums text-[var(--color-primary-dark)] dark:text-[var(--color-primary)]">
                            {formatMoney(
                              dashboardQuery.data.financial.monthNetProfit,
                              dashboardQuery.data.currency,
                            )}
                          </p>
                        </div>
                        <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] p-2.5">
                          <p className="text-[var(--color-text-secondary)]">Month Expenses</p>
                          <p className="text-base font-bold tabular-nums text-[var(--color-text-primary)]">
                            {formatMoney(
                              dashboardQuery.data.financial.monthExpenses,
                              dashboardQuery.data.currency,
                            )}
                          </p>
                        </div>
                      </>
                    ) : null}
                    {dashboardQuery.data.clinical ? (
                      <>
                        <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] p-2.5">
                          <p className="text-[var(--color-text-secondary)]">New Patients</p>
                          <p className="text-base font-bold tabular-nums text-[var(--color-text-primary)]">
                            {dashboardQuery.data.clinical.monthNewPatients}
                          </p>
                        </div>
                        <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] p-2.5">
                          <p className="text-[var(--color-text-secondary)]">Chair Utilization</p>
                          <p className="text-base font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                            {dashboardQuery.data.clinical.monthUtilizationPct}%
                          </p>
                        </div>
                      </>
                    ) : null}
                  </div>
                ) : (
                  <p className="text-sm text-[var(--color-text-secondary)]">
                    Review revenue vs expenses, aging receivables, and clinical metrics.
                  </p>
                )}
                {canReadReports ? (
                  <Button variant="secondary" asChild>
                    <Link href="/reports">Open Reports</Link>
                  </Button>
                ) : null}
              </CardContent>
            </Card>
          ) : null}

          {can('patients:read') ? (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Users className="h-5 w-5 text-[var(--color-primary)]" aria-hidden="true" />
                  <span>Patients &amp; Records</span>
                </CardTitle>
                <CardDescription>Directory, allergy alerts, consents &amp; files</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-sm text-[var(--color-text-secondary)]">
                  Search patients, review medical alerts, capture digital consents, and upload
                  X-rays.
                </p>
                <Button variant="secondary" asChild>
                  <Link href="/patients">Open Patients</Link>
                </Button>
              </CardContent>
            </Card>
          ) : null}
        </div>
      )}

      <EmptyState
        icon={<Sparkles className="h-6 w-6" aria-hidden="true" />}
        title="Ready for clinical workflows"
        description="Your clinic authentication, multi-tenant data isolation, and role permissions are active."
        action={
          <Button asChild>
            <Link href="/settings">Review Clinic Settings</Link>
          </Button>
        }
      />
    </div>
  );
}
