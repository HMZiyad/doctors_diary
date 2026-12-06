'use client';

import * as React from 'react';
import {
  PAYMENT_METHOD_LABELS,
  formatMoney,
  formatToothCode,
  type FdiToothCode,
  type InvoiceRecord,
  type PaymentRecord,
  type ToothNumberingSystem,
} from '@dental-crm/shared';
import {
  AlertBanner,
  Badge,
  Button,
  FormField,
  Input,
  ResponsiveSheet,
  useToast,
} from '@dental-crm/ui';
import { Ban, CalendarClock, CreditCard, Printer, RotateCcw, Send } from 'lucide-react';
import { billingApi } from '@/lib/api';
import { InstallmentStatusBadge, InvoiceStatusBadge } from './billing-status';

export function InvoiceDetailSheet({
  open,
  onOpenChange,
  invoice,
  clinicName,
  numberingSystem,
  canWrite,
  canVoid,
  onUpdated,
  onRequestPayment,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  invoice: InvoiceRecord | null;
  clinicName: string;
  numberingSystem: ToothNumberingSystem;
  canWrite: boolean;
  canVoid: boolean;
  onUpdated: (invoice: InvoiceRecord) => void;
  onRequestPayment: (invoice: InvoiceRecord) => void;
}) {
  const { toast } = useToast();

  const [installmentOpen, setInstallmentOpen] = React.useState(false);
  const [instCount, setInstCount] = React.useState('3');
  const [instFirstDate, setInstFirstDate] = React.useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().slice(0, 10);
  });
  const [instInterval, setInstInterval] = React.useState('30');
  const [savingInst, setSavingInst] = React.useState(false);

  const [voidOpen, setVoidOpen] = React.useState(false);
  const [voidReason, setVoidReason] = React.useState('');
  const [voiding, setVoiding] = React.useState(false);

  const [reversingPayment, setReversingPayment] = React.useState<PaymentRecord | null>(null);
  const [reverseReason, setReverseReason] = React.useState('');
  const [reversing, setReversing] = React.useState(false);

  const [issuing, setIssuing] = React.useState(false);

  if (!invoice) return null;

  const currency = invoice.currency;
  const canPay =
    canWrite &&
    (invoice.status === 'issued' || invoice.status === 'partially_paid') &&
    invoice.balanceDue > 0;

  const handleIssueDraft = async () => {
    setIssuing(true);
    try {
      const updated = await billingApi.issueInvoice(invoice.id);
      onUpdated(updated);
      toast({ title: `${updated.invoiceNumber} issued`, tone: 'success' });
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : 'Unable to issue draft.',
        tone: 'danger',
      });
    } finally {
      setIssuing(false);
    }
  };

  const handleCreateInstallments = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingInst(true);
    try {
      const updated = await billingApi.createInstallmentPlan(invoice.id, {
        count: Number(instCount) || 3,
        firstDueDate: instFirstDate,
        intervalDays: Number(instInterval) || 30,
      });
      onUpdated(updated);
      setInstallmentOpen(false);
      toast({ title: 'Installment schedule created', tone: 'success' });
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : 'Unable to create installments.',
        tone: 'danger',
      });
    } finally {
      setSavingInst(false);
    }
  };

  const handleVoid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voidReason.trim()) return;
    setVoiding(true);
    try {
      const updated = await billingApi.voidInvoice(invoice.id, { reason: voidReason.trim() });
      onUpdated(updated);
      setVoidOpen(false);
      setVoidReason('');
      toast({ title: `${updated.invoiceNumber} voided`, tone: 'success' });
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : 'Unable to void invoice.',
        tone: 'danger',
      });
    } finally {
      setVoiding(false);
    }
  };

  const handleReversePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reversingPayment || !reverseReason.trim()) return;
    setReversing(true);
    try {
      const res = await billingApi.reversePayment(reversingPayment.id, {
        reason: reverseReason.trim(),
        idempotencyKey: crypto.randomUUID(),
      });
      onUpdated(res.invoice);
      setReversingPayment(null);
      setReverseReason('');
      toast({ title: `Reversal ${res.reversal.receiptNumber} posted`, tone: 'success' });
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : 'Unable to reverse payment.',
        tone: 'danger',
      });
    } finally {
      setReversing(false);
    }
  };

  return (
    <>
      <ResponsiveSheet
        open={open}
        onOpenChange={onOpenChange}
        title={`${invoice.invoiceNumber} · ${invoice.patientName ?? 'Patient'}`}
        description={`${clinicName} · Issued ${
          invoice.issuedAt ? new Date(invoice.issuedAt).toLocaleDateString() : 'Draft'
        }${invoice.dueDate ? ` · Due ${invoice.dueDate}` : ''}`}
      >
        <div className="space-y-5 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <InvoiceStatusBadge status={invoice.status} isOverdue={invoice.isOverdue} />
              {invoice.patientChartNumber ? (
                <Badge tone="neutral">{invoice.patientChartNumber}</Badge>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-2 print:hidden">
              <Button variant="secondary" size="sm" onClick={() => window.print()}>
                <Printer className="h-4 w-4" aria-hidden="true" />
                Print
              </Button>
              {canWrite && invoice.status === 'draft' ? (
                <Button size="sm" loading={issuing} onClick={() => void handleIssueDraft()}>
                  <Send className="h-4 w-4" aria-hidden="true" />
                  Issue Invoice
                </Button>
              ) : null}
              {canPay ? (
                <Button size="sm" onClick={() => onRequestPayment(invoice)}>
                  <CreditCard className="h-4 w-4" aria-hidden="true" />
                  Record Payment
                </Button>
              ) : null}
            </div>
          </div>

          {invoice.status === 'void' && invoice.voidReason ? (
            <AlertBanner tone="danger" title="Invoice Voided">
              Reason: {invoice.voidReason}
            </AlertBanner>
          ) : null}

          {/* Line Items Table */}
          <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] overflow-hidden">
            <table className="w-full text-xs">
              <thead className="bg-[var(--color-surface-subtle)] border-b border-[var(--color-border)]">
                <tr>
                  <th className="text-left px-3 py-2 font-medium">Procedure / Item</th>
                  <th className="text-right px-3 py-2 font-medium">Qty</th>
                  <th className="text-right px-3 py-2 font-medium">Fee</th>
                  <th className="text-right px-3 py-2 font-medium">Line Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {invoice.items.map((item) => (
                  <tr key={item.id}>
                    <td className="px-3 py-2">
                      <p className="font-medium text-[var(--color-text-primary)]">
                        {item.description}
                      </p>
                      {item.toothCode ? (
                        <p className="text-[var(--color-text-secondary)]">
                          Tooth {formatToothCode(item.toothCode as FdiToothCode, numberingSystem)}
                          {item.surface ? ` (${item.surface})` : ''}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{item.qty}</td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {formatMoney(item.unitPrice, currency)}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums">
                      {formatMoney(item.lineTotal, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Totals Summary (right-aligned tabular figures per UI/UX Doc 6.7) */}
            <div className="bg-[var(--color-surface-subtle)]/60 border-t border-[var(--color-border)] px-3 py-2.5 space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="text-[var(--color-text-secondary)]">Subtotal</span>
                <span className="tabular-nums">{formatMoney(invoice.subtotal, currency)}</span>
              </div>
              {invoice.discountTotal > 0 ? (
                <div className="flex justify-between">
                  <span className="text-[var(--color-text-secondary)]">Discounts</span>
                  <span className="tabular-nums text-emerald-700 dark:text-emerald-400">
                    -{formatMoney(invoice.discountTotal, currency)}
                  </span>
                </div>
              ) : null}
              {invoice.taxTotal > 0 ? (
                <div className="flex justify-between">
                  <span className="text-[var(--color-text-secondary)]">Tax</span>
                  <span className="tabular-nums">{formatMoney(invoice.taxTotal, currency)}</span>
                </div>
              ) : null}
              <div className="flex justify-between font-semibold text-sm pt-1 border-t border-[var(--color-border)]">
                <span>Total</span>
                <span className="tabular-nums">{formatMoney(invoice.total, currency)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--color-text-secondary)]">Paid to date</span>
                <span className="tabular-nums font-medium">
                  {formatMoney(invoice.amountPaid, currency)}
                </span>
              </div>
              <div className="flex justify-between font-bold text-sm">
                <span>Balance Due</span>
                <span
                  className={`tabular-nums ${
                    invoice.balanceDue > 0
                      ? 'text-[var(--color-danger)]'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {formatMoney(invoice.balanceDue, currency)}
                </span>
              </div>
            </div>
          </div>

          {/* Installment Schedule */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold flex items-center gap-1.5">
                <CalendarClock className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
                <span>Installment Schedule</span>
              </h3>
              {canWrite &&
              !invoice.installmentPlan &&
              invoice.status !== 'void' &&
              invoice.balanceDue > 0 ? (
                <Button size="sm" variant="secondary" onClick={() => setInstallmentOpen((v) => !v)}>
                  Create Schedule
                </Button>
              ) : null}
            </div>

            {installmentOpen ? (
              <form
                onSubmit={(e) => void handleCreateInstallments(e)}
                className="rounded-[var(--radius-control)] border border-[var(--color-border)] p-3 space-y-3"
              >
                <div className="grid grid-cols-3 gap-2">
                  <FormField id="inst-count" label="Installments">
                    <Input
                      id="inst-count"
                      type="number"
                      min={2}
                      max={24}
                      value={instCount}
                      onChange={(e) => setInstCount(e.target.value)}
                    />
                  </FormField>
                  <FormField id="inst-first" label="First Due Date">
                    <Input
                      id="inst-first"
                      type="date"
                      value={instFirstDate}
                      onChange={(e) => setInstFirstDate(e.target.value)}
                    />
                  </FormField>
                  <FormField id="inst-interval" label="Every (days)">
                    <Input
                      id="inst-interval"
                      type="number"
                      min={7}
                      max={90}
                      value={instInterval}
                      onChange={(e) => setInstInterval(e.target.value)}
                    />
                  </FormField>
                </div>
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => setInstallmentOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" size="sm" loading={savingInst}>
                    Split Into Installments
                  </Button>
                </div>
              </form>
            ) : null}

            {invoice.installmentPlan ? (
              <ul className="divide-y divide-[var(--color-border)] rounded-[var(--radius-control)] border border-[var(--color-border)] text-xs">
                {invoice.installmentPlan.items.map((inst) => (
                  <li key={inst.id} className="px-3 py-2 flex items-center justify-between gap-2">
                    <div>
                      <span className="font-medium">
                        #{inst.sequenceNo} · Due {inst.dueDate}
                      </span>
                      <span className="text-[var(--color-text-secondary)] ml-2 tabular-nums">
                        Paid {formatMoney(inst.amountPaid, currency)} /{' '}
                        {formatMoney(inst.amountDue, currency)}
                      </span>
                    </div>
                    <InstallmentStatusBadge status={inst.status} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-[var(--color-text-secondary)]">
                No installment schedule attached.
              </p>
            )}
          </div>

          {/* Payment Ledger Timeline */}
          <div className="space-y-2">
            <h3 className="font-semibold">Payment History (Immutable Ledger)</h3>
            {invoice.payments.length === 0 ? (
              <p className="text-xs text-[var(--color-text-secondary)]">
                No payments recorded yet.
              </p>
            ) : (
              <ul className="divide-y divide-[var(--color-border)] rounded-[var(--radius-control)] border border-[var(--color-border)] text-xs">
                {invoice.payments.map((p) => (
                  <li key={p.id} className="px-3 py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-medium">{p.receiptNumber}</span>
                        <Badge tone={p.kind === 'reversal' ? 'danger' : 'neutral'}>
                          {p.kind === 'reversal' ? 'Reversal' : PAYMENT_METHOD_LABELS[p.method]}
                        </Badge>
                        {p.isReversed ? <Badge tone="warning">Reversed</Badge> : null}
                      </div>
                      <p className="text-[var(--color-text-secondary)] mt-0.5">
                        {new Date(p.paidAt).toLocaleString()}
                        {p.recordedByName ? ` · by ${p.recordedByName}` : ''}
                        {p.notes ? ` · ${p.notes}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`font-semibold tabular-nums ${
                          p.amount < 0 ? 'text-[var(--color-danger)]' : ''
                        }`}
                      >
                        {formatMoney(p.amount, currency)}
                      </span>
                      {canVoid && p.kind === 'payment' && !p.isReversed ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setReverseReason('');
                            setReversingPayment(p);
                          }}
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          Reverse
                        </Button>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Destructive Owner Void */}
          {canVoid && invoice.status !== 'void' ? (
            <div className="pt-2 border-t border-[var(--color-border)] flex justify-end print:hidden">
              <Button
                variant="danger"
                size="sm"
                onClick={() => {
                  setVoidReason('');
                  setVoidOpen(true);
                }}
              >
                <Ban className="h-4 w-4" aria-hidden="true" />
                Void Invoice
              </Button>
            </div>
          ) : null}
        </div>
      </ResponsiveSheet>

      {/* Void Confirmation Dialog */}
      <ResponsiveSheet
        open={voidOpen}
        onOpenChange={setVoidOpen}
        desktopMode="dialog"
        title={`Void invoice ${invoice.invoiceNumber}?`}
        description={`${invoice.patientName}'s balance due (${formatMoney(
          invoice.balanceDue,
          currency,
        )}) will be zeroed and the invoice marked Void. Recorded payments must be reversed first.`}
      >
        <form onSubmit={(e) => void handleVoid(e)} className="space-y-4">
          <FormField id="void-inv-reason" label="Reason for voiding" required>
            <Input
              id="void-inv-reason"
              required
              placeholder="Patient cancelled procedure, billed in error…"
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
            />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setVoidOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" loading={voiding}>
              Void Invoice
            </Button>
          </div>
        </form>
      </ResponsiveSheet>

      {/* Reverse Payment Confirmation Dialog */}
      <ResponsiveSheet
        open={Boolean(reversingPayment)}
        onOpenChange={(v) => {
          if (!v) setReversingPayment(null);
        }}
        desktopMode="dialog"
        title={`Reverse receipt ${reversingPayment?.receiptNumber ?? ''}?`}
        description="Appends a permanent negative reversal entry so financial history remains auditable. The invoice balance will increase accordingly."
      >
        <form onSubmit={(e) => void handleReversePayment(e)} className="space-y-4">
          <FormField id="rev-reason" label="Reason for reversal" required>
            <Input
              id="rev-reason"
              required
              placeholder="Duplicate entry, card declined / refund…"
              value={reverseReason}
              onChange={(e) => setReverseReason(e.target.value)}
            />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setReversingPayment(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" loading={reversing}>
              Post Reversal
            </Button>
          </div>
        </form>
      </ResponsiveSheet>
    </>
  );
}
