'use client';

import * as React from 'react';
import {
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  formatMinorForInput,
  formatMoney,
  parseMajorToMinorUnits,
  type InvoiceRecord,
  type PaymentMethod,
  type PaymentRecord,
} from '@dental-crm/shared';
import { AlertBanner, Button, FormField, Input, ResponsiveSheet, useToast } from '@dental-crm/ui';
import { Banknote, CheckCircle2, CreditCard, Landmark, Printer, Smartphone } from 'lucide-react';
import { billingApi } from '@/lib/api';

function methodIcon(method: PaymentMethod) {
  switch (method) {
    case 'cash':
      return <Banknote className="h-4 w-4" aria-hidden="true" />;
    case 'card':
      return <CreditCard className="h-4 w-4" aria-hidden="true" />;
    case 'bank_transfer':
      return <Landmark className="h-4 w-4" aria-hidden="true" />;
    case 'mobile_wallet':
      return <Smartphone className="h-4 w-4" aria-hidden="true" />;
  }
}

export function RecordPaymentSheet({
  open,
  onOpenChange,
  invoice,
  clinicName,
  onRecorded,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  invoice: InvoiceRecord | null;
  clinicName: string;
  onRecorded: (invoice: InvoiceRecord, payment: PaymentRecord) => void;
}) {
  const { toast } = useToast();

  const [amountInput, setAmountInput] = React.useState('');
  const [method, setMethod] = React.useState<PaymentMethod>('cash');
  const [reference, setReference] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const [idempotencyKey, setIdempotencyKey] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [receipt, setReceipt] = React.useState<{
    payment: PaymentRecord;
    invoice: InvoiceRecord;
  } | null>(null);

  React.useEffect(() => {
    if (!open || !invoice) return;
    setAmountInput(formatMinorForInput(invoice.balanceDue, invoice.currency));
    setMethod('cash');
    setReference('');
    setNotes('');
    setIdempotencyKey(crypto.randomUUID());
    setErrorMsg(null);
    setReceipt(null);
  }, [open, invoice]);

  if (!invoice) return null;

  const currency = invoice.currency;

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    let minor = 0;
    try {
      minor = parseMajorToMinorUnits(amountInput, currency);
    } catch {
      setErrorMsg('Please enter the payment amount in numbers, like 150.00.');
      return;
    }

    if (minor <= 0) {
      setErrorMsg('Payment amount must be greater than zero.');
      return;
    }
    if (minor > invoice.balanceDue) {
      setErrorMsg(
        `Amount exceeds remaining balance of ${formatMoney(invoice.balanceDue, currency)}.`,
      );
      return;
    }

    setSaving(true);
    try {
      const res = await billingApi.recordPayment(invoice.id, {
        amount: minor,
        method,
        reference: reference.trim() || null,
        notes: notes.trim() || null,
        idempotencyKey,
      });
      setReceipt(res);
      onRecorded(res.invoice, res.payment);
      toast({
        title: `Payment saved (${res.payment.receiptNumber}). Receipt is ready.`,
        tone: 'success',
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to record payment.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      desktopMode="dialog"
      title={
        receipt
          ? `Payment Receipt · ${receipt.payment.receiptNumber}`
          : `Record Payment · ${invoice.invoiceNumber}`
      }
      description={
        receipt
          ? 'Payment posted with idempotency protection.'
          : `${invoice.patientName ?? 'Patient'} · Balance due: ${formatMoney(
              invoice.balanceDue,
              currency,
            )}`
      }
    >
      {receipt ? (
        <div className="space-y-4">
          <div className="rounded-[var(--radius-card)] border border-[var(--color-border)] p-4 space-y-2.5 text-sm">
            <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-2">
              <div>
                <p className="font-semibold text-[var(--color-text-primary)]">{clinicName}</p>
                <p className="text-xs text-[var(--color-text-secondary)]">
                  Receipt #{receipt.payment.receiptNumber}
                </p>
              </div>
              <CheckCircle2 className="h-6 w-6 text-emerald-600" aria-hidden="true" />
            </div>

            <div className="flex justify-between">
              <span className="text-[var(--color-text-secondary)]">Patient</span>
              <span className="font-medium">
                {receipt.invoice.patientName} ({receipt.invoice.patientChartNumber})
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--color-text-secondary)]">Invoice</span>
              <span className="font-medium">{receipt.invoice.invoiceNumber}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--color-text-secondary)]">Method</span>
              <span className="font-medium">{PAYMENT_METHOD_LABELS[receipt.payment.method]}</span>
            </div>
            {receipt.payment.reference ? (
              <div className="flex justify-between">
                <span className="text-[var(--color-text-secondary)]">Reference</span>
                <span>{receipt.payment.reference}</span>
              </div>
            ) : null}
            <div className="flex justify-between border-t border-[var(--color-border)] pt-2">
              <span className="font-semibold">Amount Paid</span>
              <span className="text-base font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                {formatMoney(receipt.payment.amount, currency)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--color-text-secondary)]">Remaining Balance</span>
              <span className="font-semibold tabular-nums">
                {formatMoney(receipt.invoice.balanceDue, currency)}
              </span>
            </div>
          </div>

          <div className="flex justify-end gap-2 print:hidden">
            <Button variant="secondary" onClick={() => window.print()}>
              <Printer className="h-4 w-4" aria-hidden="true" />
              Print Receipt
            </Button>
            <Button onClick={() => onOpenChange(false)}>Done</Button>
          </div>
        </div>
      ) : (
        <form onSubmit={(e) => void handleConfirm(e)} className="space-y-4">
          {errorMsg ? <AlertBanner tone="danger">{errorMsg}</AlertBanner> : null}

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[var(--color-text-secondary)]">
                Quick Amount
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setAmountInput(formatMinorForInput(invoice.balanceDue, currency))}
                  className="px-2.5 py-1 rounded-full text-xs font-medium border border-[var(--color-border)] hover:bg-[var(--color-surface-subtle)]"
                >
                  Full ({formatMoney(invoice.balanceDue, currency)})
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setAmountInput(
                      formatMinorForInput(Math.max(1, Math.ceil(invoice.balanceDue / 2)), currency),
                    )
                  }
                  className="px-2.5 py-1 rounded-full text-xs font-medium border border-[var(--color-border)] hover:bg-[var(--color-surface-subtle)]"
                >
                  Half
                </button>
              </div>
            </div>
            <FormField id="pay-amount" label={`Amount (${currency})`} required>
              <Input
                id="pay-amount"
                inputMode="decimal"
                className="text-right tabular-nums text-lg font-semibold"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                required
              />
            </FormField>
          </div>

          <div className="space-y-1.5">
            <span className="block text-sm font-medium text-[var(--color-text-primary)]">
              Payment Method
            </span>
            <div className="grid grid-cols-2 gap-2">
              {PAYMENT_METHODS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMethod(m)}
                  className={`min-h-[44px] px-3 rounded-[var(--radius-control)] border text-sm font-medium inline-flex items-center gap-2 transition-colors ${
                    method === m
                      ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)] text-[var(--color-primary-dark)] dark:text-[var(--color-primary)]'
                      : 'border-[var(--color-border)] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-subtle)]'
                  }`}
                >
                  {methodIcon(m)}
                  <span>{PAYMENT_METHOD_LABELS[m]}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField id="pay-ref" label="Reference / Last 4 (optional)">
              <Input
                id="pay-ref"
                placeholder="POS # / Txn ID"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
              />
            </FormField>
            <FormField id="pay-notes" label="Notes (optional)">
              <Input
                id="pay-notes"
                placeholder="Paid by patient"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </FormField>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Confirm Payment
            </Button>
          </div>
        </form>
      )}
    </ResponsiveSheet>
  );
}
