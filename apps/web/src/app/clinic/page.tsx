'use client';

import * as React from 'react';
import { useSearchParams } from 'next/navigation';
import { DEFAULT_CHAIRS } from '@dental-crm/shared';
import { NoPermissionState, SkeletonCard, cn } from '@dental-crm/ui';
import { FlaskConical, Package, Receipt, Wrench } from 'lucide-react';
import { EquipmentTab } from '@/components/clinic/equipment-tab';
import { ExpensesTab } from '@/components/clinic/expenses-tab';
import { InventoryTab } from '@/components/clinic/inventory-tab';
import { LabCasesTab } from '@/components/clinic/lab-cases-tab';
import { useAuth } from '@/lib/auth';

type ClinicTabId = 'inventory' | 'equipment' | 'lab' | 'expenses';

function ClinicOperationsInner() {
  const searchParams = useSearchParams();
  const { clinic, can } = useAuth();

  const canReadInventory = can('inventory:read');
  const canWriteInventory = can('inventory:write');
  const canReadExpenses = can('expenses:read');
  const canWriteExpenses = can('expenses:write');

  const initialTab = searchParams.get('tab');

  const [activeTab, setActiveTab] = React.useState<ClinicTabId>(() => {
    if (initialTab === 'expenses' && canReadExpenses) return 'expenses';
    if (initialTab === 'equipment' && canReadInventory) return 'equipment';
    if (initialTab === 'lab' && canReadInventory) return 'lab';
    if (canReadInventory) return 'inventory';
    return 'expenses';
  });

  React.useEffect(() => {
    if (initialTab === 'expenses' && canReadExpenses) setActiveTab('expenses');
    else if (initialTab === 'equipment' && canReadInventory) setActiveTab('equipment');
    else if (initialTab === 'lab' && canReadInventory) setActiveTab('lab');
    else if (initialTab === 'inventory' && canReadInventory) setActiveTab('inventory');
  }, [initialTab, canReadExpenses, canReadInventory]);

  if (!canReadInventory && !canReadExpenses) {
    return <NoPermissionState area="clinic operations" />;
  }

  const tabs: Array<{
    id: ClinicTabId;
    label: string;
    icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
    visible: boolean;
  }> = [
    { id: 'inventory', label: 'Inventory', icon: Package, visible: canReadInventory },
    { id: 'equipment', label: 'Equipment', icon: Wrench, visible: canReadInventory },
    { id: 'lab', label: 'Lab Cases', icon: FlaskConical, visible: canReadInventory },
    { id: 'expenses', label: 'Expenses', icon: Receipt, visible: canReadExpenses },
  ];

  const currency = clinic?.currency ?? 'USD';
  const chairs =
    clinic?.settings.chairs && clinic.settings.chairs.length > 0
      ? clinic.settings.chairs
      : DEFAULT_CHAIRS;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl md:text-3xl font-semibold text-[var(--color-text-primary)]">
          Clinic Operations
        </h1>
        <p className="text-sm text-[var(--color-text-secondary)]">
          Manage consumables &amp; batch expiry, equipment maintenance, lab cases, and clinic
          expenses.
        </p>
      </div>

      <div
        role="tablist"
        aria-label="Clinic operations sections"
        className="flex items-center gap-2 overflow-x-auto pb-1 border-b border-[var(--color-border)]"
      >
        {tabs
          .filter((t) => t.visible)
          .map((tab) => {
            const Icon = tab.icon;
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={selected}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'min-h-[44px] px-3.5 rounded-t-[var(--radius-control)] inline-flex items-center gap-2 text-sm font-medium whitespace-nowrap border-b-2 transition-colors',
                  'focus-visible:outline-2 focus-visible:outline-[var(--color-focus-ring)]',
                  selected
                    ? 'border-[var(--color-primary)] text-[var(--color-primary-dark)] dark:text-[var(--color-primary)] bg-[var(--color-primary-soft)]/50'
                    : 'border-transparent text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-subtle)]',
                )}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden={true} />
                <span>{tab.label}</span>
              </button>
            );
          })}
      </div>

      {activeTab === 'inventory' && canReadInventory ? (
        <InventoryTab currency={currency} canWrite={canWriteInventory} />
      ) : null}
      {activeTab === 'equipment' && canReadInventory ? (
        <EquipmentTab currency={currency} chairs={chairs} canWrite={canWriteInventory} />
      ) : null}
      {activeTab === 'lab' && canReadInventory ? (
        <LabCasesTab currency={currency} canWrite={canWriteInventory} />
      ) : null}
      {activeTab === 'expenses' && canReadExpenses ? (
        <ExpensesTab currency={currency} canWrite={canWriteExpenses} />
      ) : null}
    </div>
  );
}

export default function ClinicPage() {
  return (
    <React.Suspense fallback={<SkeletonCard />}>
      <ClinicOperationsInner />
    </React.Suspense>
  );
}
