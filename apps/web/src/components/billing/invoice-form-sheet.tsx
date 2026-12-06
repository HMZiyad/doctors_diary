'use client';

import * as React from 'react';
import {
  ALL_FDI_TEETH,
  addMoney,
  applyBasisPoints,
  formatMinorForInput,
  formatMoney,
  formatToothCode,
  parseMajorToMinorUnits,
  subtractMoney,
  type FdiToothCode,
  type InvoiceItemInput,
  type InvoiceRecord,
  type PatientSummary,
  type ProcedureCatalogItem,
  type ToothNumberingSystem,
  type ToothSurface,
  type TreatmentPlanRecord,
  type VisitRecord,
} from '@dental-crm/shared';
import { AlertBanner, Button, FormField, Input, ResponsiveSheet, useToast } from '@dental-crm/ui';
import { Plus, Receipt, Search, Sparkles, Trash2 } from 'lucide-react';
import { billingApi, patientsApi, proceduresApi, treatmentPlansApi, visitsApi } from '@/lib/api';

interface DraftInvoiceItem {
  key: string;
  procedureId: string;
  procedureCode: string;
  description: string;
  toothCode: string;
  surface: ToothSurface;
  qty: string;
  unitPriceInput: string;
  discountInput: string;
  taxPctInput: string;
  visitProcedureId: string;
  treatmentPlanItemId: string;
}

