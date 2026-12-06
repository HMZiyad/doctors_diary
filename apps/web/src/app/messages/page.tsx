'use client';

import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FileText, Inbox, Megaphone, RefreshCw } from 'lucide-react';
import { NoPermissionState, SkeletonCard, cn } from '@dental-crm/ui';
import { CampaignsTab } from '@/components/messages/campaigns-tab';
import { InboxTemplatesTab } from '@/components/messages/inbox-templates-tab';
import { RecallsTab } from '@/components/messages/recalls-tab';
import { communicationsApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';

type MessagesTabId = 'recalls' | 'campaigns' | 'inbox' | 'templates';

export default function MessagesPage() {
  const queryClient = useQueryClient();
  const { can } = useAuth();
  const canReadPatients = can('patients:read');
  const canWritePatients = can('patients:write');
  const canWriteAppts = can('appointments:write');
  const canManageClinic = can('clinic:manage');

  const [activeTab, setActiveTab] = React.useState<MessagesTabId>('recalls');

  const recallsQuery = useQuery({
    queryKey: ['comms-recalls'],
    queryFn: () => communicationsApi.listRecalls(),
    enabled: canReadPatients,
  });

  const logsQuery = useQuery({
    queryKey: ['comms-logs'],
    queryFn: () => communicationsApi.listLogs({ limit: 50 }),
    enabled: canReadPatients,
  });

  const templatesQuery = useQuery({
    queryKey: ['comms-templates'],
    queryFn: () => communicationsApi.listTemplates(),
    enabled: canReadPatients,
  });

  if (!canReadPatients && !can('appointments:read')) {
    return <NoPermissionState area="patient communications & recall" />;
  }

  const refreshAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['comms-recalls'] });
    void queryClient.invalidateQueries({ queryKey: ['comms-logs'] });
    void queryClient.invalidateQueries({ queryKey: ['comms-templates'] });
  };

  const tabs: Array<{
    id: MessagesTabId;
    label: string;
    icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  }> = [
    { id: 'recalls', label: 'Recall Queue', icon: RefreshCw },
    { id: 'campaigns', label: 'Reminders & Campaigns', icon: Megaphone },
    { id: 'inbox', label: 'Two-Way Inbox', icon: Inbox },
    { id: 'templates', label: 'Templates', icon: FileText },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl md:text-3xl font-semibold text-[var(--color-text-primary)]">
          Reminders, Recall &amp; Inbox
        </h1>
        <p className="text-sm text-[var(--color-text-secondary)]">
          Automate appointment reminders, follow up overdue hygiene recalls, run campaigns, and
          reply to Patient Portal messages.
        </p>
      </div>

      <div
        role="tablist"
        aria-label="Communications sections"
        className="flex items-center gap-2 overflow-x-auto pb-1 border-b border-[var(--color-border)]"
      >
        {tabs.map((tab) => {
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

      {activeTab === 'recalls' ? (
        recallsQuery.isPending ? (
          <SkeletonCard />
        ) : (
          <RecallsTab
            recalls={recallsQuery.data ?? []}
            canWritePatients={canWritePatients}
            onRefresh={refreshAll}
          />
        )
      ) : null}

      {activeTab === 'campaigns' ? (
        <CampaignsTab
          canWriteAppts={canWriteAppts}
          canWritePatients={canWritePatients}
          onRefreshLogs={refreshAll}
        />
      ) : null}

      {activeTab === 'inbox' ? (
        logsQuery.isPending ? (
          <SkeletonCard />
        ) : (
          <InboxTemplatesTab
            mode="inbox"
            logs={logsQuery.data ?? []}
            templates={templatesQuery.data ?? []}
            canWritePatients={canWritePatients}
            canManageClinic={canManageClinic}
            onRefresh={refreshAll}
          />
        )
      ) : null}

      {activeTab === 'templates' ? (
        templatesQuery.isPending ? (
          <SkeletonCard />
        ) : (
          <InboxTemplatesTab
            mode="templates"
            logs={logsQuery.data ?? []}
            templates={templatesQuery.data ?? []}
            canWritePatients={canWritePatients}
            canManageClinic={canManageClinic}
            onRefresh={refreshAll}
          />
        )
      ) : null}
    </div>
  );
}
