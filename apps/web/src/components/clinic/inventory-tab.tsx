'use client';

import * as React from 'react';
import {
  INVENTORY_CATEGORIES,
  formatMinorForInput,
  formatMoney,
  parseMajorToMinorUnits,
  type InventoryCategory,
  type InventoryItemRecord,
  type StockMovementRecord,
  type StockMovementType,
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
  AlertTriangle,
  ArrowDownCircle,
  ArrowUpCircle,
  History,
  Package,
  Plus,
} from 'lucide-react';
import { operationsApi } from '@/lib/api';

export function InventoryTab({ currency, canWrite }: { currency: string; canWrite: boolean }) {
  const { toast } = useToast();

  const [items, setItems] = React.useState<InventoryItemRecord[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  // Add item sheet
  const [addOpen, setAddOpen] = React.useState(false);
  const [name, setName] = React.useState('');
  const [sku, setSku] = React.useState('');
  const [category, setCategory] = React.useState<InventoryCategory>('materials');
  const [unit, setUnit] = React.useState('box');
  const [initialQty, setInitialQty] = React.useState('10');
  const [reorderThreshold, setReorderThreshold] = React.useState('5');
  const [unitCostInput, setUnitCostInput] = React.useState('10.00');
  const [supplier, setSupplier] = React.useState('');
  const [savingItem, setSavingItem] = React.useState(false);

  // Stock movement sheet
  const [moveTarget, setMoveTarget] = React.useState<InventoryItemRecord | null>(null);
  const [moveType, setMoveType] = React.useState<StockMovementType>('in');
  const [moveQty, setMoveQty] = React.useState('5');
  const [batchNumber, setBatchNumber] = React.useState('');
  const [expiryDate, setExpiryDate] = React.useState('');
  const [moveReason, setMoveReason] = React.useState('');
  const [savingMove, setSavingMove] = React.useState(false);

  // History sheet
  const [historyItem, setHistoryItem] = React.useState<InventoryItemRecord | null>(null);
  const [movements, setMovements] = React.useState<StockMovementRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = React.useState(false);

  const loadInventory = React.useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await operationsApi.listInventory();
      setItems(list);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load inventory.');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadInventory();
  }, [loadInventory]);

  const openMovementSheet = (item: InventoryItemRecord, type: StockMovementType) => {
    setMoveTarget(item);
    setMoveType(type);
    setMoveQty(type === 'in' ? String(Math.max(1, item.reorderThreshold)) : '1');
    setBatchNumber('');
    setExpiryDate('');
    setMoveReason(type === 'in' ? 'Restock order received' : 'Chairside usage');
  };

  const openHistory = async (item: InventoryItemRecord) => {
    setHistoryItem(item);
    setLoadingHistory(true);
    try {
      const rows = await operationsApi.listStockMovements(item.id);
      setMovements(rows);
    } catch {
      setMovements([]);
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleCreateItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingItem(true);
    try {
      const created = await operationsApi.createInventoryItem({
        name: name.trim(),
        sku: sku.trim() || null,
        category,
        unit: unit.trim() || 'unit',
        currentQty: Math.max(0, Number(initialQty) || 0),
        reorderThreshold: Math.max(0, Number(reorderThreshold) || 0),
        unitCost: parseMajorToMinorUnits(unitCostInput || '0', currency),
        supplier: supplier.trim() || null,
      });
      setItems((prev) => [created, ...prev]);
      setAddOpen(false);
      setName('');
      setSku('');
      setSupplier('');
      toast({ title: `${created.name} added to inventory`, tone: 'success' });
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : 'Unable to add inventory item.',
        tone: 'danger',
      });
    } finally {
      setSavingItem(false);
    }
  };

  const handleRecordMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!moveTarget) return;
    setSavingMove(true);
    try {
      const qty = Number(moveQty) || 0;
      const res = await operationsApi.recordStockMovement(moveTarget.id, {
        type: moveType,
        qtyChange: qty,
        batchNumber: batchNumber.trim() || null,
        expiryDate: expiryDate || null,
        reason: moveReason.trim() || null,
      });
      setItems((prev) =>
        prev
          .map((i) => (i.id === res.item.id ? res.item : i))
          .sort((a, b) => (a.isLowStock === b.isLowStock ? 0 : a.isLowStock ? -1 : 1)),
      );
      setMoveTarget(null);
      toast({
        title: `Stock updated: ${res.item.name} (${res.item.currentQty} ${res.item.unit})`,
        tone: 'success',
      });
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : 'Unable to update stock.',
        tone: 'danger',
      });
    } finally {
      setSavingMove(false);
    }
  };

  if (loading) return <SkeletonCard />;

  const lowStockCount = items.filter((i) => i.isLowStock).length;
  const expiringCount = items.filter((i) => i.hasExpiringSoon).length;

  return (
    <div className="space-y-4">
      {lowStockCount > 0 || expiringCount > 0 ? (
        <AlertBanner tone="warning" title="Stock Attention Required">
          {lowStockCount > 0 ? `${lowStockCount} item(s) are at or below reorder threshold. ` : ''}
          {expiringCount > 0
            ? `${expiringCount} item(s) have batches expiring within 30 days.`
            : ''}
        </AlertBanner>
      ) : null}

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle>Inventory &amp; Consumables</CardTitle>
            <CardDescription>
              Low-stock items appear first with batch and expiry date tracking.
            </CardDescription>
          </div>
          {canWrite ? (
            <Button
              onClick={() => {
                setUnitCostInput(formatMinorForInput(1000, currency));
                setAddOpen(true);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Item
            </Button>
          ) : null}
        </CardHeader>
        <CardContent>
          {errorMsg ? (
            <AlertBanner tone="danger">{errorMsg}</AlertBanner>
          ) : items.length === 0 ? (
            <EmptyState
              icon={<Package className="h-6 w-6" aria-hidden="true" />}
              title="No inventory items yet"
              description="Track consumables, anesthetics, burs, composites, and batch expiries."
            />
          ) : (
            <div className="space-y-3">
              {items.map((item) => {
                const barMax = Math.max(item.reorderThreshold * 2, item.currentQty, 1);
                const pct = Math.min(100, Math.round((item.currentQty / barMax) * 100));
                return (
                  <div
                    key={item.id}
                    className={`rounded-[var(--radius-control)] border p-3.5 space-y-2.5 ${
                      item.isLowStock
                        ? 'border-amber-400 bg-amber-50/40 dark:bg-amber-950/20'
                        : 'border-[var(--color-border)]'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-sm text-[var(--color-text-primary)]">
                            {item.name}
                          </span>
                          <Badge tone="neutral" className="capitalize">
                            {item.category}
                          </Badge>
                          {item.isLowStock ? (
                            <Badge
                              tone="danger"
                              icon={<AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />}
                            >
                              Low stock
                            </Badge>
                          ) : null}
                          {item.hasExpiringSoon && item.nearestExpiryDate ? (
                            <Badge tone="warning">Exp {item.nearestExpiryDate}</Badge>
                          ) : null}
                        </div>
                        <p className="text-xs text-[var(--color-text-secondary)]">
                          {item.sku ? `SKU ${item.sku} · ` : ''}
                          Threshold: {item.reorderThreshold} {item.unit} · Cost:{' '}
                          <span className="tabular-nums">
                            {formatMoney(item.unitCost, currency)}
                          </span>
                          {item.supplier ? ` · ${item.supplier}` : ''}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <span className="text-sm font-bold tabular-nums mr-1">
                          {item.currentQty} {item.unit}
                        </span>
                        <Button size="sm" variant="ghost" onClick={() => void openHistory(item)}>
                          <History className="h-4 w-4" aria-hidden="true" />
                          Log
                        </Button>
                        {canWrite ? (
                          <>
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => openMovementSheet(item, 'out')}
                              disabled={item.currentQty <= 0}
                            >
                              <ArrowUpCircle className="h-4 w-4" aria-hidden="true" />
                              Use
                            </Button>
                            <Button
                              size="sm"
                              variant={item.isLowStock ? 'primary' : 'secondary'}
                              onClick={() => openMovementSheet(item, 'in')}
                            >
                              <ArrowDownCircle className="h-4 w-4" aria-hidden="true" />
                              {item.isLowStock ? 'Reorder' : 'Restock'}
                            </Button>
                          </>
                        ) : null}
                      </div>
                    </div>

                    <div className="h-2 w-full rounded-full bg-[var(--color-surface-subtle)] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          item.isLowStock ? 'bg-amber-500' : 'bg-emerald-600'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Add Inventory Item Sheet */}
      <ResponsiveSheet
        open={addOpen}
        onOpenChange={setAddOpen}
        desktopMode="dialog"
        title="Add Inventory Item"
        description="Track clinic consumables, stock thresholds, and unit cost."
      >
        <form onSubmit={(e) => void handleCreateItem(e)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <FormField id="inv-item-name" label="Item Name" required className="sm:col-span-2">
              <Input
                id="inv-item-name"
                required
                placeholder="Nitrile Gloves Medium"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </FormField>
            <FormField id="inv-item-sku" label="SKU">
              <Input id="inv-item-sku" value={sku} onChange={(e) => setSku(e.target.value)} />
            </FormField>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <FormField id="inv-item-cat" label="Category" className="col-span-2">
              <select
                id="inv-item-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as InventoryCategory)}
                className="w-full min-h-[44px] rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-bg)] px-3 text-sm capitalize"
              >
                {INVENTORY_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField id="inv-item-unit" label="Unit">
              <Input id="inv-item-unit" value={unit} onChange={(e) => setUnit(e.target.value)} />
            </FormField>
            <FormField id="inv-item-cost" label={`Unit Cost (${currency})`}>
              <Input
                id="inv-item-cost"
                className="text-right tabular-nums"
                value={unitCostInput}
                onChange={(e) => setUnitCostInput(e.target.value)}
              />
            </FormField>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <FormField id="inv-item-qty" label="Initial Qty">
              <Input
                id="inv-item-qty"
                type="number"
                min={0}
                value={initialQty}
                onChange={(e) => setInitialQty(e.target.value)}
              />
            </FormField>
            <FormField id="inv-item-thresh" label="Low-Stock Alert At">
              <Input
                id="inv-item-thresh"
                type="number"
                min={0}
                value={reorderThreshold}
                onChange={(e) => setReorderThreshold(e.target.value)}
              />
            </FormField>
            <FormField id="inv-item-supplier" label="Supplier" className="col-span-2 sm:col-span-1">
              <Input
                id="inv-item-supplier"
                value={supplier}
                onChange={(e) => setSupplier(e.target.value)}
              />
            </FormField>
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={savingItem}>
              Save Item
            </Button>
          </div>
        </form>
      </ResponsiveSheet>

      {/* Stock Movement Sheet */}
      <ResponsiveSheet
        open={Boolean(moveTarget)}
        onOpenChange={(v) => {
          if (!v) setMoveTarget(null);
        }}
        desktopMode="dialog"
        title={
          moveTarget
            ? `${moveType === 'in' ? 'Restock' : 'Stock Out'} · ${moveTarget.name}`
            : 'Stock Movement'
        }
        description={
          moveTarget ? `Current on-hand: ${moveTarget.currentQty} ${moveTarget.unit}` : undefined
        }
      >
        <form onSubmit={(e) => void handleRecordMovement(e)} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <FormField id="move-qty" label="Quantity" required>
              <Input
                id="move-qty"
                type="number"
                min={1}
                required
                value={moveQty}
                onChange={(e) => setMoveQty(e.target.value)}
              />
            </FormField>
            <FormField id="move-batch" label="Batch / Lot # (optional)">
              <Input
                id="move-batch"
                placeholder="LOT-2026A"
                value={batchNumber}
                onChange={(e) => setBatchNumber(e.target.value)}
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {moveType === 'in' ? (
              <FormField id="move-exp" label="Expiry Date (optional)">
                <Input
                  id="move-exp"
                  type="date"
                  value={expiryDate}
                  onChange={(e) => setExpiryDate(e.target.value)}
                />
              </FormField>
            ) : null}
            <FormField id="move-reason" label="Reason / Note">
              <Input
                id="move-reason"
                value={moveReason}
                onChange={(e) => setMoveReason(e.target.value)}
              />
            </FormField>
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setMoveTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={savingMove}>
              Confirm Movement
            </Button>
          </div>
        </form>
      </ResponsiveSheet>

      {/* Movement Log Sheet */}
      <ResponsiveSheet
        open={Boolean(historyItem)}
        onOpenChange={(v) => {
          if (!v) setHistoryItem(null);
        }}
        title={`Stock History · ${historyItem?.name ?? ''}`}
        description="Immutable stock in, out, and adjustment movements."
      >
        {loadingHistory ? (
          <SkeletonCard />
        ) : movements.length === 0 ? (
          <p className="text-sm text-[var(--color-text-secondary)]">No movements logged yet.</p>
        ) : (
          <ul className="divide-y divide-[var(--color-border)] text-xs">
            {movements.map((m) => (
              <li key={m.id} className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <div className="font-medium flex items-center gap-1.5">
                    <Badge tone={m.qtyChange >= 0 ? 'success' : 'warning'}>
                      {m.qtyChange >= 0 ? `+${m.qtyChange}` : m.qtyChange}
                    </Badge>
                    <span>{m.reason ?? m.type}</span>
                  </div>
                  <p className="text-[var(--color-text-secondary)] mt-0.5">
                    {new Date(m.createdAt).toLocaleString()}
                    {m.batchNumber ? ` · Batch ${m.batchNumber}` : ''}
                    {m.expiryDate ? ` · Exp ${m.expiryDate}` : ''}
                  </p>
                </div>
                <span className="font-semibold tabular-nums">Bal: {m.balanceAfter}</span>
              </li>
            ))}
          </ul>
        )}
      </ResponsiveSheet>
    </div>
  );
}
