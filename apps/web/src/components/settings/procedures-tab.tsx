'use client';

import * as React from 'react';
import {
  PROCEDURE_CATEGORIES,
  formatMinorForInput,
  formatMoney,
  parseMajorToMinorUnits,
  type ProcedureCatalogItem,
  type ProcedureCategory,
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
  ResponsiveTable,
  SkeletonCard,
  useToast,
} from '@dental-crm/ui';
import { Edit, Plus, Search, Trash2 } from 'lucide-react';
import { proceduresApi } from '@/lib/api';

export function ProceduresTab({ currency, canManage }: { currency: string; canManage: boolean }) {
  const { toast } = useToast();
  const [items, setItems] = React.useState<ProcedureCatalogItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [query, setQuery] = React.useState('');
  const [categoryFilter, setCategoryFilter] = React.useState<string>('');
  const [includeInactive, setIncludeInactive] = React.useState(false);

  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<ProcedureCatalogItem | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);

  const [code, setCode] = React.useState('');
  const [name, setName] = React.useState('');
  const [category, setCategory] = React.useState<ProcedureCategory>('restorative');
  const [description, setDescription] = React.useState('');
  const [priceStr, setPriceStr] = React.useState('0.00');
  const [costStr, setCostStr] = React.useState('0.00');
  const [durationMin, setDurationMin] = React.useState('30');

  const loadProcedures = React.useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await proceduresApi.list({
        ...(query.trim() ? { query: query.trim() } : {}),
        ...(categoryFilter ? { category: categoryFilter as ProcedureCategory } : {}),
        includeInactive,
      });
      setItems(list);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load procedure catalog.');
    } finally {
      setLoading(false);
    }
  }, [query, categoryFilter, includeInactive]);

  React.useEffect(() => {
    const timer = setTimeout(() => void loadProcedures(), 150);
    return () => clearTimeout(timer);
  }, [loadProcedures]);

  const openCreate = () => {
    setEditing(null);
    setFormError(null);
    setCode('');
    setName('');
    setCategory('restorative');
    setDescription('');
    setPriceStr('0.00');
    setCostStr('0.00');
    setDurationMin('30');
    setSheetOpen(true);
  };

  const openEdit = (item: ProcedureCatalogItem) => {
    setEditing(item);
    setFormError(null);
    setCode(item.code);
    setName(item.name);
    setCategory(item.category);
    setDescription(item.description ?? '');
    setPriceStr(formatMinorForInput(item.defaultPrice, currency));
    setCostStr(formatMinorForInput(item.estMaterialCost, currency));
    setDurationMin(String(item.estDurationMin));
    setSheetOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    let defaultPrice: number;
    let estMaterialCost: number;
    try {
      defaultPrice = parseMajorToMinorUnits(priceStr, currency);
      estMaterialCost = parseMajorToMinorUnits(costStr || '0', currency);
    } catch {
      setFormError('Please enter valid numbers for price and material cost.');
      return;
    }

    const estDurationMin = Number.parseInt(durationMin, 10) || 30;
    setSaving(true);
    try {
      const payload = {
        code: code.trim().toUpperCase(),
        name: name.trim(),
        category,
        description: description.trim() || null,
        defaultPrice,
        estMaterialCost,
        estDurationMin,
      };
      const saved = editing
        ? await proceduresApi.update(editing.id, payload)
        : await proceduresApi.create({ ...payload, isActive: true });

      toast({
        title: editing ? `Updated ${saved.code}` : `Added ${saved.code}`,
        tone: 'success',
      });
      setSheetOpen(false);
      await loadProcedures();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save procedure.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeactivate = async (item: ProcedureCatalogItem) => {
    try {
      await proceduresApi.archive(item.id);
      toast({ title: `${item.code} deactivated` });
      await loadProcedures();
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : 'Unable to deactivate procedure',
        tone: 'danger',
      });
    }
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-4">
          <div>
            <CardTitle>Procedure Catalog</CardTitle>
            <CardDescription>
              Standard dental procedure codes, default fees ({currency}), material costs, and chair
              durations.
            </CardDescription>
          </div>
          {canManage ? (
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add procedure
            </Button>
          ) : null}
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
            <div className="relative flex-1">
              <Search
                className="h-4 w-4 text-[var(--color-text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <Input
                type="search"
                aria-label="Search procedures"
                placeholder="Search by code (D2392) or name…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="pl-10"
              />
            </div>
            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="min-h-[44px] px-3 py-2 text-sm rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text-primary)] border border-[var(--color-border)] capitalize"
            >
              <option value="">All categories</option>
              {PROCEDURE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
            <label className="inline-flex items-center gap-2 text-sm min-h-[44px] px-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includeInactive}
                onChange={(e) => setIncludeInactive(e.target.checked)}
                className="h-4 w-4"
              />
              <span>Show inactive</span>
            </label>
          </div>

          {loading ? (
            <SkeletonCard />
          ) : errorMsg ? (
            <AlertBanner tone="danger">{errorMsg}</AlertBanner>
          ) : items.length === 0 ? (
            <EmptyState
              title="No matching procedures"
              description="Adjust your search filter or add a custom procedure to your clinic catalog."
            />
          ) : (
            <ResponsiveTable
              data={items}
              getRowKey={(p) => p.id}
              caption="Dental procedures catalog"
              columns={[
                {
                  key: 'code',
                  header: 'Code & Name',
                  render: (p) => (
                    <div>
                      <div className="font-medium text-[var(--color-text-primary)] flex items-center gap-2">
                        <span className="font-mono text-xs px-1.5 py-0.5 rounded bg-[var(--color-surface-subtle)]">
                          {p.code}
                        </span>
                        <span>{p.name}</span>
                        {!p.isActive ? <Badge tone="neutral">Inactive</Badge> : null}
                      </div>
                      <div className="text-xs text-[var(--color-text-secondary)] capitalize mt-0.5">
                        {p.category.replace(/_/g, ' ')} · {p.estDurationMin} min
                      </div>
                    </div>
                  ),
                },
                {
                  key: 'price',
                  header: 'Fee',
                  align: 'right',
                  render: (p) => (
                    <span className="font-medium tabular-nums">
                      {formatMoney(p.defaultPrice, currency)}
                    </span>
                  ),
                },
                {
                  key: 'cost',
                  header: 'Est. Material',
                  align: 'right',
                  desktopOnly: true,
                  render: (p) => (
                    <span className="tabular-nums text-[var(--color-text-secondary)]">
                      {formatMoney(p.estMaterialCost, currency)}
                    </span>
                  ),
                },
                ...(canManage
                  ? [
                      {
                        key: 'actions',
                        header: 'Actions',
                        align: 'right' as const,
                        render: (p: ProcedureCatalogItem) => (
                          <div className="inline-flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`Edit ${p.code}`}
                              onClick={() => openEdit(p)}
                            >
                              <Edit className="h-4 w-4" aria-hidden="true" />
                            </Button>
                            {p.isActive ? (
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label={`Deactivate ${p.code}`}
                                onClick={() => void handleDeactivate(p)}
                              >
                                <Trash2 className="h-4 w-4" aria-hidden="true" />
                              </Button>
                            ) : null}
                          </div>
                        ),
                      },
                    ]
                  : []),
              ]}
              renderMobileCard={(p) => (
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono text-xs text-[var(--color-text-secondary)]">
                        {p.code}
                      </span>
                      <div className="font-semibold text-sm">{p.name}</div>
                    </div>
                    <span className="font-semibold text-sm tabular-nums">
                      {formatMoney(p.defaultPrice, currency)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-[var(--color-text-secondary)]">
                    <span className="capitalize">
                      {p.category.replace(/_/g, ' ')} · {p.estDurationMin}m
                    </span>
                    {canManage ? (
                      <Button variant="secondary" size="sm" onClick={() => openEdit(p)}>
                        Edit
                      </Button>
                    ) : null}
                  </div>
                </div>
              )}
            />
          )}
        </CardContent>
      </Card>

      <ResponsiveSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        title={editing ? `Edit ${editing.code}` : 'Add procedure'}
        description={`Prices are stored accurately in minor units (${currency}).`}
      >
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {formError ? <AlertBanner tone="danger">{formError}</AlertBanner> : null}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField id="proc-code" label="Procedure code" required>
              <Input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="D2392"
                required
              />
            </FormField>

            <FormField id="proc-category" label="Category" required>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ProcedureCategory)}
                className="w-full min-h-[44px] px-3.5 py-2 text-base rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text-primary)] border border-[var(--color-border)] capitalize"
              >
                {PROCEDURE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat.replace(/_/g, ' ')}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField id="proc-name" label="Procedure name" required className="sm:col-span-2">
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Composite Resin Filling"
                required
              />
            </FormField>

            <FormField id="proc-price" label={`Default fee (${currency})`} required>
              <Input
                inputMode="decimal"
                value={priceStr}
                onChange={(e) => setPriceStr(e.target.value)}
                required
              />
            </FormField>

            <FormField id="proc-cost" label={`Est. material cost (${currency})`}>
              <Input
                inputMode="decimal"
                value={costStr}
                onChange={(e) => setCostStr(e.target.value)}
              />
            </FormField>

            <FormField id="proc-duration" label="Estimated duration (minutes)">
              <Input
                type="number"
                min={5}
                max={480}
                value={durationMin}
                onChange={(e) => setDurationMin(e.target.value)}
              />
            </FormField>
          </div>

          <FormField id="proc-desc" label="Description">
            <Input value={description} onChange={(e) => setDescription(e.target.value)} />
          </FormField>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setSheetOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Save procedure
            </Button>
          </div>
        </form>
      </ResponsiveSheet>
    </div>
  );
}
