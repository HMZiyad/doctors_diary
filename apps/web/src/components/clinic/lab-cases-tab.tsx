'use client';

import * as React from 'react';
import {
  LAB_CASE_STATUSES,
  LAB_CASE_STATUS_LABELS,
  formatMinorForInput,
  formatMoney,
  parseMajorToMinorUnits,
  type LabCaseRecord,
  type LabCaseStatus,
  type PatientSummary,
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
import { ArrowRight, FlaskConical, Plus, Search } from 'lucide-react';
import { operationsApi, patientsApi } from '@/lib/api';

function nextLabStatus(status: LabCaseStatus): LabCaseStatus | null {
  switch (status) {
    case 'sent':
      return 'in_progress';
    case 'in_progress':
      return 'received';
    case 'received':
      return 'fitted';
    default:
      return null;
  }
}

export function LabCasesTab({ currency, canWrite }: { currency: string; canWrite: boolean }) {
  const { toast } = useToast();

  const [cases, setCases] = React.useState<LabCaseRecord[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [mobileStatusFilter, setMobileStatusFilter] = React.useState<'all' | LabCaseStatus>('all');

  const [addOpen, setAddOpen] = React.useState(false);
  const [selectedPatient, setSelectedPatient] = React.useState<{
    id: string;
    name: string;
    chartNumber?: string;
  } | null>(null);
  const [patientSearch, setPatientSearch] = React.useState('');
  const [patientResults, setPatientResults] = React.useState<PatientSummary[]>([]);
  const [labVendorName, setLabVendorName] = React.useState('');
  const [caseType, setCaseType] = React.useState('');
  const [toothInput, setToothInput] = React.useState('');
  const [shade, setShade] = React.useState('');
  const [costInput, setCostInput] = React.useState('0.00');
  const [sentDate, setSentDate] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = React.useState('');
  const [instructions, setInstructions] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  const loadLabCases = React.useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await operationsApi.listLabCases();
      setCases(list);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load lab cases.');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadLabCases();
  }, [loadLabCases]);

  React.useEffect(() => {
    if (!addOpen || selectedPatient) return;
    const trimmed = patientSearch.trim();
    if (!trimmed) {
      setPatientResults([]);
      return;
    }
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const res = await patientsApi.list({ query: trimmed, limit: 6 });
        if (active) setPatientResults(res.items);
      } catch {
        if (active) setPatientResults([]);
      }
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [addOpen, patientSearch, selectedPatient]);

  const handleAdvance = async (c: LabCaseRecord, next: LabCaseStatus) => {
    try {
      const updated = await operationsApi.updateLabCase(c.id, { status: next });
      setCases((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      toast({
        title: `${updated.caseType} moved to ${LAB_CASE_STATUS_LABELS[next]}`,
        tone: 'success',
      });
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : 'Unable to update lab case.',
        tone: 'danger',
      });
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const created = await operationsApi.createLabCase({
        patientId: selectedPatient?.id ?? null,
        labVendorName: labVendorName.trim(),
        caseType: caseType.trim(),
        toothCodes: toothInput
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        shade: shade.trim() || null,
        instructions: instructions.trim() || null,
        cost: parseMajorToMinorUnits(costInput || '0', currency),
        sentDate,
        dueDate: dueDate || null,
      });
      setCases((prev) => [created, ...prev]);
      setAddOpen(false);
      setSelectedPatient(null);
      setLabVendorName('');
      setCaseType('');
      setToothInput('');
      setShade('');
      setInstructions('');
      toast({ title: 'Lab case logged', tone: 'success' });
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : 'Unable to create lab case.',
        tone: 'danger',
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <SkeletonCard />;

  const overdueCount = cases.filter((c) => c.isOverdue).length;

  return (
    <div className="space-y-4">
      {overdueCount > 0 ? (
        <AlertBanner tone="warning" title="Overdue Lab Cases">
          {overdueCount} lab case(s) have passed their expected delivery date.
        </AlertBanner>
      ) : null}

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle>Dental Lab Cases</CardTitle>
            <CardDescription>
              Board view across Sent → In Progress → Received → Fitted with shades and lab costs.
            </CardDescription>
          </div>
          {canWrite ? (
            <Button
              onClick={() => {
                setCostInput(formatMinorForInput(0, currency));
                setAddOpen(true);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              New Lab Case
            </Button>
          ) : null}
        </CardHeader>
        <CardContent>
          {errorMsg ? (
            <AlertBanner tone="danger">{errorMsg}</AlertBanner>
          ) : cases.length === 0 ? (
            <EmptyState
              icon={<FlaskConical className="h-6 w-6" aria-hidden="true" />}
              title="No lab cases yet"
              description="Track crowns, bridges, dentures, aligners, and night guards with your partner labs."
            />
          ) : (
            <>
              {/* Desktop Kanban Board View */}
              <div className="hidden md:grid md:grid-cols-4 gap-3">
                {LAB_CASE_STATUSES.map((colStatus) => {
                  const colItems = cases.filter((c) => c.status === colStatus);
                  return (
                    <div
                      key={colStatus}
                      className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-subtle)]/50 p-3 space-y-2.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-secondary)]">
                          {LAB_CASE_STATUS_LABELS[colStatus]}
                        </span>
                        <Badge tone="neutral">{colItems.length}</Badge>
                      </div>

                      {colItems.length === 0 ? (
                        <p className="text-xs text-[var(--color-text-secondary)] py-4 text-center">
                          Empty
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {colItems.map((c) => {
                            const next = nextLabStatus(c.status);
                            return (
                              <div
                                key={c.id}
                                className="rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-bg)] p-2.5 space-y-1.5 text-xs shadow-sm"
                              >
                                <div className="flex items-start justify-between gap-1">
                                  <span className="font-semibold text-[var(--color-text-primary)]">
                                    {c.caseType}
                                  </span>
                                  {c.isOverdue ? <Badge tone="danger">Overdue</Badge> : null}
                                </div>
                                {c.patientName ? (
                                  <p className="text-[var(--color-text-primary)] font-medium">
                                    {c.patientName} ({c.patientChartNumber})
                                  </p>
                                ) : null}
                                <p className="text-[var(--color-text-secondary)]">
                                  {c.labVendorName}
                                  {c.shade ? ` · Shade ${c.shade}` : ''}
                                  {c.toothCodes.length > 0 ? ` · #${c.toothCodes.join(',')}` : ''}
                                </p>
                                <div className="flex items-center justify-between pt-1 border-t border-[var(--color-border)]">
                                  <span className="tabular-nums font-medium">
                                    {formatMoney(c.cost, currency)}
                                  </span>
                                  {c.dueDate ? (
                                    <span className="text-[var(--color-text-secondary)]">
                                      Due {c.dueDate}
                                    </span>
                                  ) : null}
                                </div>
                                {canWrite && next ? (
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    className="w-full mt-1"
                                    onClick={() => void handleAdvance(c, next)}
                                  >
                                    <span>Move to {LAB_CASE_STATUS_LABELS[next]}</span>
                                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                                  </Button>
                                ) : null}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Mobile / Small Screen List View with Status Filter */}
              <div className="md:hidden space-y-3">
                <div className="flex flex-wrap gap-1.5">
                  {(['all', ...LAB_CASE_STATUSES] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setMobileStatusFilter(s)}
                      className={`px-3 py-1 rounded-full text-xs font-medium border ${
                        mobileStatusFilter === s
                          ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)] text-[var(--color-primary-dark)]'
                          : 'border-[var(--color-border)] text-[var(--color-text-secondary)]'
                      }`}
                    >
                      {s === 'all' ? 'All' : LAB_CASE_STATUS_LABELS[s]}
                    </button>
                  ))}
                </div>

                {cases
                  .filter((c) => mobileStatusFilter === 'all' || c.status === mobileStatusFilter)
                  .map((c) => {
                    const next = nextLabStatus(c.status);
                    return (
                      <div
                        key={c.id}
                        className="rounded-[var(--radius-control)] border border-[var(--color-border)] p-3 space-y-2 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-sm">{c.caseType}</span>
                          <Badge tone="info">{LAB_CASE_STATUS_LABELS[c.status]}</Badge>
                        </div>
                        <p className="text-[var(--color-text-secondary)]">
                          {c.labVendorName} · {c.patientName ?? 'General'} ·{' '}
                          {formatMoney(c.cost, currency)}
                        </p>
                        {canWrite && next ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => void handleAdvance(c, next)}
                          >
                            Move to {LAB_CASE_STATUS_LABELS[next]}
                          </Button>
                        ) : null}
                      </div>
                    );
                  })}
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* New Lab Case Sheet */}
      <ResponsiveSheet
        open={addOpen}
        onOpenChange={setAddOpen}
        desktopMode="dialog"
        title="Send Lab Case"
        description="Log prosthesis details, shade, expected return date, and lab cost."
      >
        <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
          <div className="space-y-2">
            <label className="block text-sm font-medium">Patient (optional)</label>
            {selectedPatient ? (
              <div className="flex items-center justify-between rounded-[var(--radius-control)] border border-[var(--color-border)] px-3 py-2 text-sm">
                <span>
                  {selectedPatient.name} ({selectedPatient.chartNumber})
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setSelectedPatient(null)}
                >
                  Clear
                </Button>
              </div>
            ) : (
              <div className="space-y-1.5">
                <div className="relative">
                  <Search
                    className="h-4 w-4 text-[var(--color-text-secondary)] absolute left-3 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <Input
                    type="search"
                    className="pl-9"
                    placeholder="Link patient by name or PT-1001…"
                    value={patientSearch}
                    onChange={(e) => setPatientSearch(e.target.value)}
                  />
                </div>
                {patientResults.length > 0 ? (
                  <ul className="max-h-32 overflow-y-auto divide-y divide-[var(--color-border)] rounded-[var(--radius-control)] border border-[var(--color-border)] text-xs">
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
                          {p.name} ({p.chartNumber})
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField id="lab-vendor" label="Lab Vendor" required>
              <Input
                id="lab-vendor"
                required
                placeholder="Precision Ceramic Lab"
                value={labVendorName}
                onChange={(e) => setLabVendorName(e.target.value)}
              />
            </FormField>
            <FormField id="lab-type" label="Case Type" required>
              <Input
                id="lab-type"
                required
                placeholder="Zirconia Crown / Night Guard"
                value={caseType}
                onChange={(e) => setCaseType(e.target.value)}
              />
            </FormField>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <FormField id="lab-teeth" label="Tooth # (comma)">
              <Input
                id="lab-teeth"
                placeholder="46"
                value={toothInput}
                onChange={(e) => setToothInput(e.target.value)}
              />
            </FormField>
            <FormField id="lab-shade" label="Shade">
              <Input
                id="lab-shade"
                placeholder="A2"
                value={shade}
                onChange={(e) => setShade(e.target.value)}
              />
            </FormField>
            <FormField id="lab-cost" label={`Cost (${currency})`}>
              <Input
                id="lab-cost"
                className="text-right tabular-nums"
                value={costInput}
                onChange={(e) => setCostInput(e.target.value)}
              />
            </FormField>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <FormField id="lab-sent" label="Sent Date" required>
              <Input
                id="lab-sent"
                type="date"
                required
                value={sentDate}
                onChange={(e) => setSentDate(e.target.value)}
              />
            </FormField>
            <FormField id="lab-due" label="Due Date">
              <Input
                id="lab-due"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </FormField>
          </div>

          <FormField id="lab-inst" label="Lab Instructions">
            <textarea
              id="lab-inst"
              rows={2}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              className="w-full rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 text-sm"
            />
          </FormField>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Save Lab Case
            </Button>
          </div>
        </form>
      </ResponsiveSheet>
    </div>
  );
}
