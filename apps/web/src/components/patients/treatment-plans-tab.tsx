'use client';

import * as React from 'react';
import {
  ALL_FDI_TEETH,
  TOOTH_SURFACES,
  formatMinorForInput,
  formatMoney,
  formatToothCode,
  parseMajorToMinorUnits,
  type FdiToothCode,
  type ProcedureCatalogItem,
  type ToothNumberingSystem,
  type ToothSurface,
  type TreatmentPlanItemInput,
  type TreatmentPlanItemRecord,
  type TreatmentPlanItemStatus,
  type TreatmentPlanRecord,
  type TreatmentPlanStatus,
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
import {
  ArrowDown,
  ArrowUp,
  CalendarPlus,
  Check,
  FileCheck2,
  Plus,
  Printer,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { filesApi, proceduresApi, treatmentPlansApi } from '@/lib/api';
import { SignaturePad } from './signature-pad';

function planBadgeTone(
  status: TreatmentPlanStatus,
): 'neutral' | 'success' | 'warning' | 'danger' | 'info' {
  switch (status) {
    case 'accepted':
    case 'completed':
      return 'success';
    case 'presented':
    case 'in_progress':
      return 'info';
    case 'declined':
      return 'danger';
    case 'draft':
    default:
      return 'neutral';
  }
}

interface DraftPlanItem {
  key: string;
  procedureId: string | null;
  procedureCode: string | null;
  procedureName: string;
  toothCode: FdiToothCode | '';
  surface: ToothSurface | '';
  phaseNo: number;
  phaseTitle: string;
  qty: number;
  priceStr: string;
  discountStr: string;
}

const PHASE_PRESETS = [
  { no: 1, title: 'Phase 1: Urgent / Foundation' },
  { no: 2, title: 'Phase 2: Restorative' },
  { no: 3, title: 'Phase 3: Prosthodontic / Cosmetic' },
];

export function TreatmentPlansTab({
  patientId,
  patientName,
  currency,
  numberingSystem,
  canWrite,
  onScheduleItem,
}: {
  patientId: string;
  patientName: string;
  currency: string;
  numberingSystem: ToothNumberingSystem;
  canWrite: boolean;
  onScheduleItem?: (item: TreatmentPlanItemRecord) => void;
}) {
  const { toast } = useToast();
  const [plans, setPlans] = React.useState<TreatmentPlanRecord[]>([]);
  const [catalog, setCatalog] = React.useState<ProcedureCatalogItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  // Create plan sheet state
  const [createOpen, setCreateOpen] = React.useState(false);
  const [planTitle, setPlanTitle] = React.useState('Comprehensive Treatment Plan');
  const [optionLabel, setOptionLabel] = React.useState('Option A');
  const [planNotes, setPlanNotes] = React.useState('');
  const [draftItems, setDraftItems] = React.useState<DraftPlanItem[]>([]);
  const [savingPlan, setSavingPlan] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);

  // Present & Accept state
  const [presentingPlan, setPresentingPlan] = React.useState<TreatmentPlanRecord | null>(null);
  const [acceptingPlan, setAcceptingPlan] = React.useState<TreatmentPlanRecord | null>(null);
  const [signedByName, setSignedByName] = React.useState(patientName);
  const [signatureDataUrl, setSignatureDataUrl] = React.useState<string | null>(null);
  const [accepting, setAccepting] = React.useState(false);
  const [signaturePreviewUrl, setSignaturePreviewUrl] = React.useState<string | null>(null);

  const loadData = React.useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [planList, procList] = await Promise.all([
        treatmentPlansApi.listPatientPlans(patientId),
        proceduresApi.list(),
      ]);
      setPlans(planList);
      setCatalog(procList);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load treatment plans.');
    } finally {
      setLoading(false);
    }
  }, [patientId]);

  React.useEffect(() => {
    void loadData();
  }, [loadData]);

  React.useEffect(() => {
    if (!presentingPlan?.signatureFileId) {
      setSignaturePreviewUrl(null);
      return;
    }
    let active = true;
    let urlToRevoke: string | null = null;
    filesApi
      .fetchFileBlobUrl(presentingPlan.signatureFileId)
      .then((url) => {
        urlToRevoke = url;
        if (active) setSignaturePreviewUrl(url);
      })
      .catch(() => {
        if (active) setSignaturePreviewUrl(null);
      });
    return () => {
      active = false;
      if (urlToRevoke) URL.revokeObjectURL(urlToRevoke);
    };
  }, [presentingPlan]);

  const openCreateModal = () => {
    setFormError(null);
    setPlanTitle('Comprehensive Treatment Plan');
    setOptionLabel(`Option ${String.fromCharCode(65 + Math.min(plans.length, 5))}`);
    setPlanNotes('');
    const firstProc = catalog[0];
    setDraftItems(
      firstProc
        ? [
            {
              key: `item-${Date.now()}`,
              procedureId: firstProc.id,
              procedureCode: firstProc.code,
              procedureName: firstProc.name,
              toothCode: '',
              surface: '',
              phaseNo: 1,
              phaseTitle: PHASE_PRESETS[0]?.title ?? 'Phase 1',
              qty: 1,
              priceStr: formatMinorForInput(firstProc.defaultPrice, currency),
              discountStr: '0',
            },
          ]
        : [],
    );
    setCreateOpen(true);
  };

  const handleSuggestFromChart = async () => {
    try {
      const suggestions = await treatmentPlansApi.getSuggestions(patientId);
      if (suggestions.length === 0) {
        toast({ title: 'No planned or carious chart findings to suggest yet' });
        return;
      }
      setDraftItems(
        suggestions.map((s, idx) => ({
          key: `sug-${idx}-${Date.now()}`,
          procedureId: s.procedureId,
          procedureCode: s.procedureCode,
          procedureName: s.procedureName,
          toothCode: s.toothCode,
          surface: s.surface,
          phaseNo: 1,
          phaseTitle: PHASE_PRESETS[0]?.title ?? 'Phase 1',
          qty: 1,
          priceStr: formatMinorForInput(s.unitPrice, currency),
          discountStr: '0',
        })),
      );
      toast({ title: `Added ${suggestions.length} items from dental chart`, tone: 'success' });
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : 'Unable to fetch chart suggestions',
        tone: 'danger',
      });
    }
  };

  const addDraftRow = () => {
    const firstProc = catalog[0];
    setDraftItems((prev) => [
      ...prev,
      {
        key: `row-${Date.now()}-${prev.length}`,
        procedureId: firstProc?.id ?? null,
        procedureCode: firstProc?.code ?? null,
        procedureName: firstProc?.name ?? 'Custom Procedure',
        toothCode: '',
        surface: '',
        phaseNo: 1,
        phaseTitle: PHASE_PRESETS[0]?.title ?? 'Phase 1',
        qty: 1,
        priceStr: firstProc ? formatMinorForInput(firstProc.defaultPrice, currency) : '0',
        discountStr: '0',
      },
    ]);
  };

  const moveDraftRow = (idx: number, direction: -1 | 1) => {
    const target = idx + direction;
    if (target < 0 || target >= draftItems.length) return;
    setDraftItems((prev) => {
      const copy = [...prev];
      const current = copy[idx];
      const swap = copy[target];
      if (!current || !swap) return prev;
      copy[idx] = swap;
      copy[target] = current;
      return copy;
    });
  };

  const draftEstimateMinor = React.useMemo(() => {
    let total = 0;
    for (const item of draftItems) {
      try {
        const unit = parseMajorToMinorUnits(item.priceStr || '0', currency);
        const disc = parseMajorToMinorUnits(item.discountStr || '0', currency);
        total += Math.max(0, item.qty * unit - disc);
      } catch {
        // Ignore intermediate typing state
      }
    }
    return total;
  }, [draftItems, currency]);

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (draftItems.length === 0) {
      setFormError('Add at least one procedure item.');
      return;
    }

    let itemsPayload: TreatmentPlanItemInput[];
    try {
      itemsPayload = draftItems.map((item) => ({
        procedureId: item.procedureId,
        procedureCode: item.procedureCode,
        procedureName: item.procedureName.trim(),
        toothCode: item.toothCode || null,
        surface: item.surface || null,
        phaseNo: item.phaseNo,
        phaseTitle: item.phaseTitle,
        qty: item.qty,
        unitPrice: parseMajorToMinorUnits(item.priceStr || '0', currency),
        discount: parseMajorToMinorUnits(item.discountStr || '0', currency),
        status: 'planned',
      }));
    } catch {
      setFormError('Please enter valid amounts for prices and discounts.');
      return;
    }

    setSavingPlan(true);
    try {
      const created = await treatmentPlansApi.createPlan(patientId, {
        title: planTitle.trim(),
        optionLabel: optionLabel.trim(),
        notes: planNotes.trim() || null,
        items: itemsPayload,
      });
      setPlans((prev) => [created, ...prev]);
      setCreateOpen(false);
      toast({ title: `Saved ${created.title}`, tone: 'success' });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save treatment plan.');
    } finally {
      setSavingPlan(false);
    }
  };

  const handleAcceptPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!acceptingPlan || !signatureDataUrl) {
      toast({ title: 'Please capture patient signature first', tone: 'danger' });
      return;
    }
    setAccepting(true);
    try {
      const updated = await treatmentPlansApi.acceptPlan(acceptingPlan.id, {
        signedByName: signedByName.trim(),
        signatureDataUrl,
      });
      setPlans((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      setAcceptingPlan(null);
      setSignatureDataUrl(null);
      toast({ title: 'Treatment plan accepted and signed', tone: 'success' });
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : 'Unable to accept treatment plan',
        tone: 'danger',
      });
    } finally {
      setAccepting(false);
    }
  };

  const handleItemStatusChange = async (
    planId: string,
    itemId: string,
    status: TreatmentPlanItemStatus,
  ) => {
    try {
      const updated = await treatmentPlansApi.updateItemStatus(planId, itemId, status);
      setPlans((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      toast({ title: `Item marked ${status.replace('_', ' ')}` });
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : 'Unable to update item status',
        tone: 'danger',
      });
    }
  };

  const markPresented = async (plan: TreatmentPlanRecord) => {
    try {
      const updated = await treatmentPlansApi.updatePlan(plan.id, { status: 'presented' });
      setPlans((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      setPresentingPlan(updated);
    } catch {
      setPresentingPlan(plan);
    }
  };

  if (loading) return <SkeletonCard />;

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-4">
          <div>
            <CardTitle>Treatment Plans</CardTitle>
            <CardDescription>
              Phased care plans, patient-friendly estimates ({currency}), and digital approval.
            </CardDescription>
          </div>
          {canWrite ? (
            <Button onClick={openCreateModal}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              New treatment plan
            </Button>
          ) : null}
        </CardHeader>
        <CardContent>
          {errorMsg ? (
            <AlertBanner tone="danger">{errorMsg}</AlertBanner>
          ) : plans.length === 0 ? (
            <EmptyState
              icon={<FileCheck2 className="h-6 w-6" aria-hidden="true" />}
              title="No treatment plans yet"
              description="Create a phased treatment plan manually or auto-suggest procedures from the dental chart."
              action={
                canWrite ? <Button onClick={openCreateModal}>Create first plan</Button> : undefined
              }
            />
          ) : (
            <div className="space-y-4">
              {plans.map((plan) => {
                const activeItems = plan.items.filter((i) => i.status !== 'cancelled');
                const completedCount = activeItems.filter((i) => i.status === 'completed').length;
                const progressPct =
                  activeItems.length > 0
                    ? Math.round((completedCount / activeItems.length) * 100)
                    : 0;

                const phases = new Map<number, { title: string; items: typeof plan.items }>();
                for (const item of plan.items) {
                  const group = phases.get(item.phaseNo) ?? {
                    title: item.phaseTitle,
                    items: [],
                  };
                  group.items.push(item);
                  phases.set(item.phaseNo, group);
                }

                return (
                  <Card key={plan.id}>
                    <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <CardTitle className="text-base">{plan.title}</CardTitle>
                          <Badge tone="neutral">{plan.optionLabel}</Badge>
                          <Badge tone={planBadgeTone(plan.status)} className="capitalize">
                            {plan.status.replace('_', ' ')}
                          </Badge>
                        </div>
                        <CardDescription>
                          {completedCount} of {activeItems.length} procedures completed (
                          {progressPct}
                          %) · Estimate:{' '}
                          <strong className="text-[var(--color-text-primary)] tabular-nums">
                            {formatMoney(plan.totalEstimate, currency)}
                          </strong>
                        </CardDescription>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => void markPresented(plan)}
                        >
                          <Printer className="h-4 w-4" aria-hidden="true" />
                          Present / Print
                        </Button>
                        {canWrite && plan.status !== 'accepted' && plan.status !== 'completed' ? (
                          <Button
                            size="sm"
                            onClick={() => {
                              setSignedByName(patientName);
                              setSignatureDataUrl(null);
                              setAcceptingPlan(plan);
                            }}
                          >
                            <Check className="h-4 w-4" aria-hidden="true" />
                            Accept &amp; Sign
                          </Button>
                        ) : null}
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      {/* Progress bar */}
                      <div className="h-2 w-full rounded-full bg-[var(--color-surface-subtle)] overflow-hidden">
                        <div
                          className="h-full bg-[var(--color-success)] transition-all"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>

                      {Array.from(phases.entries()).map(([phaseNo, group]) => (
                        <div
                          key={phaseNo}
                          className="rounded-[var(--radius-control)] border border-[var(--color-border)] overflow-hidden"
                        >
                          <div className="bg-[var(--color-surface-subtle)] px-3.5 py-2 text-xs font-semibold text-[var(--color-text-secondary)]">
                            {group.title}
                          </div>
                          <ul className="divide-y divide-[var(--color-border)]">
                            {group.items.map((item) => (
                              <li
                                key={item.id}
                                className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm"
                              >
                                <div className="min-w-0">
                                  <div className="font-medium text-[var(--color-text-primary)]">
                                    {item.procedureName}
                                  </div>
                                  <div className="text-xs text-[var(--color-text-secondary)]">
                                    {item.toothCode
                                      ? `Tooth ${formatToothCode(item.toothCode, numberingSystem)}${item.surface ? ` (${item.surface})` : ''}`
                                      : 'Full mouth / General'}{' '}
                                    · Qty {item.qty}
                                  </div>
                                </div>

                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-semibold tabular-nums">
                                    {formatMoney(item.lineTotal, currency)}
                                  </span>
                                  {onScheduleItem &&
                                  (item.status === 'planned' || item.status === 'in_progress') ? (
                                    <Button
                                      size="sm"
                                      variant="secondary"
                                      onClick={() => onScheduleItem(item)}
                                    >
                                      <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                                      Book
                                    </Button>
                                  ) : null}
                                  {canWrite ? (
                                    <select
                                      aria-label={`Status for ${item.procedureName}`}
                                      value={item.status}
                                      onChange={(e) =>
                                        void handleItemStatusChange(
                                          plan.id,
                                          item.id,
                                          e.target.value as TreatmentPlanItemStatus,
                                        )
                                      }
                                      className="min-h-[36px] px-2 py-1 text-xs rounded-[var(--radius-control)] bg-[var(--color-surface)] border border-[var(--color-border)] capitalize"
                                    >
                                      <option value="planned">Planned</option>
                                      <option value="in_progress">In progress</option>
                                      <option value="completed">Completed</option>
                                      <option value="cancelled">Cancelled</option>
                                    </select>
                                  ) : (
                                    <Badge tone="neutral" className="capitalize">
                                      {item.status.replace('_', ' ')}
                                    </Badge>
                                  )}
                                </div>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}

                      {plan.acceptedAt ? (
                        <p className="text-xs text-[var(--color-success-text)]">
                          Accepted by {plan.acceptedByName} on{' '}
                          {new Date(plan.acceptedAt).toLocaleString()}
                        </p>
                      ) : null}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Create Treatment Plan Sheet */}
      <ResponsiveSheet
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="New treatment plan"
        description="Group procedures into phases with transparent cost estimates."
        footer={
          <div className="w-full flex items-center justify-between gap-3">
            <div className="text-sm">
              <span className="text-[var(--color-text-secondary)]">Total estimate: </span>
              <strong className="text-base tabular-nums">
                {formatMoney(draftEstimateMinor, currency)}
              </strong>
            </div>
            <div className="flex items-center gap-2">
              <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" form="create-plan-form" loading={savingPlan}>
                Save plan
              </Button>
            </div>
          </div>
        }
      >
        <form id="create-plan-form" onSubmit={handleSavePlan} className="space-y-4">
          {formError ? <AlertBanner tone="danger">{formError}</AlertBanner> : null}

          <div className="flex justify-end">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => void handleSuggestFromChart()}
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Suggest from dental chart
            </Button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <FormField id="plan-title" label="Plan title" required className="sm:col-span-2">
              <Input value={planTitle} onChange={(e) => setPlanTitle(e.target.value)} required />
            </FormField>
            <FormField id="plan-option" label="Option" required>
              <Input
                value={optionLabel}
                onChange={(e) => setOptionLabel(e.target.value)}
                required
              />
            </FormField>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">Procedures</span>
              <Button type="button" variant="secondary" size="sm" onClick={addDraftRow}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add item
              </Button>
            </div>

            {draftItems.map((item, idx) => (
              <div
                key={item.key}
                className="rounded-[var(--radius-control)] border border-[var(--color-border)] p-3 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <select
                    aria-label={`Select procedure for item ${idx + 1}`}
                    value={item.procedureId ?? ''}
                    onChange={(e) => {
                      const chosen = catalog.find((c) => c.id === e.target.value);
                      if (!chosen) return;
                      setDraftItems((prev) =>
                        prev.map((row, i) =>
                          i === idx
                            ? {
                                ...row,
                                procedureId: chosen.id,
                                procedureCode: chosen.code,
                                procedureName: chosen.name,
                                priceStr: formatMinorForInput(chosen.defaultPrice, currency),
                              }
                            : row,
                        ),
                      );
                    }}
                    className="flex-1 min-h-[44px] px-2.5 py-1.5 text-sm rounded-[var(--radius-control)] bg-[var(--color-surface)] border border-[var(--color-border)]"
                  >
                    <option value="">Custom procedure…</option>
                    {catalog.map((proc) => (
                      <option key={proc.id} value={proc.id}>
                        {proc.code} — {proc.name} ({formatMoney(proc.defaultPrice, currency)})
                      </option>
                    ))}
                  </select>

                  <div className="flex items-center gap-0.5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Move item up"
                      disabled={idx === 0}
                      onClick={() => moveDraftRow(idx, -1)}
                    >
                      <ArrowUp className="h-4 w-4" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Move item down"
                      disabled={idx === draftItems.length - 1}
                      onClick={() => moveDraftRow(idx, 1)}
                    >
                      <ArrowDown className="h-4 w-4" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Remove item"
                      disabled={draftItems.length <= 1}
                      onClick={() => setDraftItems((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <select
                    aria-label="Phase"
                    value={item.phaseNo}
                    onChange={(e) => {
                      const no = Number(e.target.value);
                      const preset = PHASE_PRESETS.find((p) => p.no === no);
                      setDraftItems((prev) =>
                        prev.map((row, i) =>
                          i === idx
                            ? { ...row, phaseNo: no, phaseTitle: preset?.title ?? `Phase ${no}` }
                            : row,
                        ),
                      );
                    }}
                    className="min-h-[44px] px-2 py-1.5 text-xs rounded-[var(--radius-control)] bg-[var(--color-surface)] border border-[var(--color-border)] col-span-2"
                  >
                    {PHASE_PRESETS.map((p) => (
                      <option key={p.no} value={p.no}>
                        {p.title}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Tooth"
                    value={item.toothCode}
                    onChange={(e) =>
                      setDraftItems((prev) =>
                        prev.map((row, i) =>
                          i === idx
                            ? { ...row, toothCode: e.target.value as FdiToothCode | '' }
                            : row,
                        ),
                      )
                    }
                    className="min-h-[44px] px-2 py-1.5 text-xs rounded-[var(--radius-control)] bg-[var(--color-surface)] border border-[var(--color-border)]"
                  >
                    <option value="">General</option>
                    {ALL_FDI_TEETH.map((t) => (
                      <option key={t} value={t}>
                        Tooth {formatToothCode(t, numberingSystem)}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Surface"
                    value={item.surface}
                    onChange={(e) =>
                      setDraftItems((prev) =>
                        prev.map((row, i) =>
                          i === idx
                            ? { ...row, surface: e.target.value as ToothSurface | '' }
                            : row,
                        ),
                      )
                    }
                    className="min-h-[44px] px-2 py-1.5 text-xs rounded-[var(--radius-control)] bg-[var(--color-surface)] border border-[var(--color-border)]"
                  >
                    <option value="">Surface</option>
                    {TOOTH_SURFACES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <FormField id={`item-price-${item.key}`} label={`Fee (${currency})`}>
                    <Input
                      inputMode="decimal"
                      value={item.priceStr}
                      onChange={(e) =>
                        setDraftItems((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, priceStr: e.target.value } : row,
                          ),
                        )
                      }
                    />
                  </FormField>
                  <FormField id={`item-disc-${item.key}`} label={`Discount (${currency})`}>
                    <Input
                      inputMode="decimal"
                      value={item.discountStr}
                      onChange={(e) =>
                        setDraftItems((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, discountStr: e.target.value } : row,
                          ),
                        )
                      }
                    />
                  </FormField>
                </div>
              </div>
            ))}
          </div>

          <FormField id="plan-notes" label="Notes for patient">
            <Input
              value={planNotes}
              onChange={(e) => setPlanNotes(e.target.value)}
              placeholder="Optional explanation of phases or financing"
            />
          </FormField>
        </form>
      </ResponsiveSheet>

      {/* Present / Print-friendly Patient View */}
      <ResponsiveSheet
        open={Boolean(presentingPlan)}
        onOpenChange={(open) => {
          if (!open) setPresentingPlan(null);
        }}
        desktopMode="dialog"
        title={presentingPlan?.title ?? 'Treatment Plan Summary'}
        description={`Prepared for ${patientName} · ${presentingPlan?.optionLabel ?? ''}`}
      >
        {presentingPlan ? (
          <div className="space-y-5">
            <div className="flex justify-end print:hidden">
              <Button variant="secondary" size="sm" onClick={() => window.print()}>
                <Printer className="h-4 w-4" aria-hidden="true" />
                Print estimate
              </Button>
            </div>

            {presentingPlan.notes ? (
              <p className="text-sm text-[var(--color-text-secondary)]">{presentingPlan.notes}</p>
            ) : null}

            <ul className="divide-y divide-[var(--color-border)] border rounded-[var(--radius-control)] border-[var(--color-border)]">
              {presentingPlan.items.map((item) => (
                <li key={item.id} className="p-3.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-medium text-base">{item.procedureName}</div>
                    <div className="text-xs text-[var(--color-text-secondary)]">
                      {item.phaseTitle}
                      {item.toothCode
                        ? ` · Tooth ${formatToothCode(item.toothCode, numberingSystem)}`
                        : ''}
                    </div>
                  </div>
                  <div className="font-semibold text-base tabular-nums">
                    {formatMoney(item.lineTotal, currency)}
                  </div>
                </li>
              ))}
            </ul>

            <div className="flex items-center justify-between border-t border-[var(--color-border)] pt-3 text-lg font-semibold">
              <span>Total Estimated Care</span>
              <span className="tabular-nums">
                {formatMoney(presentingPlan.totalEstimate, currency)}
              </span>
            </div>

            {signaturePreviewUrl ? (
              <div className="space-y-1 pt-2">
                <p className="text-xs text-[var(--color-text-secondary)]">
                  Signed by {presentingPlan.acceptedByName}
                </p>
                <img
                  src={signaturePreviewUrl}
                  alt={`Signature of ${presentingPlan.acceptedByName ?? patientName}`}
                  className="max-h-32 rounded border border-[var(--color-border)] bg-white p-2"
                />
              </div>
            ) : null}
          </div>
        ) : null}
      </ResponsiveSheet>

      {/* Accept & Sign Sheet */}
      <ResponsiveSheet
        open={Boolean(acceptingPlan)}
        onOpenChange={(open) => {
          if (!open) setAcceptingPlan(null);
        }}
        title="Accept treatment plan"
        description={
          acceptingPlan
            ? `${acceptingPlan.title} — Total ${formatMoney(acceptingPlan.totalEstimate, currency)}`
            : undefined
        }
      >
        <form onSubmit={handleAcceptPlan} className="space-y-4">
          <FormField id="plan-signer" label="Patient / Guardian full name" required>
            <Input
              value={signedByName}
              onChange={(e) => setSignedByName(e.target.value)}
              required
            />
          </FormField>

          <SignaturePad onChange={setSignatureDataUrl} />

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setAcceptingPlan(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={accepting}>
              Confirm acceptance
            </Button>
          </div>
        </form>
      </ResponsiveSheet>
    </div>
  );
}
