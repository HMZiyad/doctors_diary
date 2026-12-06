import { describe, expect, it } from 'vitest';
import {
  createRecallRuleSchema,
  portalRequestOtpSchema,
  portalVerifyOtpSchema,
  runAppointmentRemindersSchema,
  sendCampaignSchema,
} from '../communications';

describe('communications and portal shared schemas', () => {
  it('validates recall rules, reminders, and segmented campaigns', () => {
    const recall = createRecallRuleSchema.parse({
      patientId: '00000000-0000-4000-8000-000000000001',
      title: '6-Month Cleaning',
      dueDate: '2026-12-20',
    });
    expect(recall.intervalMonths).toBe(6);

    const run = runAppointmentRemindersSchema.parse({});
    expect(run.hoursAhead).toBe(24);
    expect(run.channel).toBe('sms');

    const campaign = sendCampaignSchema.parse({
      segment: 'overdue_recall',
      channel: 'email',
      subject: 'Time for your dental checkup',
      body: 'Hi {{patientName}}, please schedule your hygiene visit.',
    });
    expect(campaign.segment).toBe('overdue_recall');
  });

  it('validates 6-digit portal OTP verification', () => {
    const req = portalRequestOtpSchema.parse({
      clinicSlug: 'smilecare',
      identifier: '+8801711000001',
    });
    expect(req.clinicSlug).toBe('smilecare');

    const verify = portalVerifyOtpSchema.parse({
      clinicSlug: 'smilecare',
      identifier: '+8801711000001',
      code: '123456',
    });
    expect(verify.code).toBe('123456');

    expect(() =>
      portalVerifyOtpSchema.parse({
        clinicSlug: 'smilecare',
        identifier: '+8801711000001',
        code: '12ab56',
      }),
    ).toThrow(/6-digit/i);
  });
});
