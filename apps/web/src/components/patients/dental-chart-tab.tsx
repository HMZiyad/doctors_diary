'use client';

import * as React from 'react';
import {
  CHART_ENTRY_STATUSES,
  CHART_PALETTE_OPTIONS,
  TOOTH_NUMBERING_SYSTEMS,
  TOOTH_SURFACES,
  formatToothCode,
  type ChartEntryRecord,
  type ChartEntryStatus,
  type FdiToothCode,
  type PatientChartResponse,
  type ToothNumberingSystem,
  type ToothSurface,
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
import { Calendar, CheckCircle2, History, Layers, List, RotateCcw, Trash2 } from 'lucide-react';
import { chartApi } from '@/lib/api';
import { OdontogramChart, type DentitionMode, type ToothViewMode } from './odontogram-chart';

export function DentalChartTab({
  patientId,
  defaultNumberingSystem,
  canWrite,
}: {
  patientId: string;
  defaultNumberingSystem: ToothNumberingSystem;
  canWrite: boolean;
}) {
  const { toast } = useToast();
  const [chart, setChart] = React.useState<PatientChartResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const [dentition, setDentition] = React.useState<DentitionMode>('adult');
  const [numberingSystem, setNumberingSystem] =
    React.useState<ToothNumberingSystem>(defaultNumberingSystem);
  const [viewMode, setViewMode] = React.useState<ToothViewMode>('crown');
  const [asOfDate, setAsOfDate] = React.useState('');
  const [multiSelect, setMultiSelect] = React.useState(false);
  const [listView, setListView] = React.useState(false);
  const [showLegend, setShowLegend] = React.useState(true);

  const [selectedTeeth, setSelectedTeeth] = React.useState<FdiToothCode[]>(['36']);
  const [mobileInspectorOpen, setMobileInspectorOpen] = React.useState(false);

  // Entry editor state
  const [selectedSurfaces, setSelectedSurfaces] = React.useState<ToothSurface[]>(['O']);
  const [paletteSearch, setPaletteSearch] = React.useState('');
  const [selectedOptionCode, setSelectedOptionCode] = React.useState<string>('caries');
  const [entryStatus, setEntryStatus] = React.useState<ChartEntryStatus>('existing');
  const [entryNote, setEntryNote] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  const [voidTarget, setVoidTarget] = React.useState<ChartEntryRecord | null>(null);
  const [voidReason, setVoidReason] = React.useState('');
  const [voiding, setVoiding] = React.useState(false);

  const loadChart = React.useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const asOfIso = asOfDate ? `${asOfDate}T23:59:59.999Z` : undefined;
      const data = await chartApi.getChart(patientId, asOfIso ? { asOf: asOfIso } : {});
      setChart(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load dental chart.');
    } finally {
      setLoading(false);
    }
  }, [patientId, asOfDate]);

  React.useEffect(() => {
    void loadChart();
  }, [loadChart]);

  const handleSelectTooth = (code: FdiToothCode) => {
    if (multiSelect) {
      setSelectedTeeth((prev) =>
        prev.includes(code)
          ? prev.length > 1
            ? prev.filter((t) => t !== code)
            : prev
          : [...prev, code],
      );
    } else {
      setSelectedTeeth([code]);
      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
        setMobileInspectorOpen(true);
      }
    }
  };

  const toggleSurface = (surface: ToothSurface) => {
    if (surface === 'ALL') {
      setSelectedSurfaces(['ALL']);
      return;
    }
    setSelectedSurfaces((prev) => {
      const withoutAll = prev.filter((s) => s !== 'ALL');
      if (withoutAll.includes(surface)) {
        const next = withoutAll.filter((s) => s !== surface);
        return next.length > 0 ? next : ['ALL'];
      }
      return [...withoutAll, surface];
    });
  };

  const selectedOption =
    CHART_PALETTE_OPTIONS.find((o) => o.code === selectedOptionCode) ?? CHART_PALETTE_OPTIONS[0];

  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOption || selectedTeeth.length === 0) return;

    setSaving(true);
    try {
      const created = await chartApi.createEntries(patientId, {
        toothCodes: selectedTeeth,
        surfaces: selectedSurfaces,
        entryType: selectedOption.entryType,
        code: selectedOption.code,
        label: selectedOption.label,
        status: entryStatus,
        note: entryNote.trim() || null,
      });
      setEntryNote('');
      await loadChart();
      const firstCreated = created[0];
      toast({
        title: `Charted ${selectedOption.label} on ${selectedTeeth
          .map((t) => formatToothCode(t, numberingSystem))
          .join(', ')}`,
        tone: 'success',
        ...(created.length === 1 && firstCreated
          ? {
              undoLabel: 'Undo',
              onUndo: () => {
                void chartApi
                  .voidEntry(patientId, firstCreated.id, { reason: 'Quick undo after entry' })
                  .then(() => loadChart());
              },
            }
          : {}),
      });
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : 'Unable to save chart entry',
        tone: 'danger',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleVoidEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voidTarget) return;
    setVoiding(true);
    try {
      await chartApi.voidEntry(patientId, voidTarget.id, { reason: voidReason.trim() });
      setVoidTarget(null);
      setVoidReason('');
      await loadChart();
      toast({ title: 'Correction event recorded' });
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : 'Unable to record correction',
        tone: 'danger',
      });
    } finally {
      setVoiding(false);
    }
  };

  const primarySelectedTooth = selectedTeeth[0] ?? '36';
  const selectedToothEntries = chart?.teeth[primarySelectedTooth]?.activeEntries ?? [];

  const filteredPalette = CHART_PALETTE_OPTIONS.filter((opt) =>
    opt.label.toLowerCase().includes(paletteSearch.trim().toLowerCase()),
  );

  const inspectorPanel = (
    <div className="space-y-4">
      {canWrite && !asOfDate ? (
        <form onSubmit={handleSaveEntry} className="space-y-4">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-[var(--color-text-secondary)]">
              Selected {selectedTeeth.length > 1 ? 'teeth' : 'tooth'}:{' '}
              <strong className="text-[var(--color-text-primary)]">
                {selectedTeeth.map((t) => formatToothCode(t, numberingSystem)).join(', ')}
              </strong>
            </p>
            <p className="text-xs font-medium text-[var(--color-text-secondary)]">Surfaces</p>
            <div className="flex flex-wrap gap-1.5">
              {TOOTH_SURFACES.map((surface) => {
                const active = selectedSurfaces.includes(surface);
                return (
                  <button
                    key={surface}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleSurface(surface)}
                    className={`min-h-[44px] min-w-[44px] px-2.5 rounded-[var(--radius-control)] border text-xs font-semibold ${
                      active
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary-dark)] text-white dark:bg-[var(--color-primary)] dark:text-[#0b1820]'
                        : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)]'
                    }`}
                  >
                    {surface}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <Input
              type="search"
              aria-label="Filter conditions and treatments"
              placeholder="Search condition or treatment…"
              value={paletteSearch}
              onChange={(e) => setPaletteSearch(e.target.value)}
            />
            <div className="grid grid-cols-2 gap-1.5 max-h-48 overflow-y-auto pr-1">
              {filteredPalette.map((opt) => {
                const active = selectedOptionCode === opt.code;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setSelectedOptionCode(opt.code);
                      setEntryStatus(opt.defaultStatus);
                    }}
                    className={`min-h-[44px] px-2.5 py-1.5 rounded-[var(--radius-control)] border text-left text-xs font-medium ${
                      active
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)] text-[var(--color-primary-dark)] dark:text-[var(--color-primary)]'
                        : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-medium text-[var(--color-text-secondary)]">Status</p>
            <div className="grid grid-cols-3 gap-1.5">
              {CHART_ENTRY_STATUSES.map((st) => (
                <button
                  key={st}
                  type="button"
                  aria-pressed={entryStatus === st}
                  onClick={() => setEntryStatus(st)}
                  className={`min-h-[44px] px-2 rounded-[var(--radius-control)] border text-xs font-medium capitalize ${
                    entryStatus === st
                      ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)] text-[var(--color-primary-dark)] dark:text-[var(--color-primary)]'
                      : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)]'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <FormField id="chart-entry-note" label="Clinical note (optional)">
            <Input
              value={entryNote}
              onChange={(e) => setEntryNote(e.target.value)}
              placeholder="e.g. Deep occlusal caries"
            />
          </FormField>

          <Button type="submit" className="w-full" loading={saving}>
            Save to chart
          </Button>
        </form>
      ) : asOfDate ? (
        <AlertBanner tone="info">
          Viewing historical chart as of {asOfDate}. Reset date to record new entries.
        </AlertBanner>
      ) : null}

      <div className="border-t border-[var(--color-border)] pt-3 space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-secondary)]">
          Tooth {formatToothCode(primarySelectedTooth, numberingSystem)} entries
        </p>
        {selectedToothEntries.length === 0 ? (
          <p className="text-xs text-[var(--color-text-secondary)]">
            No active findings recorded for this tooth.
          </p>
        ) : (
          <ul className="space-y-2">
            {selectedToothEntries.map((entry) => (
              <li
                key={entry.id}
                className="rounded-[var(--radius-control)] border border-[var(--color-border)] p-2.5 text-xs flex items-start justify-between gap-2"
              >
                <div className="space-y-0.5">
                  <div className="font-medium text-[var(--color-text-primary)]">
                    {entry.label} ({entry.surface})
                  </div>
                  <div className="text-[var(--color-text-secondary)] capitalize">
                    {entry.status} · {new Date(entry.recordedAt).toLocaleDateString()}
                  </div>
                  {entry.note ? (
                    <div className="text-[var(--color-text-secondary)]">{entry.note}</div>
                  ) : null}
                </div>
                {canWrite && !asOfDate ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Void ${entry.label}`}
                    onClick={() => {
                      setVoidTarget(entry);
                      setVoidReason('');
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );

  if (loading && !chart) {
    return <SkeletonCard />;
  }

  return (
    <div className="space-y-5">
      {errorMsg ? <AlertBanner tone="danger">{errorMsg}</AlertBanner> : null}

      {/* Toolbar */}
      <Card>
        <CardContent className="pt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Dentition type"
              value={dentition}
              onChange={(e) => setDentition(e.target.value as DentitionMode)}
              className="min-h-[44px] px-3 py-2 text-sm rounded-[var(--radius-control)] bg-[var(--color-surface)] border border-[var(--color-border)]"
            >
              <option value="adult">Adult (32)</option>
              <option value="primary">Primary (20)</option>
              <option value="mixed">Mixed dentition</option>
            </select>

            <select
              aria-label="Tooth numbering system"
              value={numberingSystem}
              onChange={(e) => setNumberingSystem(e.target.value as ToothNumberingSystem)}
              className="min-h-[44px] px-3 py-2 text-sm rounded-[var(--radius-control)] bg-[var(--color-surface)] border border-[var(--color-border)]"
            >
              {TOOTH_NUMBERING_SYSTEMS.map((sys) => (
                <option key={sys} value={sys}>
                  {sys}
                </option>
              ))}
            </select>

            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setViewMode((v) => (v === 'crown' ? 'root' : 'crown'))}
            >
              {viewMode === 'crown' ? 'Crown view' : 'Root view'}
            </Button>

            {canWrite ? (
              <Button
                type="button"
                variant={multiSelect ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => {
                  setMultiSelect((m) => {
                    if (m && selectedTeeth.length > 1) {
                      setSelectedTeeth([selectedTeeth[0] ?? '36']);
                    }
                    return !m;
                  });
                }}
              >
                <Layers className="h-4 w-4" aria-hidden="true" />
                Multi-tooth ({selectedTeeth.length})
              </Button>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1.5">
              <Calendar className="h-4 w-4 text-[var(--color-text-secondary)]" aria-hidden="true" />
              <Input
                type="date"
                aria-label="View chart as of date"
                value={asOfDate}
                onChange={(e) => setAsOfDate(e.target.value)}
                className="w-40"
              />
              {asOfDate ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Reset as-of date to today"
                  onClick={() => setAsOfDate('')}
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                </Button>
              ) : null}
            </div>

            <Button
              type="button"
              variant={listView ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => setListView((v) => !v)}
            >
              <List className="h-4 w-4" aria-hidden="true" />
              {listView ? 'Chart view' : 'List view'}
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowLegend((l) => !l)}
            >
              {showLegend ? 'Hide legend' : 'Show legend'}
            </Button>
          </div>
        </CardContent>
      </Card>

      {showLegend ? (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Badge tone="danger">! Existing condition</Badge>
          <Badge tone="info">R Existing restoration</Badge>
          <Badge tone="warning">• Planned treatment</Badge>
          <Badge tone="success" icon={<CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}>
            Completed
          </Badge>
          <Badge tone="neutral">✕ Missing</Badge>
        </div>
      ) : null}

      {/* Main Chart + Side Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-5 items-start">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <div>
              <CardTitle>Dental Chart ({numberingSystem})</CardTitle>
              <CardDescription>
                {asOfDate
                  ? `Showing clinical state as of ${asOfDate}`
                  : 'Tap a tooth to inspect or chart conditions and procedures.'}
              </CardDescription>
            </div>
            {canWrite ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="lg:hidden"
                onClick={() => setMobileInspectorOpen(true)}
              >
                Edit Tooth {formatToothCode(primarySelectedTooth, numberingSystem)}
              </Button>
            ) : null}
          </CardHeader>
          <CardContent>
            {listView ? (
              Object.values(chart?.teeth ?? {}).length === 0 ? (
                <EmptyState
                  title="No chart findings yet"
                  description="Select any tooth in Chart view to record conditions or planned treatments."
                />
              ) : (
                <ul className="divide-y divide-[var(--color-border)]">
                  {Object.values(chart?.teeth ?? {}).map((tooth) => (
                    <li key={tooth.toothCode} className="py-3 space-y-1">
                      <div className="flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => handleSelectTooth(tooth.toothCode)}
                          className="font-semibold text-sm text-[var(--color-primary-dark)] dark:text-[var(--color-primary)] hover:underline"
                        >
                          Tooth {formatToothCode(tooth.toothCode, numberingSystem)} (FDI{' '}
                          {tooth.toothCode})
                        </button>
                        <span className="text-xs text-[var(--color-text-secondary)] capitalize">
                          {tooth.visualCategory.replace('_', ' ')}
                        </span>
                      </div>
                      <ul className="text-xs text-[var(--color-text-secondary)] space-y-0.5">
                        {tooth.activeEntries.map((e) => (
                          <li key={e.id}>
                            • {e.label} ({e.surface}) — {e.status} (
                            {new Date(e.recordedAt).toLocaleDateString()})
                          </li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ul>
              )
            ) : (
              <OdontogramChart
                dentition={dentition}
                numberingSystem={numberingSystem}
                viewMode={viewMode}
                teethState={chart?.teeth ?? {}}
                selectedTeeth={selectedTeeth}
                onToggleTooth={handleSelectTooth}
              />
            )}
          </CardContent>
        </Card>

        {/* Desktop / Tablet landscape persistent panel */}
        <Card className="hidden lg:block sticky top-44">
          <CardHeader>
            <CardTitle className="text-base">
              Tooth {formatToothCode(primarySelectedTooth, numberingSystem)}
            </CardTitle>
            <CardDescription>Canonical FDI {primarySelectedTooth}</CardDescription>
          </CardHeader>
          <CardContent>{inspectorPanel}</CardContent>
        </Card>
      </div>

      {/* Append-only Event Log */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <History className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
            <span>Chart Event History (Append-Only)</span>
          </CardTitle>
          <CardDescription>
            Every finding and correction is preserved chronologically.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!chart || chart.entries.length === 0 ? (
            <p className="text-sm text-[var(--color-text-secondary)]">No chart entries yet.</p>
          ) : (
            <ul className="divide-y divide-[var(--color-border)] text-sm">
              {chart.entries.slice(0, 20).map((entry) => (
                <li
                  key={entry.id}
                  className={`py-2.5 flex flex-wrap items-center justify-between gap-2 ${
                    entry.isVoided ? 'opacity-60 line-through' : ''
                  }`}
                >
                  <div>
                    <span className="font-medium">
                      Tooth {formatToothCode(entry.toothCode, numberingSystem)} ({entry.surface}):
                    </span>{' '}
                    <span>{entry.label}</span>{' '}
                    <Badge tone="neutral" className="ml-1 capitalize">
                      {entry.status}
                    </Badge>
                    {entry.voidReason ? (
                      <span className="text-xs text-[var(--color-text-secondary)] ml-2">
                        — {entry.voidReason}
                      </span>
                    ) : null}
                  </div>
                  <span className="text-xs text-[var(--color-text-secondary)] tabular-nums">
                    {entry.dentistName ?? 'Clinician'} ·{' '}
                    {new Date(entry.recordedAt).toLocaleString()}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Phone / Tablet Bottom Sheet */}
      <ResponsiveSheet
        open={mobileInspectorOpen}
        onOpenChange={setMobileInspectorOpen}
        title={`Tooth ${formatToothCode(primarySelectedTooth, numberingSystem)}`}
        description={`Canonical FDI ${primarySelectedTooth}`}
      >
        {inspectorPanel}
      </ResponsiveSheet>

      {/* Void / Correction Reason Dialog */}
      <ResponsiveSheet
        open={Boolean(voidTarget)}
        onOpenChange={(open) => {
          if (!open) setVoidTarget(null);
        }}
        desktopMode="dialog"
        title="Record chart correction"
        description="Clinical history is never deleted. Enter a short reason to mark this entry as voided."
      >
        <form onSubmit={handleVoidEntry} className="space-y-4">
          <FormField id="void-reason" label="Correction reason" required>
            <Input
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
              placeholder="e.g. Entered on wrong tooth"
              required
            />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setVoidTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" loading={voiding}>
              Void entry
            </Button>
          </div>
        </form>
      </ResponsiveSheet>
    </div>
  );
}
