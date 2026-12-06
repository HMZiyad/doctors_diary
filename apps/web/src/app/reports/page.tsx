'use client';

import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'next/navigation';
import {
  REPORT_DATE_PRESETS,
  REPORT_PRESET_LABELS,
  type ReportDatePreset,
  type ReportExportDataset,
  type ReportsFilterInput,
} from '@dental-crm/shared';
import {
  AlertBanner,
  Button,
  FormField,
  Input,
  NoPermissionState,
  SkeletonCard,
  cn,
  useToast,
} from '@dental-crm/ui';
import { Activity, DollarSign } from 'lucide-react';
import { ClinicalReportsTab } from '@/components/reports/clinical-reports-tab';
import { FinancialReportsTab } from '@/components/reports/financial-reports-tab';
import { reportsApi, usersApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';

type ReportTabId = 'financial' | 'clinical';

function ReportsPageInner() {
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const { can } = useAuth();

  const canFinancial = can('reports:financial');
  const canClinical = can('reports:clinical');
  const canExport = can('reports:export');

  const initialTab = searchParams.get('tab');
  const [activeTab, setActiveTab] = React.useState<ReportTabId>(() => {
    if (initialTab === 'clinical' && canClinical) return 'clinical';
    if (canFinancial) return 'financial';
    return 'clinical';
  });

  const [preset, setPreset] = React.useState<ReportDatePreset>('month');
  const [dateFrom, setDateFrom] = React.useState('');
  const [dateTo, setDateTo] = React.useState('');
  const [dentistId, setDentistId] = React.useState('');
  const [exportingDataset, setExportingDataset] = React.useState<ReportExportDataset | null>(null);

  React.useEffect(() => {
    if (initialTab === 'clinical' && canClinical) setActiveTab('clinical');
    else if (initialTab === 'financial' && canFinancial) setActiveTab('financial');
  }, [initialTab, canClinical, canFinancial]);

  const filter: Partial<ReportsFilterInput> = React.useMemo(() => {
    const base: Partial<ReportsFilterInput> = { preset };
    if (preset === 'custom') {
      if (dateFrom) base.dateFrom = dateFrom;
      if (dateTo) base.dateTo = dateTo;
    }
    if (dentistId) base.dentistId = dentistId;
    return base;
  }, [preset, dateFrom, dateTo, dentistId]);

  const invalidCustomRange =
    preset === 'custom' && Boolean(dateFrom && dateTo && dateFrom > dateTo);

  const practitionersQuery = useQuery({
    queryKey: ['practitioners-for-reports'],
    queryFn: () => usersApi.listPractitioners(),
    enabled: canFinancial || canClinical,
  });

  const financialQuery = useQuery({
    queryKey: ['reports-financial', filter],
    queryFn: () => reportsApi.getFinancial(filter),
    enabled: canFinancial && activeTab === 'financial' && !invalidCustomRange,
  });

  const clinicalQuery = useQuery({
    queryKey: ['reports-clinical', filter],
    queryFn: () => reportsApi.getClinical(filter),
    enabled: canClinical && activeTab === 'clinical' && !invalidCustomRange,
  });

  if (!canFinancial && !canClinical) {
    return <NoPermissionState area="clinic reports & analytics" />;
  }

  const handleExportCsv = async (dataset: ReportExportDataset) => {
    setExportingDataset(dataset);
    try {
      await reportsApi.downloadCsv({ ...filter, dataset });
      toast({
        title: 'CSV exported',
        description: `Downloaded ${dataset} report.`,
        tone: 'success',
      });
    } catch (err) {
      toast({
        title: 'Export failed',
        description: err instanceof Error ? err.message : 'Unable to export report.',
        tone: 'danger',
      });
    } finally {
      setExportingDataset(null);
    }
  };

  const tabs: Array<{
    id: ReportTabId;
    label: string;
    icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
    visible: boolean;
  }> = [
    {
      id: 'financial',
      label: 'Financial & Cash Flow',
      icon: DollarSign,
      visible: canFinancial,
    },
    {
      id: 'clinical',
      label: 'Clinical & Utilization',
      icon: Activity,
      visible: canClinical,
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl md:text-3xl font-semibold text-[var(--color-text-primary)]">
          Reports &amp; Analytics
        </h1>
        <p className="text-sm text-[var(--color-text-secondary)]">
          Track collections, expenses, aging receivables, chair utilization, and procedure mix.
        </p>
      </div>

      {/* Compact filter bar */}
      <div className="rounded-[var(--radius-card)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 space-y-3 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Date range presets"
          >
            {REPORT_DATE_PRESETS.map((p) => (
              <Button
                key={p}
                type="button"
                size="sm"
                variant={preset === p ? 'primary' : 'secondary'}
                onClick={() => setPreset(p)}
              >
                {REPORT_PRESET_LABELS[p]}
              </Button>
            ))}
          </div>

          <div className="w-full sm:w-56">
            <label htmlFor="report-dentist-filter" className="sr-only">
              Filter by dentist
            </label>
            <select
              id="report-dentist-filter"
              value={dentistId}
              onChange={(e) => setDentistId(e.target.value)}
              className="min-h-[44px] w-full rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm text-[var(--color-text-primary)] focus-visible:outline-2 focus-visible:outline-[var(--color-focus-ring)]"
            >
              <option value="">All dentists</option>
              {(practitionersQuery.data ?? []).map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {preset === 'custom' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[var(--color-border)]">
            <FormField label="From" id="report-date-from">
              <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
            </FormField>
            <FormField label="To" id="report-date-to">
              <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
            </FormField>
          </div>
        ) : null}

        {invalidCustomRange ? (
          <AlertBanner tone="warning" title="Check custom dates">
            Start date must be on or before end date.
          </AlertBanner>
        ) : null}
      </div>

      {/* Section tabs */}
      <div
        role="tablist"
        aria-label="Report categories"
        className="flex items-center gap-2 overflow-x-auto pb-1 border-b border-[var(--color-border)] print:hidden"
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

      {/* Tab panels */}
      {activeTab === 'financial' && canFinancial ? (
        financialQuery.isPending ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : financialQuery.isError ? (
          <AlertBanner tone="danger" title="Could not load financial report">
            {financialQuery.error instanceof Error
              ? financialQuery.error.message
              : 'Please adjust filters and try again.'}
          </AlertBanner>
        ) : financialQuery.data ? (
          <FinancialReportsTab
            report={financialQuery.data}
            canExport={canExport}
            exportingDataset={exportingDataset}
            onExportCsv={(ds) => void handleExportCsv(ds)}
          />
        ) : null
      ) : null}

      {activeTab === 'clinical' && canClinical ? (
        clinicalQuery.isPending ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : clinicalQuery.isError ? (
          <AlertBanner tone="danger" title="Could not load clinical analytics">
            {clinicalQuery.error instanceof Error
              ? clinicalQuery.error.message
              : 'Please adjust filters and try again.'}
          </AlertBanner>
        ) : clinicalQuery.data ? (
          <ClinicalReportsTab report={clinicalQuery.data} />
        ) : null
      ) : null}
    </div>
  );
}

export default function ReportsPage() {
  return (
    <React.Suspense fallback={<SkeletonCard />}>
      <ReportsPageInner />
    </React.Suspense>
  );
}
