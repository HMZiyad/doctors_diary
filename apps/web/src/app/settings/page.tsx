'use client';

import * as React from 'react';
import { NoPermissionState, cn } from '@dental-crm/ui';
import { Building2, Clock, FileText, ListChecks, Lock, Users } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { AuditLogTab } from '@/components/settings/audit-log-tab';
import { ChairsHoursTab } from '@/components/settings/chairs-hours-tab';
import { ClinicProfileTab } from '@/components/settings/clinic-profile-tab';
import { ProceduresTab } from '@/components/settings/procedures-tab';
import { SecurityTab } from '@/components/settings/security-tab';
import { TeamTab } from '@/components/settings/team-tab';
import { useAuth } from '@/lib/auth';

type SettingsTabId = 'clinic' | 'schedule' | 'procedures' | 'team' | 'security' | 'audit';

interface TabConfig {
  id: SettingsTabId;
  label: string;
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  visible: boolean;
}

function SettingsContent() {
  const searchParams = useSearchParams();
  const { user, clinic, can, updateClinicState } = useAuth();

  const canManageClinic = can('clinic:manage');
  const canManageProcedures =
    can('procedures:manage') || can('chart:read') || can('treatment_plans:read');
  const canManageUsers = can('users:manage');
  const canReadAudit = can('audit:read');

  const tabs: TabConfig[] = [
    { id: 'clinic', label: 'Clinic Profile', icon: Building2, visible: canManageClinic },
    { id: 'schedule', label: 'Chairs & Hours', icon: Clock, visible: canManageClinic },
    { id: 'procedures', label: 'Procedures', icon: ListChecks, visible: canManageProcedures },
    { id: 'team', label: 'Team & Roles', icon: Users, visible: canManageUsers },
    { id: 'security', label: 'Security & 2FA', icon: Lock, visible: true },
    { id: 'audit', label: 'Audit Log', icon: FileText, visible: canReadAudit },
  ];

  const defaultTab: SettingsTabId = canManageClinic
    ? 'clinic'
    : canReadAudit
      ? 'audit'
      : 'security';

  const requestedTab = searchParams.get('tab') as SettingsTabId | null;
  const [activeTab, setActiveTab] = React.useState<SettingsTabId>(requestedTab ?? defaultTab);

  React.useEffect(() => {
    if (requestedTab) {
      setActiveTab(requestedTab);
    }
  }, [requestedTab]);

  if (!user || !clinic) {
    return null;
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-[var(--color-text-primary)]">
          Settings
        </h1>
        <p className="text-sm md:text-base text-[var(--color-text-secondary)]">
          Manage {clinic.name}, team access, security, and activity logs.
        </p>
      </div>

      {/* Responsive secondary tab bar */}
      <div
        role="tablist"
        aria-label="Settings sections"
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

      {activeTab === 'clinic' ? (
        canManageClinic ? (
          <ClinicProfileTab clinic={clinic} onUpdated={updateClinicState} />
        ) : (
          <NoPermissionState area="clinic settings" />
        )
      ) : null}

      {activeTab === 'schedule' ? (
        canManageClinic ? (
          <ChairsHoursTab clinic={clinic} onUpdated={updateClinicState} />
        ) : (
          <NoPermissionState area="chairs and working hours" />
        )
      ) : null}

      {activeTab === 'procedures' ? (
        canManageProcedures ? (
          <ProceduresTab currency={clinic.currency} canManage={can('procedures:manage')} />
        ) : (
          <NoPermissionState area="procedure catalog" />
        )
      ) : null}

      {activeTab === 'team' ? (
        canManageUsers ? (
          <TeamTab currentUserId={user.id} />
        ) : (
          <NoPermissionState area="team management" />
        )
      ) : null}

      {activeTab === 'security' ? <SecurityTab user={user} /> : null}

      {activeTab === 'audit' ? (
        canReadAudit ? (
          <AuditLogTab />
        ) : (
          <NoPermissionState area="audit logs" />
        )
      ) : null}
    </div>
  );
}

export default function SettingsPage() {
  return (
    <React.Suspense
      fallback={<div className="text-sm text-[var(--color-text-secondary)]">Loading settings…</div>}
    >
      <SettingsContent />
    </React.Suspense>
  );
}
