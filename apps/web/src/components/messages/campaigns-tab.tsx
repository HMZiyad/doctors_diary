'use client';

import * as React from 'react';
import {
  CAMPAIGN_SEGMENTS,
  CAMPAIGN_SEGMENT_LABELS,
  MESSAGE_CHANNELS,
  MESSAGE_CHANNEL_LABELS,
  type CampaignSegment,
  type MessageChannel,
} from '@dental-crm/shared';
import {
  AlertBanner,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  FormField,
  Input,
  useToast,
} from '@dental-crm/ui';
import { BellRing, Send } from 'lucide-react';
import { communicationsApi } from '@/lib/api';

interface CampaignsTabProps {
  canWriteAppts: boolean;
  canWritePatients: boolean;
  onRefreshLogs: () => void;
}

export function CampaignsTab({
  canWriteAppts,
  canWritePatients,
  onRefreshLogs,
}: CampaignsTabProps) {
  const { toast } = useToast();
  const [hoursAhead, setHoursAhead] = React.useState('24');
  const [reminderChannel, setReminderChannel] = React.useState<MessageChannel>('sms');
  const [runningReminders, setRunningReminders] = React.useState(false);
  const [reminderResult, setReminderResult] = React.useState<string | null>(null);

  const [segment, setSegment] = React.useState<CampaignSegment>('overdue_recall');
  const [campaignChannel, setCampaignChannel] = React.useState<MessageChannel>('email');
  const [subject, setSubject] = React.useState('Time for your dental checkup at {{clinicName}}');
  const [body, setBody] = React.useState(
    'Hi {{patientName}}, it has been a while since your last visit to {{clinicName}}. Book your next appointment anytime on our Patient Portal.',
  );
  const [sendingCampaign, setSendingCampaign] = React.useState(false);
  const [campaignSummary, setCampaignSummary] = React.useState<string | null>(null);

  const handleRunReminders = async (e: React.FormEvent) => {
    e.preventDefault();
    setRunningReminders(true);
    try {
      const res = await communicationsApi.runReminders({
        hoursAhead: Number(hoursAhead) || 24,
        channel: reminderChannel,
      });
      setReminderResult(
        `Checked ${res.matchedCount} upcoming booking(s): sent ${res.sentCount} new reminder(s).`,
      );
      toast({
        title: `Sent ${res.sentCount} appointment reminder(s)`,
        tone: 'success',
      });
      onRefreshLogs();
    } catch (err) {
      toast({
        title: 'Reminder batch failed',
        description: err instanceof Error ? err.message : 'Unable to dispatch reminders.',
        tone: 'danger',
      });
    } finally {
      setRunningReminders(false);
    }
  };

  const handleSendCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendingCampaign(true);
    try {
      const res = await communicationsApi.sendCampaign({
        segment,
        channel: campaignChannel,
        subject: campaignChannel === 'email' ? subject : null,
        body,
      });
      setCampaignSummary(
        `Sent ${res.sentCount} message(s), skipped ${res.skippedOptOutCount} opted-out patient(s), ${res.failedCount} undelivered.`,
      );
      toast({
        title: `Campaign sent to ${res.sentCount} patient(s)`,
        tone: 'success',
      });
      onRefreshLogs();
    } catch (err) {
      toast({
        title: 'Campaign dispatch failed',
        description: err instanceof Error ? err.message : 'Unable to send campaign.',
        tone: 'danger',
      });
    } finally {
      setSendingCampaign(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BellRing className="h-5 w-5 text-[var(--color-primary)]" aria-hidden="true" />
            <span>Automated Appointment Reminders</span>
          </CardTitle>
          <CardDescription>
            Send 24h / 48h reminders for booked &amp; confirmed appointments without duplicates.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void handleRunReminders(e)} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <FormField id="rem-hours" label="Look-ahead Window">
                <select
                  value={hoursAhead}
                  onChange={(e) => setHoursAhead(e.target.value)}
                  className="min-h-[44px] w-full rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
                >
                  <option value="24">Next 24 hours</option>
                  <option value="48">Next 48 hours</option>
                  <option value="72">Next 3 days</option>
                </select>
              </FormField>

              <FormField id="rem-channel" label="Channel">
                <select
                  value={reminderChannel}
                  onChange={(e) => setReminderChannel(e.target.value as MessageChannel)}
                  className="min-h-[44px] w-full rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
                >
                  {MESSAGE_CHANNELS.map((ch) => (
                    <option key={ch} value={ch}>
                      {MESSAGE_CHANNEL_LABELS[ch]}
                    </option>
                  ))}
                </select>
              </FormField>
            </div>

            {reminderResult ? <AlertBanner tone="info">{reminderResult}</AlertBanner> : null}

            <Button
              type="submit"
              disabled={!canWriteAppts}
              loading={runningReminders}
              className="w-full"
            >
              <BellRing className="h-4 w-4" aria-hidden="true" />
              <span>Run Appointment Reminders Now</span>
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Send className="h-5 w-5 text-[var(--color-primary)]" aria-hidden="true" />
            <span>Segmented Recall &amp; Reactivation Campaign</span>
          </CardTitle>
          <CardDescription>
            Automatically respects patient opt-in preferences. Supports{' '}
            <code>{'{{patientName}}'}</code> and <code>{'{{clinicName}}'}</code>.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void handleSendCampaign(e)} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FormField id="camp-segment" label="Patient Segment">
                <select
                  value={segment}
                  onChange={(e) => setSegment(e.target.value as CampaignSegment)}
                  className="min-h-[44px] w-full rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
                >
                  {CAMPAIGN_SEGMENTS.map((seg) => (
                    <option key={seg} value={seg}>
                      {CAMPAIGN_SEGMENT_LABELS[seg]}
                    </option>
                  ))}
                </select>
              </FormField>

              <FormField id="camp-channel" label="Channel">
                <select
                  value={campaignChannel}
                  onChange={(e) => setCampaignChannel(e.target.value as MessageChannel)}
                  className="min-h-[44px] w-full rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm"
                >
                  {MESSAGE_CHANNELS.map((ch) => (
                    <option key={ch} value={ch}>
                      {MESSAGE_CHANNEL_LABELS[ch]}
                    </option>
                  ))}
                </select>
              </FormField>
            </div>

            {campaignChannel === 'email' ? (
              <FormField id="camp-subject" label="Email Subject">
                <Input value={subject} onChange={(e) => setSubject(e.target.value)} />
              </FormField>
            ) : null}

            <FormField id="camp-body" label="Message Body" required>
              <textarea
                rows={4}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                className="w-full rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface)] p-3 text-sm text-[var(--color-text-primary)] focus-visible:outline-2 focus-visible:outline-[var(--color-focus-ring)]"
              />
            </FormField>

            {campaignSummary ? <AlertBanner tone="info">{campaignSummary}</AlertBanner> : null}

            <Button
              type="submit"
              disabled={!canWritePatients}
              loading={sendingCampaign}
              className="w-full"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              <span>Send Campaign to Segment</span>
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
