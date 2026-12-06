'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  MESSAGE_CATEGORIES,
  MESSAGE_CATEGORY_LABELS,
  MESSAGE_CHANNELS,
  MESSAGE_CHANNEL_LABELS,
  type CommunicationLogRecord,
  type MessageCategory,
  type MessageChannel,
  type MessageTemplateRecord,
  type PatientSummary,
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
import { MessageSquare, Plus, Send, Trash2 } from 'lucide-react';
import { communicationsApi, patientsApi } from '@/lib/api';

interface InboxTemplatesTabProps {
  mode: 'inbox' | 'templates';
  logs: CommunicationLogRecord[];
  templates: MessageTemplateRecord[];
  canWritePatients: boolean;
  canManageClinic: boolean;
  onRefresh: () => void;
}

export function InboxTemplatesTab({
  mode,
  logs,
  templates,
  canWritePatients,
  canManageClinic,
  onRefresh,
}: InboxTemplatesTabProps) {
  const { toast } = useToast();
  const [composeOpen, setComposeOpen] = React.useState(false);
  const [patients, setPatients] = React.useState<PatientSummary[]>([]);
  const [patientId, setPatientId] = React.useState('');
  const [channel, setChannel] = React.useState<MessageChannel>('sms');
  const [category, setCategory] = React.useState<MessageCategory>('general');
  const [subject, setSubject] = React.useState('');
  const [body, setBody] = React.useState('');
  const [sending, setSending] = React.useState(false);

  const [tmplOpen, setTmplOpen] = React.useState(false);
  const [tmplName, setTmplName] = React.useState('');
  const [tmplChannel, setTmplChannel] = React.useState<MessageChannel>('sms');
  const [tmplCategory, setTmplCategory] = React.useState<MessageCategory>('appointment_reminder');
  const [tmplSubject, setTmplSubject] = React.useState('');
  const [tmplBody, setTmplBody] = React.useState('');

  React.useEffect(() => {
    if (!composeOpen || patients.length > 0) return;
    patientsApi
      .list({ limit: 50 })
      .then((res) => {
        setPatients(res.items);
        if (res.items[0] && !patientId) setPatientId(res.items[0].id);
      })
      .catch(() => undefined);
  }, [composeOpen, patients.length, patientId]);

  const handleReplyClick = (log: CommunicationLogRecord) => {
    setPatientId(log.patientId);
    setChannel(log.channel);
    setCategory('general');
    setSubject(log.subject ? `Re: ${log.subject}` : '');
    setBody('');
    setComposeOpen(true);
  };

  const handleApplyTemplate = (tmplId: string) => {
    const t = templates.find((item) => item.id === tmplId);
    if (!t) return;
    setChannel(t.channel);
    setCategory(t.category);
    if (t.subject) setSubject(t.subject);
    setBody(t.body);
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patientId || !body.trim()) return;
    setSending(true);
    try {
      await communicationsApi.sendMessage({
        patientId,
        channel,
        category,
        subject: channel === 'email' ? subject.trim() || null : null,
        body: body.trim(),
      });
      setComposeOpen(false);
      setBody('');
      toast({ title: 'Message sent & logged', tone: 'success' });
      onRefresh();
    } catch (err) {
      toast({
        title: 'Send failed',
        description: err instanceof Error ? err.message : 'Unable to send message.',
        tone: 'danger',
      });
    } finally {
      setSending(false);
    }
  };

  const handleCreateTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await communicationsApi.createTemplate({
        name: tmplName.trim(),
        channel: tmplChannel,
        category: tmplCategory,
        subject: tmplChannel === 'email' ? tmplSubject.trim() || null : null,
        body: tmplBody.trim(),
      });
      setTmplOpen(false);
      setTmplName('');
      setTmplBody('');
      toast({ title: 'Template saved', tone: 'success' });
      onRefresh();
    } catch (err) {
      toast({
        title: 'Unable to save template',
        description: err instanceof Error ? err.message : 'Check fields and try again.',
        tone: 'danger',
      });
    }
  };

  const handleDeleteTemplate = async (id: string) => {
    try {
      await communicationsApi.deleteTemplate(id);
      toast({ title: 'Template deleted', tone: 'success' });
      onRefresh();
    } catch (err) {
      toast({
        title: 'Delete failed',
        description: err instanceof Error ? err.message : 'Unable to delete template.',
        tone: 'danger',
      });
    }
  };

  if (mode === 'templates') {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm text-[var(--color-text-secondary)]">
            Reusable templates with <code>{'{{patientName}}'}</code> and{' '}
            <code>{'{{clinicName}}'}</code> variables.
          </p>
          {canManageClinic ? (
            <Button type="button" onClick={() => setTmplOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>New Template</span>
            </Button>
          ) : null}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {templates.map((t) => (
            <Card key={t.id}>
              <CardHeader className="pb-2 flex flex-row items-start justify-between gap-2">
                <div>
                  <CardTitle className="text-base">{t.name}</CardTitle>
                  <div className="flex gap-1.5 mt-1">
                    <Badge tone="info">{MESSAGE_CHANNEL_LABELS[t.channel]}</Badge>
                    <Badge tone="neutral">{MESSAGE_CATEGORY_LABELS[t.category]}</Badge>
                  </div>
                </div>
                {canManageClinic ? (
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={`Delete ${t.name}`}
                    onClick={() => void handleDeleteTemplate(t.id)}
                  >
                    <Trash2 className="h-4 w-4 text-[var(--color-danger)]" aria-hidden="true" />
                  </Button>
                ) : null}
              </CardHeader>
              <CardContent className="text-sm text-[var(--color-text-secondary)] space-y-1">
                {t.subject ? (
                  <p className="font-medium text-[var(--color-text-primary)]">
                    Subject: {t.subject}
                  </p>
                ) : null}
                <p>{t.body}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        <ResponsiveSheet
          open={tmplOpen}
          onOpenChange={setTmplOpen}
          title="New Message Template"
          description="Use {{patientName}}, {{clinicName}}, or {{appointmentTime}} placeholders."
        >
          <form onSubmit={(e) => void handleCreateTemplate(e)} className="space-y-4">
            <FormField id="tmpl-name" label="Template Name" required>
              <Input
                value={tmplName}
                onChange={(e) => setTmplName(e.target.value)}
                placeholder="e.g. Post-Extraction Care"
              />
            </FormField>

            <div className="grid grid-cols-2 gap-3">
              <FormField id="tmpl-channel" label="Channel">
                <select
                  value={tmplChannel}
                  onChange={(e) => setTmplChannel(e.target.value as MessageChannel)}
                  className="min-h-[44px] w-full rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
                >
                  {MESSAGE_CHANNELS.map((ch) => (
                    <option key={ch} value={ch}>
                      {MESSAGE_CHANNEL_LABELS[ch]}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField id="tmpl-category" label="Category">
                <select
                  value={tmplCategory}
                  onChange={(e) => setTmplCategory(e.target.value as MessageCategory)}
                  className="min-h-[44px] w-full rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
                >
                  {MESSAGE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {MESSAGE_CATEGORY_LABELS[c]}
                    </option>
                  ))}
                </select>
              </FormField>
            </div>

            {tmplChannel === 'email' ? (
              <FormField id="tmpl-subject" label="Email Subject">
                <Input value={tmplSubject} onChange={(e) => setTmplSubject(e.target.value)} />
              </FormField>
            ) : null}

            <FormField id="tmpl-body" label="Body" required>
              <textarea
                rows={4}
                value={tmplBody}
                onChange={(e) => setTmplBody(e.target.value)}
                className="w-full rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] p-3 text-sm"
              />
            </FormField>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setTmplOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Save Template</Button>
            </div>
          </form>
        </ResponsiveSheet>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-[var(--color-text-secondary)]">
          Unified outbound reminders &amp; inbound Patient Portal messages.
        </p>
        {canWritePatients ? (
          <Button type="button" onClick={() => setComposeOpen(true)}>
            <Send className="h-4 w-4" aria-hidden="true" />
            <span>Message Patient</span>
          </Button>
        ) : null}
      </div>

      {logs.length === 0 ? (
        <EmptyState
          icon={<MessageSquare className="h-6 w-6" aria-hidden="true" />}
          title="No messages logged yet"
          description="Send a message or run appointment reminders to populate your inbox."
        />
      ) : (
        <div className="space-y-2.5">
          {logs.map((log) => (
            <Card key={log.id}>
              <CardContent className="p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/patients/${log.patientId}`}
                      className="font-semibold text-sm text-[var(--color-primary-dark)] dark:text-[var(--color-primary)] hover:underline"
                    >
                      {log.patientName}
                    </Link>
                    <Badge tone={log.direction === 'inbound' ? 'success' : 'neutral'}>
                      {log.direction === 'inbound' ? 'Inbound Reply' : 'Outbound'}
                    </Badge>
                    <Badge tone="info">{MESSAGE_CHANNEL_LABELS[log.channel]}</Badge>
                    <Badge tone="neutral">{MESSAGE_CATEGORY_LABELS[log.category]}</Badge>
                  </div>
                  {log.subject ? (
                    <p className="text-xs font-medium text-[var(--color-text-primary)]">
                      {log.subject}
                    </p>
                  ) : null}
                  <p className="text-sm text-[var(--color-text-primary)]">{log.body}</p>
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    To/From: {log.recipient} · {new Date(log.sentAt).toLocaleString()}
                    {log.sentByName ? ` · By ${log.sentByName}` : ''}
                  </p>
                </div>

                {canWritePatients ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="shrink-0"
                    onClick={() => handleReplyClick(log)}
                  >
                    Reply
                  </Button>
                ) : null}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <ResponsiveSheet
        open={composeOpen}
        onOpenChange={setComposeOpen}
        title="Send Patient Message"
        description="Emails deliver immediately via clinic SMTP; SMS & WhatsApp log to the inbox."
      >
        <form onSubmit={(e) => void handleSendMessage(e)} className="space-y-4">
          <FormField id="msg-patient" label="Patient" required>
            <select
              value={patientId}
              onChange={(e) => setPatientId(e.target.value)}
              className="min-h-[44px] w-full rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
            >
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.phone})
                </option>
              ))}
            </select>
          </FormField>

          {templates.length > 0 ? (
            <FormField id="msg-template" label="Quick Template (Optional)">
              <select
                defaultValue=""
                onChange={(e) => {
                  if (e.target.value) handleApplyTemplate(e.target.value);
                }}
                className="min-h-[44px] w-full rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
              >
                <option value="">Choose a template…</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({MESSAGE_CHANNEL_LABELS[t.channel]})
                  </option>
                ))}
              </select>
            </FormField>
          ) : null}

          <div className="grid grid-cols-2 gap-3">
            <FormField id="msg-channel" label="Channel">
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value as MessageChannel)}
                className="min-h-[44px] w-full rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
              >
                {MESSAGE_CHANNELS.map((ch) => (
                  <option key={ch} value={ch}>
                    {MESSAGE_CHANNEL_LABELS[ch]}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField id="msg-category" label="Category">
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as MessageCategory)}
                className="min-h-[44px] w-full rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
              >
                {MESSAGE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {MESSAGE_CATEGORY_LABELS[c]}
                  </option>
                ))}
              </select>
            </FormField>
          </div>

          {channel === 'email' ? (
            <FormField id="msg-subject" label="Email Subject">
              <Input value={subject} onChange={(e) => setSubject(e.target.value)} />
            </FormField>
          ) : null}

          <FormField id="msg-body" label="Message" required>
            <textarea
              rows={4}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write your reply or reminder…"
              className="w-full rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] p-3 text-sm"
            />
          </FormField>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setComposeOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={sending}>
              Send Message
            </Button>
          </div>
        </form>
      </ResponsiveSheet>
    </div>
  );
}
