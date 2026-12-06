'use client';

import * as React from 'react';
import {
  EXPENSE_CATEGORIES,
  EXPENSE_CATEGORY_LABELS,
  EXPENSE_PAYMENT_METHODS,
  EXPENSE_RECURRENCE,
  PAYMENT_METHOD_LABELS,
  formatMinorForInput,
  formatMoney,
  parseMajorToMinorUnits,
  type ExpenseCategory,
  type ExpensePaymentMethod,
  type ExpenseRecord,
  type ExpenseRecurrence,
  type ExpenseSummaryResponse,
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
  ResponsiveSheet,
  SkeletonCard,
  useToast,
} from '@dental-crm/ui';
import { FileText, Plus, Receipt, Trash2, Upload } from 'lucide-react';
import { operationsApi } from '@/lib/api';

export function ExpensesTab({ currency, canWrite }: { currency: string; canWrite: boolean }) {
  const { toast } = useToast();

  const [summary, setSummary] = React.useState<ExpenseSummaryResponse | null>(null);
  const [expenses, setExpenses] = React.useState<ExpenseRecord[]>([]);
  const [categoryFilter, setCategoryFilter] = React.useState<string>('all');
  const [loading, setLoading] = React.useState(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  // Quick-add expense state
  const [addOpen, setAddOpen] = React.useState(false);
  const [category, setCategory] = React.useState<ExpenseCategory>('materials');
  const [amountInput, setAmountInput] = React.useState('0.00');
  const [expenseDate, setExpenseDate] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [vendorName, setVendorName] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [paymentMethod, setPaymentMethod] = React.useState<ExpensePaymentMethod>('cash');
  const [recurrence, setRecurrence] = React.useState<ExpenseRecurrence>('none');
  const [receiptFile, setReceiptFile] = React.useState<File | null>(null);
  const [saving, setSaving] = React.useState(false);

  // Receipt preview state
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);
  const [previewTitle, setPreviewTitle] = React.useState('');

  const loadExpenses = React.useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [sum, listRes] = await Promise.all([
        operationsApi.expenseSummary(),
        operationsApi.listExpenses({
          category: categoryFilter !== 'all' ? (categoryFilter as ExpenseCategory) : undefined,
          limit: 50,
        }),
      ]);
      setSummary(sum);
      setExpenses(listRes.items);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load expenses.');
    } finally {
      setLoading(false);
    }
  }, [categoryFilter]);

  React.useEffect(() => {
    void loadExpenses();
  }, [loadExpenses]);

  React.useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    let amountMinor = 0;
    try {
      amountMinor = parseMajorToMinorUnits(amountInput, currency);
    } catch {
      toast({ title: 'Enter expense amount in valid numbers (e.g. 125.00)', tone: 'danger' });
      return;
    }
    if (amountMinor <= 0) {
      toast({ title: 'Amount must be greater than zero', tone: 'danger' });
      return;
    }

    setSaving(true);
    try {
      let receiptFileId: string | null = null;
      if (receiptFile) {
        const uploaded = await operationsApi.uploadExpenseReceipt(receiptFile);
        receiptFileId = uploaded.id;
      }

      await operationsApi.createExpense({
        category,
        amount: amountMinor,
        expenseDate,
        vendorName: vendorName.trim() || null,
        description: description.trim() || null,
        paymentMethod,
        receiptFileId,
        recurrence,
      });

      setAddOpen(false);
      setVendorName('');
      setDescription('');
      setReceiptFile(null);
      toast({ title: 'Expense recorded', tone: 'success' });
      await loadExpenses();
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : 'Unable to save expense.',
        tone: 'danger',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleOpenReceipt = async (exp: ExpenseRecord) => {
    if (!exp.receiptFileId) return;
    try {
      const url = await operationsApi.fetchReceiptBlobUrl(exp.receiptFileId);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewTitle(
        `${exp.vendorName ?? EXPENSE_CATEGORY_LABELS[exp.category]} (${exp.expenseDate})`,
      );
      setPreviewUrl(url);
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : 'Unable to load receipt.',
        tone: 'danger',
      });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await operationsApi.deleteExpense(id);
      toast({ title: 'Expense removed', tone: 'success' });
      await loadExpenses();
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : 'Unable to remove expense.',
        tone: 'danger',
      });
    }
  };

  return (
    <div className="space-y-4">
      {summary ? (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-[var(--color-text-secondary)]">Spent This Month</p>
              <p className="text-2xl font-bold tabular-nums mt-0.5">
                {formatMoney(summary.monthTotal, summary.currency)}
              </p>
            </CardContent>
          </Card>
          {summary.byCategory.slice(0, 3).map((cat) => (
            <Card key={cat.category}>
              <CardContent className="p-4">
                <p className="text-xs text-[var(--color-text-secondary)]">
                  {EXPENSE_CATEGORY_LABELS[cat.category]}
                </p>
                <p className="text-lg font-semibold tabular-nums mt-0.5">
                  {formatMoney(cat.total, summary.currency)}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : null}

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle>Clinic Expenses &amp; Receipts</CardTitle>
            <CardDescription>
              Categorized operating costs with vendor details and uploaded photo/PDF receipts.
            </CardDescription>
          </div>
          {canWrite ? (
            <Button
              onClick={() => {
                setAmountInput(formatMinorForInput(0, currency));
                setAddOpen(true);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Expense
            </Button>
          ) : null}
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setCategoryFilter('all')}
              className={`px-3 py-1 rounded-full text-xs font-medium border ${
                categoryFilter === 'all'
                  ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)] text-[var(--color-primary-dark)]'
                  : 'border-[var(--color-border)] text-[var(--color-text-secondary)]'
              }`}
            >
              All Categories
            </button>
            {EXPENSE_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1 rounded-full text-xs font-medium border ${
                  categoryFilter === cat
                    ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)] text-[var(--color-primary-dark)]'
                    : 'border-[var(--color-border)] text-[var(--color-text-secondary)]'
                }`}
              >
                {EXPENSE_CATEGORY_LABELS[cat]}
              </button>
            ))}
          </div>

          {errorMsg ? <AlertBanner tone="danger">{errorMsg}</AlertBanner> : null}

          {loading ? (
            <SkeletonCard />
          ) : expenses.length === 0 ? (
            <EmptyState
              icon={<Receipt className="h-6 w-6" aria-hidden="true" />}
              title="No expenses recorded"
              description="Record clinic rent, materials, lab bills, utilities, and upload receipt photos."
            />
          ) : (
            <ul className="divide-y divide-[var(--color-border)]">
              {expenses.map((exp) => (
                <li
                  key={exp.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-sm text-[var(--color-text-primary)]">
                        {exp.description ?? exp.vendorName ?? EXPENSE_CATEGORY_LABELS[exp.category]}
                      </span>
                      <Badge tone="neutral">{EXPENSE_CATEGORY_LABELS[exp.category]}</Badge>
                      {exp.recurrence !== 'none' ? (
                        <Badge tone="info" className="capitalize">
                          {exp.recurrence}
                        </Badge>
                      ) : null}
                    </div>
                    <p className="text-xs text-[var(--color-text-secondary)]">
                      {exp.expenseDate}
                      {exp.vendorName ? ` · ${exp.vendorName}` : ''} ·{' '}
                      {PAYMENT_METHOD_LABELS[exp.paymentMethod]}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-bold tabular-nums text-sm mr-1">
                      {formatMoney(exp.amount, currency)}
                    </span>
                    {exp.receiptFileId ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => void handleOpenReceipt(exp)}
                      >
                        <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                        Receipt
                      </Button>
                    ) : null}
                    {canWrite ? (
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label="Delete expense"
                        onClick={() => void handleDelete(exp.id)}
                      >
                        <Trash2 className="h-4 w-4 text-[var(--color-danger)]" aria-hidden="true" />
                      </Button>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Quick-Add Expense Sheet */}
      <ResponsiveSheet
        open={addOpen}
        onOpenChange={setAddOpen}
        desktopMode="dialog"
        title="Record Clinic Expense"
        description="Log cost, vendor, payment method, and optionally attach a receipt photo or PDF."
      >
        <form onSubmit={(e) => void handleSaveExpense(e)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField id="exp-cat" label="Category" required>
              <select
                id="exp-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                className="w-full min-h-[44px] rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-bg)] px-3 text-sm"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {EXPENSE_CATEGORY_LABELS[c]}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField id="exp-amount" label={`Amount (${currency})`} required>
              <Input
                id="exp-amount"
                inputMode="decimal"
                className="text-right tabular-nums font-semibold"
                required
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField id="exp-date" label="Expense Date" required>
              <Input
                id="exp-date"
                type="date"
                required
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
              />
            </FormField>
            <FormField id="exp-vendor" label="Vendor / Supplier">
              <Input
                id="exp-vendor"
                placeholder="MedDent Supplies Ltd"
                value={vendorName}
                onChange={(e) => setVendorName(e.target.value)}
              />
            </FormField>
          </div>

          <FormField id="exp-desc" label="Description">
            <Input
              id="exp-desc"
              placeholder="Composite syringes & gloves"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </FormField>

          <div className="grid grid-cols-2 gap-3">
            <FormField id="exp-method" label="Payment Method">
              <select
                id="exp-method"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as ExpensePaymentMethod)}
                className="w-full min-h-[44px] rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-bg)] px-3 text-sm"
              >
                {EXPENSE_PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {PAYMENT_METHOD_LABELS[m]}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField id="exp-recurrence" label="Recurrence">
              <select
                id="exp-recurrence"
                value={recurrence}
                onChange={(e) => setRecurrence(e.target.value as ExpenseRecurrence)}
                className="w-full min-h-[44px] rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-bg)] px-3 text-sm capitalize"
              >
                {EXPENSE_RECURRENCE.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </FormField>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="exp-receipt"
              className="block text-sm font-medium text-[var(--color-text-primary)]"
            >
              Attach Receipt (JPG, PNG, WebP, or PDF)
            </label>
            <label
              htmlFor="exp-receipt"
              className="flex items-center gap-2 rounded-[var(--radius-control)] border border-dashed border-[var(--color-border)] px-3 py-2.5 text-xs cursor-pointer hover:bg-[var(--color-surface-subtle)]"
            >
              <Upload className="h-4 w-4 text-[var(--color-text-secondary)]" aria-hidden="true" />
              <span>{receiptFile ? receiptFile.name : 'Choose photo or PDF receipt…'}</span>
              <input
                id="exp-receipt"
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                className="sr-only"
                onChange={(e) => setReceiptFile(e.target.files?.[0] ?? null)}
              />
            </label>
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Save Expense
            </Button>
          </div>
        </form>
      </ResponsiveSheet>

      {/* Receipt Preview Sheet */}
      <ResponsiveSheet
        open={Boolean(previewUrl)}
        onOpenChange={(v) => {
          if (!v) setPreviewUrl(null);
        }}
        desktopMode="dialog"
        title={`Receipt · ${previewTitle}`}
      >
        {previewUrl ? (
          <div className="space-y-3">
            <iframe
              src={previewUrl}
              title={previewTitle}
              className="w-full h-[65vh] rounded-[var(--radius-control)] border border-[var(--color-border)] bg-white"
            />
            <div className="flex justify-end">
              <Button variant="secondary" onClick={() => setPreviewUrl(null)}>
                Close
              </Button>
            </div>
          </div>
        ) : null}
      </ResponsiveSheet>
    </div>
  );
}
