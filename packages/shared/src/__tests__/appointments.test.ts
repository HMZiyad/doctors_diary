import { describe, expect, it } from 'vitest';
import { createAppointmentSchema, createVisitSchema } from '../index';

describe('Phase 4 shared schemas', () => {
  it('requires patientId for patient appointments and title for blocked slots', () => {
    const missingPatient = createAppointmentSchema.safeParse({
      appointmentType: 'regular',
      startsAt: '2026-12-03T10:00:00.000Z',
      durationMin: 30,
    });
    expect(missingPatient.success).toBe(false);

    const validBlocked = createAppointmentSchema.safeParse({
      appointmentType: 'blocked',
      title: 'Lunch break',
      startsAt: '2026-12-03T13:00:00.000Z',
      durationMin: 60,
      chairId: 'chair-1',
    });
    expect(validBlocked.success).toBe(true);
  });

  it('validates visit procedures with integer minor-unit prices', () => {
    const parsed = createVisitSchema.safeParse({
      chiefComplaint: 'Sensitivity on lower molar',
      followUpDate: '2026-12-10',
      procedures: [
        {
          procedureName: 'Composite Filling (2 surfaces)',
          toothCode: '36',
          surface: 'O',
          qty: 1,
          unitPrice: 12000,
          discount: 1000,
        },
      ],
    });
    expect(parsed.success).toBe(true);
  });
});
