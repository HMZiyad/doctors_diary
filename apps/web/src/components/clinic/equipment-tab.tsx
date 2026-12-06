'use client';

import * as React from 'react';
import {
  formatMinorForInput,
  formatMoney,
  parseMajorToMinorUnits,
  type ClinicChair,
  type EquipmentMaintenanceLogRecord,
  type EquipmentRecord,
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
import { AlertTriangle, CheckCircle2, History, Plus, ShieldCheck, Wrench } from 'lucide-react';
import { operationsApi } from '@/lib/api';

export function EquipmentTab({
  currency,
  chairs,
  canWrite,
}: {
  currency: string;
  chairs: ClinicChair[];
  canWrite: boolean;
}) {
  const { toast } = useToast();

  const [items, setItems] = React.useState<EquipmentRecord[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  // Add equipment form
  const [addOpen, setAddOpen] = React.useState(false);
  const [name, setName] = React.useState('');
  const [model, setModel] = React.useState('');
  const [serialNumber, setSerialNumber] = React.useState('');
  const [supplier, setSupplier] = React.useState('');
  const [chairId, setChairId] = React.useState('');
  const [purchaseCostInput, setPurchaseCostInput] = React.useState('0.00');
  const [warrantyExpiry, setWarrantyExpiry] = React.useState('');
  const [maintenanceIntervalDays, setMaintenanceIntervalDays] = React.useState('90');
  const [nextMaintenanceDate, setNextMaintenanceDate] = React.useState('');
  const [savingEquip, setSavingEquip] = React.useState(false);

  // Maintenance log form
  const [maintTarget, setMaintTarget] = React.useState<EquipmentRecord | null>(null);
  const [serviceDate, setServiceDate] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [technician, setTechnician] = React.useState('');
  const [serviceCostInput, setServiceCostInput] = React.useState('0.00');
  const [summary, setSummary] = React.useState('');
  const [savingMaint, setSavingMaint] = React.useState(false);

  // Maintenance logs viewer
  const [logsTarget, setLogsTarget] = React.useState<EquipmentRecord | null>(null);
  const [logs, setLogs] = React.useState<EquipmentMaintenanceLogRecord[]>([]);
  const [loadingLogs, setLoadingLogs] = React.useState(false);

  const loadEquipment = React.useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await operationsApi.listEquipment();
      setItems(list);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load equipment.');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadEquipment();
  }, [loadEquipment]);

  const openLogs = async (eqItem: EquipmentRecord) => {
    setLogsTarget(eqItem);
    setLoadingLogs(true);
    try {
      const data = await operationsApi.listMaintenanceLogs(eqItem.id);
      setLogs(data);
    } catch {
      setLogs([]);
    } finally {
      setLoadingLogs(false);
    }
  };

  const handleCreateEquipment = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingEquip(true);
    try {
      const created = await operationsApi.createEquipment({
        name: name.trim(),
        model: model.trim() || null,
        serialNumber: serialNumber.trim() || null,
        supplier: supplier.trim() || null,
        chairId: chairId || null,
        purchaseCost: parseMajorToMinorUnits(purchaseCostInput || '0', currency),
        warrantyExpiry: warrantyExpiry || null,
        maintenanceIntervalDays: maintenanceIntervalDays ? Number(maintenanceIntervalDays) : null,
        nextMaintenanceDate: nextMaintenanceDate || null,
        status: 'active',
      });
      setItems((prev) => [...prev, created]);
      setAddOpen(false);
      setName('');
      setModel('');
      setSerialNumber('');
      setSupplier('');
      toast({ title: `${created.name} added to equipment register`, tone: 'success' });
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : 'Unable to save equipment.',
        tone: 'danger',
      });
    } finally {
      setSavingEquip(false);
    }
  };

  const handleRecordMaintenance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!maintTarget) return;
    setSavingMaint(true);
    try {
      const res = await operationsApi.recordMaintenance(maintTarget.id, {
        serviceDate,
        technician: technician.trim() || null,
        cost: parseMajorToMinorUnits(serviceCostInput || '0', currency),
        summary: summary.trim(),
      });
      setItems((prev) => prev.map((item) => (item.id === res.equipment.id ? res.equipment : item)));
      setMaintTarget(null);
      setTechnician('');
      setSummary('');
      toast({ title: `Maintenance logged for ${res.equipment.name}`, tone: 'success' });
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : 'Unable to log maintenance.',
        tone: 'danger',
      });
    } finally {
      setSavingMaint(false);
    }
  };

  if (loading) return <SkeletonCard />;

  const overdueCount = items.filter((e) => e.maintenanceOverdue).length;

  return (
    <div className="space-y-4">
      {overdueCount > 0 ? (
        <AlertBanner tone="warning" title="Equipment Maintenance Overdue">
          {overdueCount} device(s) need calibration or scheduled servicing.
        </AlertBanner>
      ) : null}

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle>Equipment Register &amp; Maintenance</CardTitle>
            <CardDescription>
              Track warranties, serial numbers, chair assignments, and calibration logs.
            </CardDescription>
          </div>
          {canWrite ? (
            <Button
              onClick={() => {
                setPurchaseCostInput(formatMinorForInput(0, currency));
                setAddOpen(true);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Equipment
            </Button>
          ) : null}
        </CardHeader>
        <CardContent>
          {errorMsg ? (
            <AlertBanner tone="danger">{errorMsg}</AlertBanner>
          ) : items.length === 0 ? (
            <EmptyState
              icon={<Wrench className="h-6 w-6" aria-hidden="true" />}
              title="No equipment registered"
              description="Add autoclaves, compressors, imaging sensors, and chairs to track warranty and servicing."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {items.map((eqItem) => (
                <Card key={eqItem.id}>
                  <CardContent className="p-4 space-y-2.5 text-sm">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-[var(--color-text-primary)]">
                          {eqItem.name}
                        </p>
                        <p className="text-xs text-[var(--color-text-secondary)]">
                          {[eqItem.model, eqItem.serialNumber ? `S/N ${eqItem.serialNumber}` : null]
                            .filter(Boolean)
                            .join(' · ') || 'No model / serial recorded'}
                        </p>
                      </div>
                      {eqItem.maintenanceOverdue ? (
                        <Badge
                          tone="danger"
                          icon={<AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />}
                        >
                          Service Due
                        </Badge>
                      ) : (
                        <Badge
                          tone="success"
                          icon={<CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}
                        >
                          Active
                        </Badge>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2 text-xs">
                      {eqItem.warrantyExpiry ? (
                        <Badge
                          tone={
                            eqItem.warrantyExpired
                              ? 'danger'
                              : eqItem.warrantyExpiringSoon
                                ? 'warning'
                                : 'info'
                          }
                          icon={<ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />}
                        >
                          {eqItem.warrantyExpired
                            ? `Warranty expired (${eqItem.warrantyExpiry})`
                            : `Warranty until ${eqItem.warrantyExpiry}`}
                        </Badge>
                      ) : null}
                      {eqItem.chairId ? (
                        <Badge tone="neutral">
                          {chairs.find((c) => c.id === eqItem.chairId)?.name ?? eqItem.chairId}
                        </Badge>
                      ) : null}
                    </div>

                    <div className="text-xs text-[var(--color-text-secondary)] flex flex-wrap justify-between gap-2 pt-1 border-t border-[var(--color-border)]">
                      <span>
                        Next service:{' '}
                        <strong>{eqItem.nextMaintenanceDate ?? 'Not scheduled'}</strong>
                      </span>
                      <span className="tabular-nums">
                        Cost: {formatMoney(eqItem.purchaseCost, currency)}
                      </span>
                    </div>

                    <div className="flex flex-wrap justify-end gap-2 pt-1">
                      <Button size="sm" variant="ghost" onClick={() => void openLogs(eqItem)}>
                        <History className="h-4 w-4" aria-hidden="true" />
                        Service Log
                      </Button>
                      {canWrite ? (
                        <Button
                          size="sm"
                          variant={eqItem.maintenanceOverdue ? 'primary' : 'secondary'}
                          onClick={() => {
                            setServiceCostInput(formatMinorForInput(0, currency));
                            setMaintTarget(eqItem);
                          }}
                        >
                          <Wrench className="h-4 w-4" aria-hidden="true" />
                          Log Service
                        </Button>
                      ) : null}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Add Equipment Sheet */}
      <ResponsiveSheet
        open={addOpen}
        onOpenChange={setAddOpen}
        desktopMode="dialog"
        title="Register Equipment"
        description="Track clinic equipment warranty and calibration schedule."
      >
        <form onSubmit={(e) => void handleCreateEquipment(e)} className="space-y-4">
          <FormField id="eq-name" label="Equipment Name" required>
            <Input
              id="eq-name"
              required
              placeholder="Class-B Autoclave 23L"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </FormField>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField id="eq-model" label="Model">
              <Input id="eq-model" value={model} onChange={(e) => setModel(e.target.value)} />
            </FormField>
            <FormField id="eq-sn" label="Serial Number">
              <Input
                id="eq-sn"
                value={serialNumber}
                onChange={(e) => setSerialNumber(e.target.value)}
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <FormField id="eq-chair" label="Assigned Chair">
              <select
                id="eq-chair"
                value={chairId}
                onChange={(e) => setChairId(e.target.value)}
                className="w-full min-h-[44px] rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-bg)] px-3 text-sm"
              >
                <option value="">Shared / Sterilization room</option>
                {chairs.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField id="eq-cost" label={`Purchase Cost (${currency})`}>
              <Input
                id="eq-cost"
                className="text-right tabular-nums"
                value={purchaseCostInput}
                onChange={(e) => setPurchaseCostInput(e.target.value)}
              />
            </FormField>
            <FormField id="eq-supplier" label="Supplier">
              <Input
                id="eq-supplier"
                value={supplier}
                onChange={(e) => setSupplier(e.target.value)}
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <FormField id="eq-warranty" label="Warranty Expiry">
              <Input
                id="eq-warranty"
                type="date"
                value={warrantyExpiry}
                onChange={(e) => setWarrantyExpiry(e.target.value)}
              />
            </FormField>
            <FormField id="eq-interval" label="Service Interval (days)">
              <Input
                id="eq-interval"
                type="number"
                min={7}
                max={1095}
                value={maintenanceIntervalDays}
                onChange={(e) => setMaintenanceIntervalDays(e.target.value)}
              />
            </FormField>
            <FormField id="eq-next-maint" label="Next Service Date">
              <Input
                id="eq-next-maint"
                type="date"
                value={nextMaintenanceDate}
                onChange={(e) => setNextMaintenanceDate(e.target.value)}
              />
            </FormField>
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={savingEquip}>
              Register Equipment
            </Button>
          </div>
        </form>
      </ResponsiveSheet>

      {/* Log Maintenance Sheet */}
      <ResponsiveSheet
        open={Boolean(maintTarget)}
        onOpenChange={(v) => {
          if (!v) setMaintTarget(null);
        }}
        desktopMode="dialog"
        title={`Log Service · ${maintTarget?.name ?? ''}`}
        description="Updates maintenance history and advances the next service due date."
      >
        <form onSubmit={(e) => void handleRecordMaintenance(e)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <FormField id="maint-date" label="Service Date" required>
              <Input
                id="maint-date"
                type="date"
                required
                value={serviceDate}
                onChange={(e) => setServiceDate(e.target.value)}
              />
            </FormField>
            <FormField id="maint-tech" label="Technician / Vendor">
              <Input
                id="maint-tech"
                placeholder="Eng. Rafiq"
                value={technician}
                onChange={(e) => setTechnician(e.target.value)}
              />
            </FormField>
            <FormField id="maint-cost" label={`Service Cost (${currency})`}>
              <Input
                id="maint-cost"
                className="text-right tabular-nums"
                value={serviceCostInput}
                onChange={(e) => setServiceCostInput(e.target.value)}
              />
            </FormField>
          </div>

          <FormField id="maint-summary" label="Work Done / Calibration Summary" required>
            <textarea
              id="maint-summary"
              rows={3}
              required
              placeholder="Spore test passed, chamber cleaned, filter replaced…"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              className="w-full rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-2 text-sm"
            />
          </FormField>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setMaintTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={savingMaint}>
              Save Maintenance Log
            </Button>
          </div>
        </form>
      </ResponsiveSheet>

      {/* Maintenance History Viewer */}
      <ResponsiveSheet
        open={Boolean(logsTarget)}
        onOpenChange={(v) => {
          if (!v) setLogsTarget(null);
        }}
        title={`Maintenance History · ${logsTarget?.name ?? ''}`}
      >
        {loadingLogs ? (
          <SkeletonCard />
        ) : logs.length === 0 ? (
          <p className="text-sm text-[var(--color-text-secondary)]">
            No maintenance logs recorded yet.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--color-border)] text-xs">
            {logs.map((l) => (
              <li key={l.id} className="py-2.5 space-y-1">
                <div className="flex items-center justify-between font-medium">
                  <span>
                    {l.serviceDate} {l.technician ? `· ${l.technician}` : ''}
                  </span>
                  <span className="tabular-nums">{formatMoney(l.cost, currency)}</span>
                </div>
                <p className="text-[var(--color-text-secondary)]">{l.summary}</p>
              </li>
            ))}
          </ul>
        )}
      </ResponsiveSheet>
    </div>
  );
}
