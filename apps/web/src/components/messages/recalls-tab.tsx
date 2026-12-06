'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  RECALL_STATUS_LABELS,
  type PatientSummary,
  type RecallRuleRecord,
  type RecallStatus,
} from '@dental-crm/shared';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  FormField,
  Input,
  ResponsiveSheet,
  useToast,
} from '@dental-crm/ui';
import { CalendarPlus, Check, Mail, Plus, RefreshCw } from 'lucide-react';
import { communicationsApi, patientsApi } from '@/lib/api';

interface RecallsTabProps {
  recalls: RecallRuleRecord[];
  canWritePatients: boolean;
  onRefresh: () => void;
}

const RECALL_BADGE_TONE: Record<RecallStatus, 'warning' | 'info' | 'success' | 'neutral'> = {
  pending: 'warning',
  reminded: 'info',
  scheduled: 'info',
  completed: 'success',
  dismissed: 'neutral',
};

export function RecallsTab({ recalls, canWritePatients, onRefresh }: RecallsTabProps) {
  const { toast } = useToast();
  const [statusFilter, setStatusFilter] = React.useState<'all' | 'overdue' | RecallStatus>('all');
  const [addOpen, setAddOpen] = React.useState(false);
  const [patients, setPatients] = React.useState<PatientSummary[]>([]);
  const [patientId, setPatientId] = React.useState('');
  const [title, setTitle] = React.useState('6-Month Hygiene & Cleaning');
  const [intervalMonths, setIntervalMonths] = React.useState('6');
  const [dueDate, setDueDate] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!addOpen || patients.length > 0) return;
    patientsApi
      .list({ limit: 50 })
      .then((res) => {
        setPatients(res.items);
        if (res.items[0] && !patientId) setPatientId(res.items[0].id);
      })
      .catch(() => undefined);
  }, [addOpen, patients.length, patientId]);

  const filtered = recalls.filter((r) => {
    if (statusFilter === 'overdue') return r.overdue;
    if (statusFilter === 'all') return true;
    return r.status === statusFilter;
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patientId) return;
    setSaving(true);
    try {
      await communicationsApi.createRecall({
        patientId,
        title: title.trim(),
        intervalMonths: Math.max(1, Number(intervalMonths) || 6),
        dueDate,
        notes: notes.trim() || null,
      });
      setAddOpen(false);
      setNotes('');
      toast({ title: 'Recall rule added', tone: 'success' });
      onRefresh();
    } catch (err) {
      toast({
        title: 'Failed to add recall',
        description: err instanceof Error ? err.message : 'Unable to save recall rule.',
        tone: 'danger',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleStatusUpdate = async (recall: RecallRuleRecord, nextStatus: RecallStatus) => {
    try {
      if (nextStatus === 'reminded') {
        await communicationsApi.sendMessage({
          patientId: recall.patientId,
          channel: 'sms',
          category: 'recall',
          body: `Hi {{patientName}}, it is time for your ${recall.title} at {{clinicName}}. Book your visit easily on the Patient Portal.`,
        });
      }
      await communicationsApi.updateRecall(recall.id, { status: nextStatus });
      toast({
        title: nextStatus === 'reminded' ? 'Recall reminder sent' : 'Recall updated',
        tone: 'success',
      });
      onRefresh();
    } catch (err) {
      toast({
        title: 'Action failed',
        description: err instanceof Error ? err.message : 'Unable to update recall.',
        tone: 'danger',
      });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['all', 'All'],
              ['overdue', 'Overdue'],
              ['pending', 'Pending'],
              ['reminded', 'Reminded'],
              ['completed', 'Completed'],
            ] as const
          ).map(([key, label]) => (
            <Button
              key={key}
              type="button"
              size="sm"
              variant={statusFilter === key ? 'primary' : 'secondary'}
              onClick={() => setStatusFilter(key)}
            >
              {label}
            </Button>
          ))}
        </div>

        {canWritePatients ? (
          <Button type="button" onClick={() => setAddOpen(true)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add Recall</span>
          </Button>
        ) : null}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<RefreshCw className="h-6 w-6" aria-hidden="true" />}
          title="No recall items match this filter"
          description="Schedule 3-month, 6-month, or annual hygiene and checkup recalls to retain patients."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((recall) => (
            <Card key={recall.id}>
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <CardTitle className="text-base">{recall.title}</CardTitle>
                    <p className="text-sm text-[var(--color-text-secondary)] mt-0.5">
                      <Link
                        href={`/patients/${recall.patientId}`}
                        className="font-medium text-[var(--color-primary-dark)] dark:text-[var(--color-primary)] hover:underline"
                      >
                        {recall.patientName}
                      </Link>{' '}
                      · {recall.patientChartNumber} · {recall.patientPhone}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    {recall.overdue ? (
                      <Badge tone="danger">Overdue</Badge>
                    ) : (
                      <Badge tone={RECALL_BADGE_TONE[recall.status]}>
                        {RECALL_STATUS_LABELS[recall.status]}
                      </Badge>
                    )}
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="text-xs text-[var(--color-text-secondary)] flex flex-wrap gap-3">
                  <span>Due: {recall.dueDate}</span>
                  <span>Every {recall.intervalMonths} mo</span>
                  {recall.lastRemindedAt ? (
                    <span>Last reminded: {recall.lastRemindedAt.slice(0, 10)}</span>
                  ) : null}
                </div>
                {recall.notes ? (
                  <p className="text-xs text-[var(--color-text-secondary)]">{recall.notes}</p>
                ) : null}
                {canWritePatients &&
                recall.status !== 'completed' &&
                recall.status !== 'dismissed' ? (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => void handleStatusUpdate(recall, 'reminded')}
                    >
                      <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Send Reminder</span>
                    </Button>
                    <Button type="button" size="sm" variant="secondary" asChild>
                      <Link href="/calendar">
                        <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Book Visit</span>
                      </Link>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => void handleStatusUpdate(recall, 'completed')}
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Mark Complete</span>
                    </Button>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <ResponsiveSheet
        open={addOpen}
        onOpenChange={setAddOpen}
        title="Schedule Patient Recall"
        description="Front desk staff use overdue recalls for daily follow-ups."
      >
        <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
          <FormField id="recall-patient" label="Patient" required>
            <select
              value={patientId}
              onChange={(e) => setPatientId(e.target.value)}
              className="min-h-[44px] w-full rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
            >
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.chartNumber})
                </option>
              ))}
            </select>
          </FormField>

          <FormField id="recall-title" label="Recall Reason" required>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. 6-Month Hygiene & Scaling"
            />
          </FormField>

          <div className="grid grid-cols-2 gap-3">
            <FormField id="recall-due" label="Due Date" required>
              <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </FormField>
            <FormField id="recall-interval" label="Repeat (Months)" required>
              <Input
                type="number"
                min={1}
                max={60}
                value={intervalMonths}
                onChange={(e) => setIntervalMonths(e.target.value)}
              />
            </FormField>
          </div>

          <FormField id="recall-notes" label="Notes">
            <Input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional instructions for front desk…"
            />
          </FormField>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Save Recall
            </Button>
          </div>
        </form>
      </ResponsiveSheet>
    </div>
  );
}