export function InvoiceFormSheet({
  open,
  onOpenChange,
  initialPatient,
  initialVisitId,
  editingDraft,
  currency,
  numberingSystem,
  canEditPrices,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialPatient?: { id: string; name: string; chartNumber?: string } | null;
  initialVisitId?: string | null;
  editingDraft?: InvoiceRecord | null;
  currency: string;
  numberingSystem: ToothNumberingSystem;
  canEditPrices: boolean;
  onSaved: (invoice: InvoiceRecord) => void;
}) {
  const { toast } = useToast();

  const [selectedPatient, setSelectedPatient] = React.useState<{
    id: string;
    name: string;
    chartNumber?: string;
  } | null>(null);
  const [patientSearch, setPatientSearch] = React.useState('');
  const [patientResults, setPatientResults] = React.useState<PatientSummary[]>([]);

  const [catalog, setCatalog] = React.useState<ProcedureCatalogItem[]>([]);
  const [patientVisits, setPatientVisits] = React.useState<VisitRecord[]>([]);
  const [patientPlans, setPatientPlans] = React.useState<TreatmentPlanRecord[]>([]);

  const [visitId, setVisitId] = React.useState('');
  const [treatmentPlanId, setTreatmentPlanId] = React.useState('');
  const [dueDate, setDueDate] = React.useState('');
  const [invoiceDiscountInput, setInvoiceDiscountInput] = React.useState('0.00');
  const [notes, setNotes] = React.useState('');
  const [issueNow, setIssueNow] = React.useState(true);
  const [items, setItems] = React.useState<DraftInvoiceItem[]>([]);

  const [saving, setSaving] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    void proceduresApi
      .list()
      .then(setCatalog)
      .catch(() => {});

    if (editingDraft) {
      setSelectedPatient({
        id: editingDraft.patientId,
        name: editingDraft.patientName ?? 'Patient',
        chartNumber: editingDraft.patientChartNumber ?? undefined,
      });
      setVisitId(editingDraft.visitId ?? '');
      setTreatmentPlanId(editingDraft.treatmentPlanId ?? '');
      setDueDate(editingDraft.dueDate ?? '');
      setInvoiceDiscountInput('0.00');
      setNotes(editingDraft.notes ?? '');
      setIssueNow(false);
      setItems(
        editingDraft.items.map((item) => ({
          key: item.id,
          procedureId: item.procedureId ?? '',
          procedureCode: item.procedureCode ?? '',
          description: item.description,
          toothCode: item.toothCode ?? '',
          surface: (item.surface as ToothSurface) || 'ALL',
          qty: String(item.qty),
          unitPriceInput: formatMinorForInput(item.unitPrice, currency),
          discountInput: formatMinorForInput(item.discount, currency),
          taxPctInput: String(item.taxRateBp / 100),
          visitProcedureId: item.visitProcedureId ?? '',
          treatmentPlanItemId: item.treatmentPlanItemId ?? '',
        })),
      );
    } else {
      setSelectedPatient(initialPatient ?? null);
      setVisitId(initialVisitId ?? '');
      setTreatmentPlanId('');
      const defaultDue = new Date();
      defaultDue.setDate(defaultDue.getDate() + 14);
      setDueDate(defaultDue.toISOString().slice(0, 10));
      setInvoiceDiscountInput('0.00');
      setNotes('');
      setIssueNow(true);
      setItems([]);
    }
  }, [open, editingDraft, initialPatient, initialVisitId, currency]);

  React.useEffect(() => {
    if (!open || selectedPatient) return;
    const trimmed = patientSearch.trim();
    if (!trimmed) {
      setPatientResults([]);
      return;
    }
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const res = await patientsApi.list({ query: trimmed, limit: 8 });
        if (active) setPatientResults(res.items);
      } catch {
        if (active) setPatientResults([]);
      }
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [open, patientSearch, selectedPatient]);

  React.useEffect(() => {
    if (!open || !selectedPatient) {
      setPatientVisits([]);
      setPatientPlans([]);
      return;
    }
    void visitsApi
      .listPatientVisits(selectedPatient.id)
      .then((vList) => {
        setPatientVisits(vList);
        if (initialVisitId && items.length === 0) {
          const target = vList.find((v) => v.id === initialVisitId);
          if (target && target.procedures.length > 0) {
            setItems(
              target.procedures.map((p) => ({
                key: crypto.randomUUID(),
                procedureId: p.procedureId ?? '',
                procedureCode: p.procedureCode ?? '',
                description: p.procedureName,
                toothCode: p.toothCode ?? '',
                surface: (p.surface as ToothSurface) || 'ALL',
                qty: String(p.qty),
                unitPriceInput: formatMinorForInput(p.unitPrice, currency),
                discountInput: '0.00',
                taxPctInput: '0',
                visitProcedureId: p.id,
                treatmentPlanItemId: p.treatmentPlanItemId ?? '',
              })),
            );
          }
        }
      })
      .catch(() => setPatientVisits([]));
    void treatmentPlansApi
      .listPatientPlans(selectedPatient.id)
      .then(setPatientPlans)
      .catch(() => setPatientPlans([]));
  }, [open, selectedPatient, initialVisitId, items.length, currency]);

  const importVisit = (v: VisitRecord) => {
    if (v.procedures.length === 0) {
      toast({ title: 'That visit has no procedure items recorded', tone: 'danger' });
      return;
    }
    setVisitId(v.id);
    setItems(
      v.procedures.map((p) => ({
        key: crypto.randomUUID(),
        procedureId: p.procedureId ?? '',
        procedureCode: p.procedureCode ?? '',
        description: p.procedureName,
        toothCode: p.toothCode ?? '',
        surface: (p.surface as ToothSurface) || 'ALL',
        qty: String(p.qty),
        unitPriceInput: formatMinorForInput(p.unitPrice, currency),
        discountInput: '0.00',
        taxPctInput: '0',
        visitProcedureId: p.id,
        treatmentPlanItemId: p.treatmentPlanItemId ?? '',
      })),
    );
    toast({ title: `Loaded ${v.procedures.length} procedure(s) from visit` });
  };

  const importPlan = (plan: TreatmentPlanRecord) => {
    const active = plan.items.filter((i) => i.status !== 'cancelled');
    if (active.length === 0) return;
    setTreatmentPlanId(plan.id);
    setItems(
      active.map((i) => ({
        key: crypto.randomUUID(),
        procedureId: i.procedureId ?? '',
        procedureCode: i.procedureCode ?? '',
        description: i.procedureName,
        toothCode: i.toothCode ?? '',
        surface: (i.surface as ToothSurface) || 'ALL',
        qty: String(i.qty),
        unitPriceInput: formatMinorForInput(i.unitPrice, currency),
        discountInput: canEditPrices ? formatMinorForInput(i.discount, currency) : '0.00',
        taxPctInput: '0',
        visitProcedureId: '',
        treatmentPlanItemId: i.id,
      })),
    );
    toast({ title: `Loaded ${active.length} item(s) from "${plan.title}"` });
  };

  const addCatalogItem = () => {
    const first = catalog.find((p) => p.isActive) ?? catalog[0];
    setItems((prev) => [
      ...prev,
      {
        key: crypto.randomUUID(),
        procedureId: first?.id ?? '',
        procedureCode: first?.code ?? '',
        description: first?.name ?? 'Clinical service',
        toothCode: '',
        surface: 'ALL',
        qty: '1',
        unitPriceInput: first ? formatMinorForInput(first.defaultPrice, currency) : '0.00',
        discountInput: '0.00',
        taxPctInput: '0',
        visitProcedureId: '',
        treatmentPlanItemId: '',
      },
    ]);
  };

  const previewTotals = React.useMemo(() => {
    try {
      let subtotal = 0;
      let lineDiscounts = 0;
      let taxTotal = 0;
      for (const row of items) {
        const qty = Math.max(1, Number(row.qty) || 1);
        const unit = Math.max(0, parseMajorToMinorUnits(row.unitPriceInput || '0', currency));
        const gross = qty * unit;
        const disc = canEditPrices
          ? Math.min(gross, Math.max(0, parseMajorToMinorUnits(row.discountInput || '0', currency)))
          : 0;
        const net = subtractMoney(gross, disc);
        const bp = Math.min(10000, Math.max(0, Math.round((Number(row.taxPctInput) || 0) * 100)));
        const tax = bp > 0 ? applyBasisPoints(net, bp) : 0;
        subtotal = addMoney(subtotal, gross);
        lineDiscounts = addMoney(lineDiscounts, disc);
        taxTotal = addMoney(taxTotal, tax);
      }
      const invDisc = canEditPrices
        ? Math.min(
            subtractMoney(subtotal, lineDiscounts),
            Math.max(0, parseMajorToMinorUnits(invoiceDiscountInput || '0', currency)),
          )
        : 0;
      const discountTotal = addMoney(lineDiscounts, invDisc);
      const total = subtractMoney(addMoney(subtotal, taxTotal), discountTotal);
      return { subtotal, discountTotal, taxTotal, total };
    } catch {
      return { subtotal: 0, discountTotal: 0, taxTotal: 0, total: 0 };
    }
  }, [items, invoiceDiscountInput, currency, canEditPrices]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!selectedPatient) {
      setErrorMsg('Please select a patient first.');
      return;
    }
    if (items.length === 0) {
      setErrorMsg('Add at least one procedure or line item.');
      return;
    }

    setSaving(true);
    try {
      const payloadItems: InvoiceItemInput[] = items.map((row) => ({
        procedureId: row.procedureId || null,
        procedureCode: row.procedureCode.trim() || null,
        description: row.description.trim() || 'Procedure',
        toothCode: row.toothCode || null,
        surface: row.toothCode ? row.surface : null,
        qty: Math.max(1, Number(row.qty) || 1),
        unitPrice: parseMajorToMinorUnits(row.unitPriceInput || '0', currency),
        discount: canEditPrices ? parseMajorToMinorUnits(row.discountInput || '0', currency) : 0,
        taxRateBp: Math.min(10000, Math.max(0, Math.round((Number(row.taxPctInput) || 0) * 100))),
        visitProcedureId: row.visitProcedureId || null,
        treatmentPlanItemId: row.treatmentPlanItemId || null,
      }));

      const invDiscount = canEditPrices
        ? parseMajorToMinorUnits(invoiceDiscountInput || '0', currency)
        : 0;

      const saved = editingDraft
        ? await billingApi.updateDraftInvoice(editingDraft.id, {
            items: payloadItems,
            invoiceDiscount: invDiscount,
            dueDate: dueDate || null,
            notes: notes.trim() || null,
          })
        : await billingApi.createInvoice({
            patientId: selectedPatient.id,
            visitId: visitId || null,
            treatmentPlanId: treatmentPlanId || null,
            items: payloadItems,
            invoiceDiscount: invDiscount,
            dueDate: dueDate || null,
            notes: notes.trim() || null,
            issueNow,
          });

      toast({
        title: editingDraft
          ? `Draft ${saved.invoiceNumber} updated`
          : `Invoice ${saved.invoiceNumber} created`,
        tone: 'success',
      });
      onSaved(saved);
      onOpenChange(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save invoice.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title={editingDraft ? `Edit Draft · ${editingDraft.invoiceNumber}` : 'Create Invoice'}
      description="Bill from a completed visit, treatment plan, or clinic procedure catalog."
      footer={
        <div className="w-full flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm">
            <span className="text-[var(--color-text-secondary)]">Total: </span>
            <strong className="text-base tabular-nums">
              {formatMoney(previewTotals.total, currency)}
            </strong>
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" form="invoice-form" loading={saving}>
              <Receipt className="h-4 w-4" aria-hidden="true" />
              {editingDraft ? 'Save Draft' : issueNow ? 'Issue Invoice' : 'Save as Draft'}
            </Button>
          </div>
        </div>
      }
    >
      <form id="invoice-form" onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {errorMsg ? <AlertBanner tone="danger">{errorMsg}</AlertBanner> : null}

        {/* Patient Picker */}
        <div className="space-y-2">
          <label className="block text-sm font-medium text-[var(--color-text-primary)]">
            Patient
          </label>
          {selectedPatient ? (
            <div className="flex items-center justify-between rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-subtle)] px-3 py-2">
              <div>
                <p className="text-sm font-medium">{selectedPatient.name}</p>
                {selectedPatient.chartNumber ? (
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    {selectedPatient.chartNumber}
                  </p>
                ) : null}
              </div>
              {!editingDraft && !initialPatient ? (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setSelectedPatient(null);
                    setItems([]);
                  }}
                >
                  Change
                </Button>
              ) : null}
            </div>
          ) : (
            <div className="space-y-2">
              <div className="relative">
                <Search
                  className="h-4 w-4 text-[var(--color-text-secondary)] absolute left-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <Input
                  type="search"
                  className="pl-9"
                  placeholder="Search patient by name, phone, or chart #…"
                  value={patientSearch}
                  onChange={(e) => setPatientSearch(e.target.value)}
                />
              </div>
              {patientResults.length > 0 ? (
                <ul className="max-h-40 overflow-y-auto divide-y divide-[var(--color-border)] rounded-[var(--radius-control)] border border-[var(--color-border)]">
                  {patientResults.map((p) => (
                    <li key={p.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedPatient({
                            id: p.id,
                            name: p.name,
                            chartNumber: p.chartNumber,
                          });
                          setPatientResults([]);
                          setPatientSearch('');
                        }}
                        className="w-full text-left px-3 py-2 hover:bg-[var(--color-surface-subtle)]"
                      >
                        <div className="text-sm font-medium">{p.name}</div>
                        <div className="text-xs text-[var(--color-text-secondary)]">
                          {p.chartNumber} · {p.phone}
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          )}
        </div>

        {/* One-Click Import from Visit / Plan */}
        {selectedPatient && (patientVisits.length > 0 || patientPlans.length > 0) ? (
          <div className="rounded-[var(--radius-control)] border border-[var(--color-border)] p-3 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-text-secondary)]">
              <Sparkles className="h-3.5 w-3.5 text-[var(--color-primary)]" aria-hidden="true" />
              <span>Quick Load from Clinical Records</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {patientVisits.some((v) => v.procedures.length > 0) ? (
                <select
                  aria-label="Import procedures from visit"
                  defaultValue=""
                  onChange={(e) => {
                    const v = patientVisits.find((item) => item.id === e.target.value);
                    if (v) importVisit(v);
                    e.target.value = '';
                  }}
                  className="min-h-[40px] rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-bg)] px-2.5 text-xs"
                >
                  <option value="">Import from a visit…</option>
                  {patientVisits
                    .filter((v) => v.procedures.length > 0)
                    .map((v) => (
                      <option key={v.id} value={v.id}>
                        {new Date(v.visitDate).toLocaleDateString()} ({v.procedures.length} items)
                      </option>
                    ))}
                </select>
              ) : null}

              {patientPlans.length > 0 ? (
                <select
                  aria-label="Import procedures from treatment plan"
                  defaultValue=""
                  onChange={(e) => {
                    const p = patientPlans.find((item) => item.id === e.target.value);
                    if (p) importPlan(p);
                    e.target.value = '';
                  }}
                  className="min-h-[40px] rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-bg)] px-2.5 text-xs"
                >
                  <option value="">Import from treatment plan…</option>
                  {patientPlans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title} ({p.optionLabel})
                    </option>
                  ))}
                </select>
              ) : null}
            </div>
          </div>
        ) : null}

        {/* Line Items */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium">Invoice Line Items</span>
            <Button type="button" size="sm" variant="secondary" onClick={addCatalogItem}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Procedure
            </Button>
          </div>

          {items.length === 0 ? (
            <p className="text-xs text-[var(--color-text-secondary)]">
              Add a procedure from the catalog or load items from a visit/treatment plan above.
            </p>
          ) : (
            <div className="space-y-2.5">
              {items.map((row) => (
                <div
                  key={row.key}
                  className="rounded-[var(--radius-control)] border border-[var(--color-border)] p-3 space-y-2"
                >
                  <div className="flex items-center gap-2">
                    <select
                      aria-label="Catalog procedure"
                      value={row.procedureId}
                      onChange={(e) => {
                        const proc = catalog.find((p) => p.id === e.target.value);
                        setItems((prev) =>
                          prev.map((item) =>
                            item.key === row.key
                              ? {
                                  ...item,
                                  procedureId: proc?.id ?? '',
                                  procedureCode: proc?.code ?? '',
                                  description: proc?.name ?? item.description,
                                  unitPriceInput: proc
                                    ? formatMinorForInput(proc.defaultPrice, currency)
                                    : item.unitPriceInput,
                                }
                              : item,
                          ),
                        );
                      }}
                      className="flex-1 min-h-[40px] rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-bg)] px-2.5 text-xs"
                    >
                      {canEditPrices ? <option value="">Custom item</option> : null}
                      {catalog
                        .filter((p) => p.isActive)
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.code} — {p.name} ({formatMoney(p.defaultPrice, currency)})
                          </option>
                        ))}
                    </select>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label="Remove item"
                      onClick={() =>
                        setItems((prev) => prev.filter((item) => item.key !== row.key))
                      }
                    >
                      <Trash2 className="h-4 w-4 text-[var(--color-danger)]" aria-hidden="true" />
                    </Button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    <Input
                      aria-label="Description"
                      className="col-span-2"
                      value={row.description}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((item) =>
                            item.key === row.key ? { ...item, description: e.target.value } : item,
                          ),
                        )
                      }
                    />
                    <select
                      aria-label="Tooth"
                      value={row.toothCode}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((item) =>
                            item.key === row.key ? { ...item, toothCode: e.target.value } : item,
                          ),
                        )
                      }
                      className="min-h-[40px] rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-bg)] px-2 text-xs"
                    >
                      <option value="">General</option>
                      {ALL_FDI_TEETH.map((t) => (
                        <option key={t} value={t}>
                          {formatToothCode(t as FdiToothCode, numberingSystem)}
                        </option>
                      ))}
                    </select>
                    <Input
                      aria-label="Quantity"
                      type="number"
                      min={1}
                      max={100}
                      value={row.qty}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((item) =>
                            item.key === row.key ? { ...item, qty: e.target.value } : item,
                          ),
                        )
                      }
                    />
                    <Input
                      aria-label="Unit price"
                      className="text-right tabular-nums"
                      disabled={
                        !canEditPrices &&
                        Boolean(row.procedureId || row.visitProcedureId || row.treatmentPlanItemId)
                      }
                      value={row.unitPriceInput}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((item) =>
                            item.key === row.key
                              ? { ...item, unitPriceInput: e.target.value }
                              : item,
                          ),
                        )
                      }
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {canEditPrices ? (
                      <FormField id={`disc-${row.key}`} label={`Line discount (${currency})`}>
                        <Input
                          id={`disc-${row.key}`}
                          className="text-right tabular-nums"
                          value={row.discountInput}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((item) =>
                                item.key === row.key
                                  ? { ...item, discountInput: e.target.value }
                                  : item,
                              ),
                            )
                          }
                        />
                      </FormField>
                    ) : null}
                    <FormField id={`tax-${row.key}`} label="Tax / VAT (%)">
                      <Input
                        id={`tax-${row.key}`}
                        type="number"
                        step="0.5"
                        min={0}
                        max={100}
                        className="text-right tabular-nums"
                        value={row.taxPctInput}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((item) =>
                              item.key === row.key
                                ? { ...item, taxPctInput: e.target.value }
                                : item,
                            ),
                          )
                        }
                      />
                    </FormField>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <FormField id="inv-due" label="Due Date">
            <Input
              id="inv-due"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </FormField>
          {canEditPrices ? (
            <FormField id="inv-discount" label={`Invoice Discount (${currency})`}>
              <Input
                id="inv-discount"
                className="text-right tabular-nums"
                value={invoiceDiscountInput}
                onChange={(e) => setInvoiceDiscountInput(e.target.value)}
              />
            </FormField>
          ) : null}
        </div>

        {!editingDraft ? (
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={issueNow}
              onChange={(e) => setIssueNow(e.target.checked)}
              className="h-4 w-4"
            />
            <span>Issue invoice immediately (uncheck to save as draft first)</span>
          </label>
        ) : null}

        <FormField id="inv-notes" label="Invoice Notes">
          <textarea
            id="inv-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Payment instructions, warranty notes…"
            className="w-full rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 text-sm"
          />
        </FormField>
      </form>
    </ResponsiveSheet>
  );
}
