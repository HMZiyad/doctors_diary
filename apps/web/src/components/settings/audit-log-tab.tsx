'use client';

import * as React from 'react';
import { AUDIT_ACTIONS, type AuditAction, type AuditLogEntry } from '@dental-crm/shared';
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
  ResponsiveSheet,
  ResponsiveTable,
  SkeletonCard,
} from '@dental-crm/ui';
import { RefreshCw } from 'lucide-react';
import { auditApi } from '@/lib/api';

function actionBadgeTone(
  action: AuditAction,
): 'neutral' | 'success' | 'warning' | 'danger' | 'info' {
  switch (action) {
    case 'create':
    case 'login':
      return 'success';
    case 'update':
      return 'info';
    case 'delete':
      return 'danger';
    case 'read_sensitive':
    case 'export':
      return 'warning';
    case 'logout':
    default:
      return 'neutral';
  }
}

export function AuditLogTab() {
  const [items, setItems] = React.useState<AuditLogEntry[]>([]);
  const [total, setTotal] = React.useState(0);
  const [loading, setLoading] = React.useState(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [actionFilter, setActionFilter] = React.useState<string>('');
  const [entityFilter, setEntityFilter] = React.useState<string>('');
  const [selectedEntry, setSelectedEntry] = React.useState<AuditLogEntry | null>(null);

  const loadLogs = React.useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await auditApi.listAuditLogs({
        ...(actionFilter ? { action: actionFilter as AuditAction } : {}),
        ...(entityFilter ? { entity: entityFilter } : {}),
        limit: 50,
      });
      setItems(res.items);
      setTotal(res.total);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load audit log.');
    } finally {
      setLoading(false);
    }
  }, [actionFilter, entityFilter]);

  React.useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-4">
          <div>
            <CardTitle>Audit Log</CardTitle>
            <CardDescription>
              Immutable record of sign-ins, settings changes, and staff actions ({total} total).
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by entity"
              value={entityFilter}
              onChange={(e) => setEntityFilter(e.target.value)}
              className="min-h-[44px] px-3 py-2 text-sm rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text-primary)] border border-[var(--color-border)]"
            >
              <option value="">All entities</option>
              <option value="clinic">Clinic</option>
              <option value="user">User</option>
              <option value="user_session">Session</option>
              <option value="password_reset">Password reset</option>
            </select>

            <select
              aria-label="Filter by action"
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              className="min-h-[44px] px-3 py-2 text-sm rounded-[var(--radius-control)] bg-[var(--color-surface)] text-[var(--color-text-primary)] border border-[var(--color-border)]"
            >
              <option value="">All actions</option>
              {AUDIT_ACTIONS.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>

            <Button variant="secondary" size="sm" onClick={() => void loadLogs()}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Refresh
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <SkeletonCard />
          ) : errorMsg ? (
            <AlertBanner tone="danger">{errorMsg}</AlertBanner>
          ) : items.length === 0 ? (
            <EmptyState
              title="No matching audit entries"
              description="Try clearing the filters or check back after clinic activity."
            />
          ) : (
            <ResponsiveTable
              data={items}
              getRowKey={(entry) => entry.id}
              caption="Audit trail"
              onRowClick={(entry) => setSelectedEntry(entry)}
              columns={[
                {
                  key: 'time',
                  header: 'When',
                  render: (entry) => (
                    <span className="tabular-nums text-xs text-[var(--color-text-secondary)]">
                      {new Date(entry.createdAt).toLocaleString()}
                    </span>
                  ),
                },
                {
                  key: 'actor',
                  header: 'User',
                  render: (entry) => entry.userName ?? entry.userEmail ?? 'System',
                },
                {
                  key: 'action',
                  header: 'Action',
                  render: (entry) => (
                    <Badge tone={actionBadgeTone(entry.action)}>{entry.action}</Badge>
                  ),
                },
                {
                  key: 'entity',
                  header: 'Entity',
                  render: (entry) => `${entry.entity} (${entry.entityId.slice(0, 8)}…)`,
                },
                {
                  key: 'ip',
                  header: 'IP',
                  desktopOnly: true,
                  render: (entry) => entry.ip ?? '—',
                },
              ]}
              renderMobileCard={(entry) => (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-sm">
                      {entry.userName ?? entry.userEmail ?? 'System'}
                    </span>
                    <Badge tone={actionBadgeTone(entry.action)}>{entry.action}</Badge>
                  </div>
                  <div className="text-xs text-[var(--color-text-secondary)]">
                    {entry.entity} · {new Date(entry.createdAt).toLocaleString()}
                  </div>
                </div>
              )}
            />
          )}
        </CardContent>
      </Card>

      <ResponsiveSheet
        open={Boolean(selectedEntry)}
        onOpenChange={(open) => {
          if (!open) setSelectedEntry(null);
        }}
        title="Audit event details"
        description={
          selectedEntry
            ? `${selectedEntry.action} on ${selectedEntry.entity} · ${new Date(selectedEntry.createdAt).toLocaleString()}`
            : undefined
        }
      >
        {selectedEntry ? (
          <div className="space-y-4 text-sm">
            <div>
              <p className="font-medium">Actor</p>
              <p className="text-[var(--color-text-secondary)]">
                {selectedEntry.userName ?? 'System'}{' '}
                {selectedEntry.userEmail ? `(${selectedEntry.userEmail})` : ''}
              </p>
            </div>
            <div>
              <p className="font-medium">Metadata</p>
              <p className="text-[var(--color-text-secondary)]">
                IP: {selectedEntry.ip ?? '—'} · Request ID: {selectedEntry.requestId ?? '—'}
              </p>
            </div>
            {selectedEntry.before ? (
              <div>
                <p className="font-medium mb-1">Before</p>
                <pre className="rounded-[var(--radius-control)] bg-[var(--color-surface-subtle)] p-3 text-xs overflow-x-auto">
                  {JSON.stringify(selectedEntry.before, null, 2)}
                </pre>
              </div>
            ) : null}
            {selectedEntry.after ? (
              <div>
                <p className="font-medium mb-1">After</p>
                <pre className="rounded-[var(--radius-control)] bg-[var(--color-surface-subtle)] p-3 text-xs overflow-x-auto">
                  {JSON.stringify(selectedEntry.after, null, 2)}
                </pre>
              </div>
            ) : null}
          </div>
        ) : null}
      </ResponsiveSheet>
    </div>
  );
}
