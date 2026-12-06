'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  EXPENSE_CATEGORY_LABELS,
  PAYMENT_METHOD_LABELS,
  formatMoney,
  type FinancialReportDto,
  type ReportExportDataset,
} from '@dental-crm/shared';
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  cn,
} from '@dental-crm/ui';
import { Download, Printer, TrendingDown, TrendingUp } from 'lucide-react';
import { ChartCard, HorizontalBarList } from './chart-card';

interface FinancialReportsTabProps {
  report: FinancialReportDto;
  canExport: boolean;
  exportingDataset: ReportExportDataset | null;
  onExportCsv: (dataset: ReportExportDataset) => void;
}

export function FinancialReportsTab({
  report,
  canExport,
  exportingDataset,
  onExportCsv,
}: FinancialReportsTabProps) {
  const { period, kpis, cashFlowSeries, receivablesAging } = report;
  const currency = period.currency;
  const maxCashFlow = cashFlowSeries.reduce(
    (m, p) => Math.max(m, p.collected, p.expenses, p.billed),
    0,
  );

  const nonZeroPoints = cashFlowSeries.filter(
    (p) => p.collected !== 0 || p.expenses !== 0 || p.billed !== 0,
  );

  const changeCopy =
    kpis.collectedChangePct === null
      ? 'No prior period collections to compare.'
      : kpis.collectedChangePct >= 0
        ? `Up ${kpis.collectedChangePct}% from the prior period.`
        : `Down ${Math.abs(kpis.collectedChangePct)}% from the prior period.`;

  return (
    <div className="space-y-6">
      <AlertBanner
        tone={kpis.netProfit >= 0 ? 'info' : 'warning'}
        title={`Collected ${formatMoney(kpis.collectedTotal, currency)} (${period.dateFrom} to ${period.dateTo})`}
      >
        {changeCopy} Billed {formatMoney(kpis.billedTotal, currency)} across {kpis.invoiceCount}{' '}
        invoice{kpis.invoiceCount === 1 ? '' : 's'} ({kpis.collectionRatePct}% collection rate),
        with {formatMoney(kpis.expensesTotal, currency)} in expenses and{' '}
        <strong>{formatMoney(kpis.netProfit, currency)}</strong> net cash flow.
        {period.dentistId
          ? ' Clinic-wide operating expenses are excluded while filtering by a single dentist.'
          : ''}
      </AlertBanner>

      {/* Export toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <p className="text-xs text-[var(--color-text-secondary)]">
          Showing {period.dateFrom} to {period.dateTo} (vs {period.previousDateFrom} to{' '}
          {period.previousDateTo})
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {canExport ? (
            <>
              {(
                [
                  ['revenue', 'Export Cash Flow CSV'],
                  ['receivables', 'Export A/R Aging CSV'],
                  ['expenses', 'Export Expenses CSV'],
                  ['dentists', 'Export Dentists CSV'],
                  ['procedures', 'Export Procedures CSV'],
                ] as const
              ).map(([dataset, label]) => (
                <Button
                  key={dataset}
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={exportingDataset !== null}
                  onClick={() => onExportCsv(dataset)}
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{exportingDataset === dataset ? 'Exporting…' : label}</span>
                </Button>
              ))}
            </>
          ) : null}
          <Button type="button" size="sm" variant="secondary" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Print / PDF</span>
          </Button>
        </div>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-[var(--color-text-secondary)]">
              Collected Revenue
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
              {formatMoney(kpis.collectedTotal, currency)}
            </p>
            {kpis.collectedChangePct !== null ? (
              <p className="mt-1 inline-flex items-center gap-1 text-xs text-[var(--color-text-secondary)]">
                {kpis.collectedChangePct >= 0 ? (
                  <TrendingUp className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                ) : (
                  <TrendingDown
                    className="h-3.5 w-3.5 text-[var(--color-danger)]"
                    aria-hidden="true"
                  />
                )}
                <span>
                  {kpis.collectedChangePct >= 0 ? '+' : ''}
                  {kpis.collectedChangePct}% vs prior
                </span>
              </p>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-[var(--color-text-secondary)]">
              Billed Total
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold tabular-nums text-[var(--color-text-primary)]">
              {formatMoney(kpis.billedTotal, currency)}
            </p>
            <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
              {kpis.collectionRatePct}% collected · avg{' '}
              {formatMoney(kpis.avgInvoiceValue, currency)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-[var(--color-text-secondary)]">
              Operating Expenses
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold tabular-nums text-[var(--color-text-primary)]">
              {formatMoney(kpis.expensesTotal, currency)}
            </p>
            <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
              {period.dentistId
                ? 'Clinic-level omitted'
                : `Prior: ${formatMoney(kpis.previousExpensesTotal, currency)}`}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-[var(--color-text-secondary)]">
              Net Cash Profit
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p
              className={cn(
                'text-2xl font-bold tabular-nums',
                kpis.netProfit >= 0
                  ? 'text-[var(--color-primary-dark)] dark:text-[var(--color-primary)]'
                  : 'text-[var(--color-danger)]',
              )}
            >
              {formatMoney(kpis.netProfit, currency)}
            </p>
            <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
              Collected minus expenses
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-[var(--color-text-secondary)]">
              Open Receivables
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold tabular-nums text-[var(--color-danger)]">
              {formatMoney(kpis.outstandingTotal, currency)}
            </p>
            <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
              {formatMoney(kpis.overdueTotal, currency)} past due
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Cash Flow Time Series */}
      <ChartCard
        title="Cash Flow & Profit Trend"
        insight={`Collections vs expenses grouped by ${period.groupBy} (${period.dateFrom} to ${period.dateTo}).`}
        empty={cashFlowSeries.length === 0 || (nonZeroPoints.length === 0 && maxCashFlow === 0)}
        emptyText="No billed invoices, payments, or expenses in this date range."
        table={
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--color-border)] text-left text-xs text-[var(--color-text-secondary)]">
                  <th className="py-2 pr-3 font-medium">Period</th>
                  <th className="py-2 pr-3 font-medium text-right">Billed</th>
                  <th className="py-2 pr-3 font-medium text-right">Collected</th>
                  <th className="py-2 pr-3 font-medium text-right">Expenses</th>
                  <th className="py-2 font-medium text-right">Net</th>
                </tr>
              </thead>
              <tbody>
                {cashFlowSeries.map((pt) => (
                  <tr key={pt.bucket} className="border-b border-[var(--color-border)]/60">
                    <td className="py-2 pr-3 font-medium text-[var(--color-text-primary)]">
                      {pt.label}
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums">
                      {formatMoney(pt.billed, currency)}
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums text-emerald-700 dark:text-emerald-400">
                      {formatMoney(pt.collected, currency)}
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums">
                      {formatMoney(pt.expenses, currency)}
                    </td>
                    <td className="py-2 text-right font-semibold tabular-nums">
                      {formatMoney(pt.net, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        }
      >
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--color-text-secondary)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-emerald-600 dark:bg-emerald-500" />
              Collected
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" />
              Expenses
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[var(--color-primary)]/40" />
              Billed
            </span>
          </div>
          <div className="overflow-x-auto pb-2">
            <div
              className="flex items-end gap-2 min-w-[480px] h-48 pt-4 border-b border-[var(--color-border)]"
              role="img"
              aria-label="Bar chart of collected revenue, expenses, and billed totals over time"
            >
              {cashFlowSeries.map((pt) => {
                const colH =
                  maxCashFlow > 0 ? Math.round((Math.max(0, pt.collected) / maxCashFlow) * 140) : 0;
                const expH =
                  maxCashFlow > 0 ? Math.round((Math.max(0, pt.expenses) / maxCashFlow) * 140) : 0;
                const billH =
                  maxCashFlow > 0 ? Math.round((Math.max(0, pt.billed) / maxCashFlow) * 140) : 0;
                return (
                  <div
                    key={pt.bucket}
                    className="flex-1 min-w-[28px] flex flex-col items-center justify-end gap-1 group"
                    title={`${pt.label}: Collected ${formatMoney(pt.collected, currency)} · Expenses ${formatMoney(pt.expenses, currency)} · Billed ${formatMoney(pt.billed, currency)}`}
                  >
                    <div className="w-full flex items-end justify-center gap-0.5 h-[144px]">
                      <div
                        className="w-2 rounded-t bg-[var(--color-primary)]/40"
                        style={{
                          height: `${pt.billed > 0 ? Math.max(4, billH) : 0}px`,
                        }}
                      />
                      <div
                        className="w-2.5 rounded-t bg-emerald-600 dark:bg-emerald-500"
                        style={{
                          height: `${pt.collected > 0 ? Math.max(4, colH) : 0}px`,
                        }}
                      />
                      <div
                        className="w-2 rounded-t bg-amber-500"
                        style={{
                          height: `${pt.expenses > 0 ? Math.max(4, expH) : 0}px`,
                        }}
                      />
                    </div>
                    <span className="text-[10px] text-[var(--color-text-secondary)] truncate max-w-full">
                      {pt.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </ChartCard>

      {/* Two-column analytics grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Receivables Aging */}
        <ChartCard
          title="Outstanding Receivables Aging"
          insight={`Current open balance total: ${formatMoney(receivablesAging.totalOutstanding, currency)} across 30/60/90+ day buckets.`}
          empty={receivablesAging.totalOutstanding === 0}
          emptyText="No unpaid invoice balances right now."
          table={
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--color-border)] text-left text-xs text-[var(--color-text-secondary)]">
                  <th className="py-2 font-medium">Bucket</th>
                  <th className="py-2 font-medium text-right">Invoices</th>
                  <th className="py-2 font-medium text-right">Balance</th>
                </tr>
              </thead>
              <tbody>
                {receivablesAging.buckets.map((b) => (
                  <tr key={b.bucket} className="border-b border-[var(--color-border)]/60">
                    <td className="py-2 font-medium">{b.label}</td>
                    <td className="py-2 text-right tabular-nums">{b.count}</td>
                    <td className="py-2 text-right font-semibold tabular-nums">
                      {formatMoney(b.amount, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          }
        >
          <HorizontalBarList
            items={receivablesAging.buckets.map((b) => ({
              key: b.bucket,
              label: b.label,
              secondaryLabel: `(${b.count} inv)`,
              value: b.amount,
              formattedValue: formatMoney(b.amount, currency),
              tone:
                b.bucket === 'days90Plus'
                  ? 'danger'
                  : b.bucket === 'days61_90' || b.bucket === 'days31_60'
                    ? 'warning'
                    : 'primary',
            }))}
          />
        </ChartCard>

        {/* Revenue by Dentist */}
        <ChartCard
          title="Revenue by Dentist"
          insight="Billed vs collected production attributed by visit or treatment plan dentist."
          empty={report.revenueByDentist.length === 0}
          table={
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--color-border)] text-left text-xs text-[var(--color-text-secondary)]">
                  <th className="py-2 font-medium">Dentist</th>
                  <th className="py-2 font-medium text-right">Invoices</th>
                  <th className="py-2 font-medium text-right">Billed</th>
                  <th className="py-2 font-medium text-right">Collected</th>
                </tr>
              </thead>
              <tbody>
                {report.revenueByDentist.map((d) => (
                  <tr
                    key={d.dentistId ?? 'unassigned'}
                    className="border-b border-[var(--color-border)]/60"
                  >
                    <td className="py-2 font-medium">{d.dentistName}</td>
                    <td className="py-2 text-right tabular-nums">{d.invoiceCount}</td>
                    <td className="py-2 text-right tabular-nums">
                      {formatMoney(d.billed, currency)}
                    </td>
                    <td className="py-2 text-right font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                      {formatMoney(d.collected, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          }
        >
          <HorizontalBarList
            items={report.revenueByDentist.map((d) => ({
              key: d.dentistId ?? 'unassigned',
              label: d.dentistName,
              secondaryLabel: `(${d.invoiceCount} inv)`,
              value: d.billed,
              formattedValue: `${formatMoney(d.collected, currency)} / ${formatMoney(d.billed, currency)}`,
              tone: 'primary',
            }))}
          />
        </ChartCard>

        {/* Expenses by Category & Vendor */}
        <ChartCard
          title="Expenses by Category"
          insight={
            period.dentistId
              ? 'Clear dentist filter to view clinic operating expenses.'
              : `Total ${formatMoney(kpis.expensesTotal, currency)} across ${report.expenseByCategory.length} categories.`
          }
          empty={report.expenseByCategory.length === 0}
          table={
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--color-border)] text-left text-xs text-[var(--color-text-secondary)]">
                  <th className="py-2 font-medium">Category</th>
                  <th className="py-2 font-medium text-right">Entries</th>
                  <th className="py-2 font-medium text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {report.expenseByCategory.map((e) => (
                  <tr key={e.category} className="border-b border-[var(--color-border)]/60">
                    <td className="py-2 font-medium">{EXPENSE_CATEGORY_LABELS[e.category]}</td>
                    <td className="py-2 text-right tabular-nums">{e.count}</td>
                    <td className="py-2 text-right font-semibold tabular-nums">
                      {formatMoney(e.amount, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          }
        >
          <div className="space-y-4">
            <HorizontalBarList
              items={report.expenseByCategory.map((e) => ({
                key: e.category,
                label: EXPENSE_CATEGORY_LABELS[e.category],
                secondaryLabel: `(${e.count})`,
                value: e.amount,
                formattedValue: formatMoney(e.amount, currency),
                tone: 'warning',
              }))}
            />
            {report.expenseByVendor.length > 0 ? (
              <div className="pt-3 border-t border-[var(--color-border)]">
                <p className="text-xs font-medium text-[var(--color-text-secondary)] mb-2">
                  Top Vendors
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {report.expenseByVendor.slice(0, 5).map((v) => (
                    <Badge key={v.vendorName} tone="neutral">
                      {v.vendorName}: {formatMoney(v.amount, currency)}
                    </Badge>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </ChartCard>

        {/* Top Billed Procedures & Payment Mix */}
        <ChartCard
          title="Revenue by Procedure"
          insight="Highest-earning procedure items billed during this period."
          empty={report.revenueByProcedure.length === 0}
          table={
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--color-border)] text-left text-xs text-[var(--color-text-secondary)]">
                  <th className="py-2 font-medium">Procedure</th>
                  <th className="py-2 font-medium text-right">Qty</th>
                  <th className="py-2 font-medium text-right">Billed</th>
                </tr>
              </thead>
              <tbody>
                {report.revenueByProcedure.map((p) => (
                  <tr
                    key={`${p.procedureCode}-${p.procedureName}`}
                    className="border-b border-[var(--color-border)]/60"
                  >
                    <td className="py-2 font-medium">
                      {p.procedureCode} · {p.procedureName}
                    </td>
                    <td className="py-2 text-right tabular-nums">{p.count}</td>
                    <td className="py-2 text-right font-semibold tabular-nums">
                      {formatMoney(p.billed, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          }
        >
          <div className="space-y-4">
            <HorizontalBarList
              items={report.revenueByProcedure.slice(0, 6).map((p) => ({
                key: `${p.procedureCode}-${p.procedureName}`,
                label: `${p.procedureCode} · ${p.procedureName}`,
                secondaryLabel: `(×${p.count})`,
                value: p.billed,
                formattedValue: formatMoney(p.billed, currency),
                tone: 'success',
              }))}
            />
            {report.paymentMethodBreakdown.length > 0 ? (
              <div className="pt-3 border-t border-[var(--color-border)]">
                <p className="text-xs font-medium text-[var(--color-text-secondary)] mb-2">
                  Collections by Payment Method
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {report.paymentMethodBreakdown.map((pm) => (
                    <Badge key={pm.method} tone="info">
                      {PAYMENT_METHOD_LABELS[pm.method]}: {formatMoney(pm.netAmount, currency)}
                    </Badge>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </ChartCard>
      </div>

      {/* Top Open Receivables Table */}
      {receivablesAging.topDebtors.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Top Open &amp; Overdue Balances</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--color-border)] text-left text-xs text-[var(--color-text-secondary)]">
                  <th className="py-2 pr-3 font-medium">Patient</th>
                  <th className="py-2 pr-3 font-medium">Invoice</th>
                  <th className="py-2 pr-3 font-medium">Due Date</th>
                  <th className="py-2 pr-3 font-medium">Aging</th>
                  <th className="py-2 font-medium text-right">Balance Due</th>
                </tr>
              </thead>
              <tbody>
                {receivablesAging.topDebtors.map((d) => (
                  <tr key={d.invoiceId} className="border-b border-[var(--color-border)]/60">
                    <td className="py-2.5 pr-3">
                      <Link
                        href={`/patients/${d.patientId}`}
                        className="font-medium text-[var(--color-primary-dark)] dark:text-[var(--color-primary)] hover:underline"
                      >
                        {d.patientName}
                      </Link>
                      <span className="ml-1.5 text-xs text-[var(--color-text-secondary)]">
                        ({d.chartNumber})
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-xs">{d.invoiceNumber}</td>
                    <td className="py-2.5 pr-3 tabular-nums">{d.dueDate ?? '—'}</td>
                    <td className="py-2.5 pr-3">
                      <Badge
                        tone={
                          d.bucket === 'days90Plus'
                            ? 'danger'
                            : d.daysPastDue > 0
                              ? 'warning'
                              : 'neutral'
                        }
                      >
                        {d.daysPastDue > 0 ? `${d.daysPastDue}d past due` : 'Current'}
                      </Badge>
                    </td>
                    <td className="py-2.5 text-right font-semibold tabular-nums text-[var(--color-danger)]">
                      {formatMoney(d.balanceDue, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
