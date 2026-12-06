'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  formatMinorForInput,
  formatMoney,
  parseMajorToMinorUnits,
  type BillingSummaryStats,
  type DailyCashSummaryResponse,
  type InvoiceRecord,
  type InvoiceStatus,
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
  NoPermissionState,
  SkeletonCard,
  useToast,
} from '@dental-crm/ui';
import {
  AlertCircle,
  Banknote,
  CheckCircle2,
  CreditCard,
  Eye,
  Lock,
  Plus,
  Receipt,
  Search,
} from 'lucide-react';
import { InvoiceDetailSheet } from '@/components/billing/invoice-detail-sheet';
import { InvoiceFormSheet } from '@/components/billing/invoice-form-sheet';
import { RecordPaymentSheet } from '@/components/billing/record-payment-sheet';
import { InvoiceStatusBadge } from '@/components/billing/billing-status';
import { billingApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';

type BillingViewTab = 'invoices' | 'cash_closing';

export default function BillingPage() {
  const { clinic, can } = useAuth();
  const { toast } = useToast();

  const canRead = can('billing:read');
  const canWrite = can('billing:write');
  const canVoid = can('billing:void');
  const canEditPrices = can('billing:edit_prices');

  const [activeTab, setActiveTab] = React.useState<BillingViewTab>('invoices');
  const [summary, setSummary] = React.useState<BillingSummaryStats | null>(null);
  const [invoices, setInvoices] = React.useState<InvoiceRecord[]>([]);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<string>('all');
  const [loading, setLoading] = React.useState(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const [createOpen, setCreateOpen] = React.useState(false);
  const [detailInvoice, setDetailInvoice] = React.useState<InvoiceRecord | null>(null);
  const [paymentInvoice, setPaymentInvoice] = React.useState<InvoiceRecord | null>(null);

  // Daily Cash Closing State
  const [closingDate, setClosingDate] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [cashSummary, setCashSummary] = React.useState<DailyCashSummaryResponse | null>(null);
  const [countedCashInput, setCountedCashInput] = React.useState('0.00');
  const [closingNotes, setClosingNotes] = React.useState('');
  const [closingCash, setClosingCash] = React.useState(false);

  const currency = summary?.currency ?? clinic?.currency ?? 'BDT';

  const loadBilling = React.useCallback(async () => {
    if (!canRead) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const [sum, invRes] = await Promise.all([
        billingApi.summary(),
        billingApi.listInvoices({
          query: searchQuery.trim() || undefined,
          status:
            statusFilter !== 'all' && statusFilter !== 'overdue'
              ? (statusFilter as InvoiceStatus)
              : undefined,
          overdueOnly: statusFilter === 'overdue' ? true : undefined,
          limit: 50,
        }),
      ]);
      setSummary(sum);
      setInvoices(invRes.items);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load billing data.');
    } finally {
      setLoading(false);
    }
  }, [canRead, searchQuery, statusFilter]);

  const loadCashClosing = React.useCallback(async () => {
    if (!canRead) return;
    try {
      const data = await billingApi.getCashClosing(closingDate);
      setCashSummary(data);
      setCountedCashInput(
        formatMinorForInput(
          data.closing ? data.closing.countedCash : data.expectedCash,
          data.currency,
        ),
      );
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : 'Unable to load cash summary.',
        tone: 'danger',
      });
    }
  }, [canRead, closingDate, toast]);

  React.useEffect(() => {
    void loadBilling();
  }, [loadBilling]);

  React.useEffect(() => {
    if (activeTab === 'cash_closing') {
      void loadCashClosing();
    }
  }, [activeTab, loadCashClosing]);

  if (!canRead) {
    return <NoPermissionState area="billing and payments" />;
  }

  const handleCloseRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cashSummary) return;
    let countedMinor = 0;
    try {
      countedMinor = parseMajorToMinorUnits(countedCashInput, cashSummary.currency);
    } catch {
      toast({ title: 'Enter counted cash as a valid number (e.g. 250.00)', tone: 'danger' });
      return;
    }
    if (countedMinor < 0) {
      toast({ title: 'Counted cash cannot be negative', tone: 'danger' });
      return;
    }

    setClosingCash(true);
    try {
      await billingApi.closeCashRegister({
        date: closingDate,
        countedCash: countedMinor,
        notes: closingNotes.trim() || null,
      });
      toast({ title: `Cash register closed for ${closingDate}`, tone: 'success' });
      await loadCashClosing();
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : 'Unable to close cash register.',
        tone: 'danger',
      });
    } finally {
      setClosingCash(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-semibold text-[var(--color-text-primary)]">
            Billing &amp; Payments
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Invoices, idempotent partial payments, installment schedules, and daily till closing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canWrite ? (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              New Invoice
            </Button>
          ) : null}
        </div>
      </div>

      {/* Summary KPI Cards */}
      {summary ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-[var(--color-text-secondary)]">Collected Today</p>
              <p className="text-2xl font-bold tabular-nums mt-0.5 text-emerald-700 dark:text-emerald-400">
                {formatMoney(summary.todayCollected, currency)}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-[var(--color-text-secondary)]">Collected This Month</p>
              <p className="text-2xl font-bold tabular-nums mt-0.5">
                {formatMoney(summary.monthCollected, currency)}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-[var(--color-text-secondary)]">Outstanding Dues</p>
              <p className="text-2xl font-bold tabular-nums mt-0.5 text-[var(--color-danger)]">
                {formatMoney(summary.totalOutstanding, currency)}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-[var(--color-text-secondary)]">Overdue Invoices</p>
              <p className="text-2xl font-bold tabular-nums mt-0.5">
                {summary.overdueCount}
                <span className="text-xs font-normal text-[var(--color-text-secondary)] ml-1.5">
                  / {summary.openInvoicesCount} open
                </span>
              </p>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* Section Tabs */}
      <div className="flex items-center gap-2 border-b border-[var(--color-border)] pb-1">
        <button
          type="button"
          onClick={() => setActiveTab('invoices')}
          className={`min-h-[44px] px-4 rounded-t-[var(--radius-control)] inline-flex items-center gap-2 text-sm font-medium border-b-2 transition-colors ${
            activeTab === 'invoices'
              ? 'border-[var(--color-primary)] text-[var(--color-primary-dark)] dark:text-[var(--color-primary)] bg-[var(--color-primary-soft)]/50'
              : 'border-transparent text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
          }`}
        >
          <Receipt className="h-4 w-4" aria-hidden="true" />
          <span>Invoices &amp; Payments</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('cash_closing')}
          className={`min-h-[44px] px-4 rounded-t-[var(--radius-control)] inline-flex items-center gap-2 text-sm font-medium border-b-2 transition-colors ${
            activeTab === 'cash_closing'
              ? 'border-[var(--color-primary)] text-[var(--color-primary-dark)] dark:text-[var(--color-primary)] bg-[var(--color-primary-soft)]/50'
              : 'border-transparent text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
          }`}
        >
          <Banknote className="h-4 w-4" aria-hidden="true" />
          <span>Daily Cash Closing</span>
        </button>
      </div>

      {activeTab === 'invoices' ? (
        <Card>
          <CardHeader className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search
                  className="h-4 w-4 text-[var(--color-text-secondary)] absolute left-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <Input
                  type="search"
                  className="pl-9"
                  placeholder="Search by INV-1001, patient name, or chart #…"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: 'all', label: 'All' },
                  { id: 'overdue', label: 'Overdue' },
                  { id: 'issued', label: 'Due' },
                  { id: 'partially_paid', label: 'Partial' },
                  { id: 'paid', label: 'Paid' },
                  { id: 'draft', label: 'Draft' },
                  { id: 'void', label: 'Void' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStatusFilter(f.id)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                      statusFilter === f.id
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)] text-[var(--color-primary-dark)] dark:text-[var(--color-primary)]'
                        : 'border-[var(--color-border)] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-subtle)]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
          </CardHeader>

          <CardContent>
            {errorMsg ? <AlertBanner tone="danger">{errorMsg}</AlertBanner> : null}
            {loading ? (
              <SkeletonCard />
            ) : invoices.length === 0 ? (
              <EmptyState
                icon={<Receipt className="h-6 w-6" aria-hidden="true" />}
                title="No invoices match your filter"
                description="Create a new invoice or clear your search criteria."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="border-b border-[var(--color-border)] text-xs text-[var(--color-text-secondary)]">
                    <tr>
                      <th className="text-left py-2.5 px-2 font-medium">Invoice #</th>
                      <th className="text-left py-2.5 px-2 font-medium">Patient</th>
                      <th className="text-left py-2.5 px-2 font-medium">Status</th>
                      <th className="text-right py-2.5 px-2 font-medium">Total</th>
                      <th className="text-right py-2.5 px-2 font-medium">Balance Due</th>
                      <th className="text-right py-2.5 px-2 font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border)]">
                    {invoices.map((inv) => {
                      const canPay =
                        canWrite &&
                        (inv.status === 'issued' || inv.status === 'partially_paid') &&
                        inv.balanceDue > 0;
                      return (
                        <tr key={inv.id} className="hover:bg-[var(--color-surface-subtle)]/50">
                          <td className="py-3 px-2 font-medium whitespace-nowrap">
                            <div>{inv.invoiceNumber}</div>
                            {inv.dueDate ? (
                              <div className="text-xs text-[var(--color-text-secondary)]">
                                Due {inv.dueDate}
                              </div>
                            ) : null}
                          </td>
                          <td className="py-3 px-2">
                            <Link
                              href={`/patients/${inv.patientId}`}
                              className="font-medium hover:underline text-[var(--color-text-primary)]"
                            >
                              {inv.patientName}
                            </Link>
                            <div className="text-xs text-[var(--color-text-secondary)]">
                              {inv.patientChartNumber}
                            </div>
                          </td>
                          <td className="py-3 px-2">
                            <InvoiceStatusBadge status={inv.status} isOverdue={inv.isOverdue} />
                          </td>
                          <td className="py-3 px-2 text-right tabular-nums">
                            {formatMoney(inv.total, inv.currency)}
                          </td>
                          <td
                            className={`py-3 px-2 text-right font-semibold tabular-nums ${
                              inv.balanceDue > 0 ? 'text-[var(--color-danger)]' : ''
                            }`}
                          >
                            {formatMoney(inv.balanceDue, inv.currency)}
                          </td>
                          <td className="py-3 px-2 text-right whitespace-nowrap space-x-1.5">
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => setDetailInvoice(inv)}
                            >
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              View
                            </Button>
                            {canPay ? (
                              <Button size="sm" onClick={() => setPaymentInvoice(inv)}>
                                <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
                                Pay
                              </Button>
                            ) : null}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      ) : (
        /* Daily Cash Closing Tab */
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>Daily Cash Closing &amp; Till Reconciliation</CardTitle>
              <CardDescription>
                Reconcile cash drawer expectations against counted cash and non-cash methods.
              </CardDescription>
            </div>
            <input
              type="date"
              aria-label="Closing date"
              value={closingDate}
              onChange={(e) => {
                if (e.target.value) setClosingDate(e.target.value);
              }}
              className="min-h-[40px] rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-bg)] px-3 text-sm"
            />
          </CardHeader>
          <CardContent className="space-y-5">
            {!cashSummary ? (
              <SkeletonCard />
            ) : (
              <>
                <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                  <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] p-3">
                    <p className="text-xs text-[var(--color-text-secondary)]">Expected Cash</p>
                    <p className="text-lg font-bold tabular-nums mt-0.5">
                      {formatMoney(cashSummary.expectedCash, cashSummary.currency)}
                    </p>
                  </div>
                  <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] p-3">
                    <p className="text-xs text-[var(--color-text-secondary)]">Card Total</p>
                    <p className="text-lg font-semibold tabular-nums mt-0.5">
                      {formatMoney(cashSummary.cardTotal, cashSummary.currency)}
                    </p>
                  </div>
                  <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] p-3">
                    <p className="text-xs text-[var(--color-text-secondary)]">Bank Transfer</p>
                    <p className="text-lg font-semibold tabular-nums mt-0.5">
                      {formatMoney(cashSummary.bankTransferTotal, cashSummary.currency)}
                    </p>
                  </div>
                  <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] p-3">
                    <p className="text-xs text-[var(--color-text-secondary)]">Mobile Wallet</p>
                    <p className="text-lg font-semibold tabular-nums mt-0.5">
                      {formatMoney(cashSummary.mobileWalletTotal, cashSummary.currency)}
                    </p>
                  </div>
                  <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] p-3 bg-[var(--color-surface-subtle)]">
                    <p className="text-xs text-[var(--color-text-secondary)]">
                      Net Collected ({cashSummary.paymentCount} txns)
                    </p>
                    <p className="text-lg font-bold tabular-nums mt-0.5 text-emerald-700 dark:text-emerald-400">
                      {formatMoney(cashSummary.netTotal, cashSummary.currency)}
                    </p>
                  </div>
                </div>

                {cashSummary.closing ? (
                  <AlertBanner tone="info" title={`Register closed for ${cashSummary.date}`}>
                    <div className="space-y-1 text-sm">
                      <p>
                        Counted Cash:{' '}
                        <strong className="tabular-nums">
                          {formatMoney(cashSummary.closing.countedCash, cashSummary.currency)}
                        </strong>{' '}
                        · Expected:{' '}
                        <strong className="tabular-nums">
                          {formatMoney(cashSummary.closing.expectedCash, cashSummary.currency)}
                        </strong>{' '}
                        · Variance:{' '}
                        <Badge
                          tone={cashSummary.closing.variance === 0 ? 'success' : 'warning'}
                          icon={
                            cashSummary.closing.variance === 0 ? (
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                            )
                          }
                        >
                          {formatMoney(cashSummary.closing.variance, cashSummary.currency)}
                        </Badge>
                      </p>
                      <p className="text-xs">
                        Closed by {cashSummary.closing.closedByName ?? 'Staff'} on{' '}
                        {new Date(cashSummary.closing.closedAt).toLocaleString()}
                        {cashSummary.closing.notes ? ` · ${cashSummary.closing.notes}` : ''}
                      </p>
                    </div>
                  </AlertBanner>
                ) : canWrite ? (
                  <form
                    onSubmit={(e) => void handleCloseRegister(e)}
                    className="rounded-[var(--radius-control)] border border-[var(--color-border)] p-4 space-y-4 max-w-xl"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <FormField
                        id="close-counted"
                        label={`Counted Drawer Cash (${cashSummary.currency})`}
                        required
                      >
                        <Input
                          id="close-counted"
                          inputMode="decimal"
                          className="text-right tabular-nums font-semibold"
                          value={countedCashInput}
                          onChange={(e) => setCountedCashInput(e.target.value)}
                          required
                        />
                      </FormField>
                      <FormField id="close-notes" label="Reconciliation Notes">
                        <Input
                          id="close-notes"
                          placeholder="Cash drawer verified & sealed"
                          value={closingNotes}
                          onChange={(e) => setClosingNotes(e.target.value)}
                        />
                      </FormField>
                    </div>
                    <Button type="submit" loading={closingCash}>
                      <Lock className="h-4 w-4" aria-hidden="true" />
                      Close &amp; Lock Till for {cashSummary.date}
                    </Button>
                  </form>
                ) : (
                  <p className="text-sm text-[var(--color-text-secondary)]">
                    Cash register for {cashSummary.date} is still open.
                  </p>
                )}
              </>
            )}
          </CardContent>
        </Card>
      )}

      <InvoiceFormSheet
        open={createOpen}
        onOpenChange={setCreateOpen}
        currency={currency}
        numberingSystem={clinic?.toothNumberingSystem ?? 'FDI'}
        canEditPrices={canEditPrices}
        onSaved={() => {
          void loadBilling();
        }}
      />

      <InvoiceDetailSheet
        open={Boolean(detailInvoice)}
        onOpenChange={(v) => {
          if (!v) setDetailInvoice(null);
        }}
        invoice={detailInvoice}
        clinicName={clinic?.name ?? 'Dental Clinic'}
        numberingSystem={clinic?.toothNumberingSystem ?? 'FDI'}
        canWrite={canWrite}
        canVoid={canVoid}
        onUpdated={(updated) => {
          setDetailInvoice(updated);
          void loadBilling();
        }}
        onRequestPayment={(inv) => setPaymentInvoice(inv)}
      />

      <RecordPaymentSheet
        open={Boolean(paymentInvoice)}
        onOpenChange={(v) => {
          if (!v) setPaymentInvoice(null);
        }}
        invoice={paymentInvoice}
        clinicName={clinic?.name ?? 'Dental Clinic'}
        onRecorded={(updated) => {
          setDetailInvoice((prev) => (prev?.id === updated.id ? updated : prev));
          void loadBilling();
        }}
      />
    </div>
  );
}
