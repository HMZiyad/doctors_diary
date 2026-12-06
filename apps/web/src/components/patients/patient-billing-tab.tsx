'use client';

import * as React from 'react';
import { formatMoney, type InvoiceRecord, type ToothNumberingSystem } from '@dental-crm/shared';
import {
  AlertBanner,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  SkeletonCard,
} from '@dental-crm/ui';
import { CreditCard, Edit, Eye, Plus, Receipt } from 'lucide-react';
import { InvoiceDetailSheet } from '@/components/billing/invoice-detail-sheet';
import { InvoiceFormSheet } from '@/components/billing/invoice-form-sheet';
import { RecordPaymentSheet } from '@/components/billing/record-payment-sheet';
import { InvoiceStatusBadge } from '@/components/billing/billing-status';
import { billingApi } from '@/lib/api';

export function PatientBillingTab({
  patientId,
  patientName,
  patientChartNumber,
  clinicName,
  currency,
  numberingSystem,
  canWrite,
  canVoid,
  canEditPrices,
  onBalanceChanged,
}: {
  patientId: string;
  patientName: string;
  patientChartNumber: string;
  clinicName: string;
  currency: string;
  numberingSystem: ToothNumberingSystem;
  canWrite: boolean;
  canVoid: boolean;
  canEditPrices: boolean;
  onBalanceChanged?: (balanceDue: number) => void;
}) {
  const [invoices, setInvoices] = React.useState<InvoiceRecord[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const [formOpen, setFormOpen] = React.useState(false);
  const [editingDraft, setEditingDraft] = React.useState<InvoiceRecord | null>(null);
  const [detailInvoice, setDetailInvoice] = React.useState<InvoiceRecord | null>(null);
  const [paymentInvoice, setPaymentInvoice] = React.useState<InvoiceRecord | null>(null);

  const loadInvoices = React.useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await billingApi.listPatientInvoices(patientId);
      setInvoices(list);
      const totalDue = list.reduce(
        (sum, inv) =>
          inv.status === 'issued' || inv.status === 'partially_paid' ? sum + inv.balanceDue : sum,
        0,
      );
      onBalanceChanged?.(totalDue);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load invoices.');
    } finally {
      setLoading(false);
    }
  }, [patientId, onBalanceChanged]);

  React.useEffect(() => {
    void loadInvoices();
  }, [loadInvoices]);

  const handleInvoiceSync = (updated: InvoiceRecord) => {
    setInvoices((prev) => {
      const exists = prev.some((i) => i.id === updated.id);
      const next = exists
        ? prev.map((i) => (i.id === updated.id ? updated : i))
        : [updated, ...prev];
      const totalDue = next.reduce(
        (sum, inv) =>
          inv.status === 'issued' || inv.status === 'partially_paid' ? sum + inv.balanceDue : sum,
        0,
      );
      onBalanceChanged?.(totalDue);
      return next;
    });
    setDetailInvoice((prev) => (prev?.id === updated.id ? updated : prev));
  };

  if (loading) return <SkeletonCard />;

  const totalDue = invoices.reduce(
    (sum, inv) =>
      inv.status === 'issued' || inv.status === 'partially_paid' ? sum + inv.balanceDue : sum,
    0,
  );
  const totalPaid = invoices.reduce((sum, inv) => sum + inv.amountPaid, 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-[var(--color-text-secondary)]">Outstanding Balance</p>
              <p
                className={`text-2xl font-bold tabular-nums mt-0.5 ${
                  totalDue > 0
                    ? 'text-[var(--color-danger)]'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {formatMoney(totalDue, currency)}
              </p>
            </div>
            {canWrite ? (
              <Button
                onClick={() => {
                  setEditingDraft(null);
                  setFormOpen(true);
                }}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                New Invoice
              </Button>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-[var(--color-text-secondary)]">Total Paid to Date</p>
            <p className="text-2xl font-bold tabular-nums mt-0.5">
              {formatMoney(totalPaid, currency)}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Invoices &amp; Payments</CardTitle>
          <CardDescription>
            Invoices generated from visits, treatment plans, and installment schedules.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {errorMsg ? (
            <AlertBanner tone="danger">{errorMsg}</AlertBanner>
          ) : invoices.length === 0 ? (
            <EmptyState
              icon={<Receipt className="h-6 w-6" aria-hidden="true" />}
              title="No invoices yet"
              description="Create an invoice from a completed visit, treatment plan, or procedure."
              action={
                canWrite ? (
                  <Button
                    onClick={() => {
                      setEditingDraft(null);
                      setFormOpen(true);
                    }}
                  >
                    + Create First Invoice
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <ul className="space-y-3">
              {invoices.map((inv) => {
                const canPay =
                  canWrite &&
                  (inv.status === 'issued' || inv.status === 'partially_paid') &&
                  inv.balanceDue > 0;
                return (
                  <li
                    key={inv.id}
                    className="rounded-[var(--radius-control)] border border-[var(--color-border)] p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-sm">{inv.invoiceNumber}</span>
                        <InvoiceStatusBadge status={inv.status} isOverdue={inv.isOverdue} />
                        {inv.installmentPlan ? (
                          <span className="text-xs text-[var(--color-text-secondary)]">
                            · {inv.installmentPlan.installmentCount} installments
                          </span>
                        ) : null}
                      </div>
                      <p className="text-xs text-[var(--color-text-secondary)]">
                        {inv.items.length} item(s)
                        {inv.dueDate ? ` · Due ${inv.dueDate}` : ''}
                        {' · '}Total{' '}
                        <span className="font-medium tabular-nums">
                          {formatMoney(inv.total, inv.currency)}
                        </span>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <div className="text-right mr-2">
                        <p className="text-[11px] text-[var(--color-text-secondary)]">Balance</p>
                        <p
                          className={`text-sm font-bold tabular-nums ${
                            inv.balanceDue > 0 ? 'text-[var(--color-danger)]' : ''
                          }`}
                        >
                          {formatMoney(inv.balanceDue, inv.currency)}
                        </p>
                      </div>
                      <Button size="sm" variant="secondary" onClick={() => setDetailInvoice(inv)}>
                        <Eye className="h-4 w-4" aria-hidden="true" />
                        View
                      </Button>
                      {canWrite && inv.status === 'draft' ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setEditingDraft(inv);
                            setFormOpen(true);
                          }}
                        >
                          <Edit className="h-4 w-4" aria-hidden="true" />
                          Edit
                        </Button>
                      ) : null}
                      {canPay ? (
                        <Button size="sm" onClick={() => setPaymentInvoice(inv)}>
                          <CreditCard className="h-4 w-4" aria-hidden="true" />
                          Record Payment
                        </Button>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      <InvoiceFormSheet
        open={formOpen}
        onOpenChange={setFormOpen}
        initialPatient={{ id: patientId, name: patientName, chartNumber: patientChartNumber }}
        editingDraft={editingDraft}
        currency={currency}
        numberingSystem={numberingSystem}
        canEditPrices={canEditPrices}
        onSaved={handleInvoiceSync}
      />

      <InvoiceDetailSheet
        open={Boolean(detailInvoice)}
        onOpenChange={(v) => {
          if (!v) setDetailInvoice(null);
        }}
        invoice={detailInvoice}
        clinicName={clinicName}
        numberingSystem={numberingSystem}
        canWrite={canWrite}
        canVoid={canVoid}
        onUpdated={handleInvoiceSync}
        onRequestPayment={(inv) => {
          setPaymentInvoice(inv);
        }}
      />

      <RecordPaymentSheet
        open={Boolean(paymentInvoice)}
        onOpenChange={(v) => {
          if (!v) setPaymentInvoice(null);
        }}
        invoice={paymentInvoice}
        clinicName={clinicName}
        onRecorded={(updatedInv) => {
          handleInvoiceSync(updatedInv);
        }}
      />
    </div>
  );
}
