import 'reflect-metadata';
import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../app.module';
import { HttpExceptionFilter } from '../common/filters/http-exception.filter';

const hasDatabase = Boolean(process.env['DATABASE_URL']);

describe.skipIf(!hasDatabase)('Phase 4 Integration: Appointments & Clinical Visits', () => {
  let app: INestApplication;
  const createdClinicIds: string[] = [];

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
  });

  afterAll(async () => {
    if (createdClinicIds.length > 0 && process.env['DATABASE_URL']) {
      const pool = new Pool({ connectionString: process.env['DATABASE_URL'] });
      try {
        for (const id of createdClinicIds) {
          await pool.query('DELETE FROM visit_addendums WHERE clinic_id = $1', [id]);
          await pool.query('DELETE FROM visit_procedures WHERE clinic_id = $1', [id]);
          await pool.query('DELETE FROM visits WHERE clinic_id = $1', [id]);
          await pool.query('DELETE FROM appointments WHERE clinic_id = $1', [id]);
          await pool.query('DELETE FROM treatment_plan_items WHERE clinic_id = $1', [id]);
          await pool.query('DELETE FROM treatment_plans WHERE clinic_id = $1', [id]);
          await pool.query('DELETE FROM chart_entries WHERE clinic_id = $1', [id]);
          await pool.query('DELETE FROM procedures_catalog WHERE clinic_id = $1', [id]);
          await pool.query('DELETE FROM files WHERE clinic_id = $1', [id]);
          await pool.query('DELETE FROM patients WHERE clinic_id = $1', [id]);
          await pool.query('DELETE FROM audit_log WHERE clinic_id = $1', [id]);
          await pool.query('DELETE FROM user_sessions WHERE clinic_id = $1', [id]);
          await pool.query('DELETE FROM users WHERE clinic_id = $1', [id]);
          await pool.query('DELETE FROM clinics WHERE id = $1', [id]);
        }
      } finally {
        await pool.end();
      }
    }
    await app.close();
  });

  it('supports scheduling, conflict detection + override, recurring bookings, day queue, visits synced to chart/plans, medico-legal locking, addendums, RBAC, and RLS', async () => {
    const suffix = Date.now();

    const regA = await request(app.getHttpServer())
      .post('/v1/auth/register')
      .send({
        ownerName: 'Owner P4 A',
        email: `p4-owner-a-${suffix}@test.local`,
        password: 'Password123!',
        clinicName: 'Phase4 Clinic A',
        clinicSlug: `p4-clinic-a-${suffix}`,
      })
      .expect(201);
    createdClinicIds.push(regA.body.clinic.id as string);
    const ownerAToken = regA.body.accessToken as string;

    const regB = await request(app.getHttpServer())
      .post('/v1/auth/register')
      .send({
        ownerName: 'Owner P4 B',
        email: `p4-owner-b-${suffix}@test.local`,
        password: 'Password123!',
        clinicName: 'Phase4 Clinic B',
        clinicSlug: `p4-clinic-b-${suffix}`,
      })
      .expect(201);
    createdClinicIds.push(regB.body.clinic.id as string);
    const ownerBToken = regB.body.accessToken as string;

    // Create Dentist, Assistant, and Receptionist in Clinic A
    const dentistRes = await request(app.getHttpServer())
      .post('/v1/users')
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({
        name: 'Dentist P4',
        email: `p4-dentist-${suffix}@test.local`,
        password: 'Password123!',
        role: 'dentist',
      })
      .expect(201);
    const dentistId = dentistRes.body.id as string;

    await request(app.getHttpServer())
      .post('/v1/users')
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({
        name: 'Assistant P4',
        email: `p4-assistant-${suffix}@test.local`,
        password: 'Password123!',
        role: 'assistant',
      })
      .expect(201);

    await request(app.getHttpServer())
      .post('/v1/users')
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({
        name: 'Receptionist P4',
        email: `p4-reception-${suffix}@test.local`,
        password: 'Password123!',
        role: 'receptionist',
      })
      .expect(201);

    const dentistLogin = await request(app.getHttpServer())
      .post('/v1/auth/login')
      .send({
        email: `p4-dentist-${suffix}@test.local`,
        password: 'Password123!',
        clinicSlug: `p4-clinic-a-${suffix}`,
      })
      .expect(200);
    const dentistToken = dentistLogin.body.accessToken as string;

    const assistantLogin = await request(app.getHttpServer())
      .post('/v1/auth/login')
      .send({
        email: `p4-assistant-${suffix}@test.local`,
        password: 'Password123!',
        clinicSlug: `p4-clinic-a-${suffix}`,
      })
      .expect(200);
    const assistantToken = assistantLogin.body.accessToken as string;

    const receptionLogin = await request(app.getHttpServer())
      .post('/v1/auth/login')
      .send({
        email: `p4-reception-${suffix}@test.local`,
        password: 'Password123!',
        clinicSlug: `p4-clinic-a-${suffix}`,
      })
      .expect(200);
    const receptionToken = receptionLogin.body.accessToken as string;

    // Create Patient & Treatment Plan item in Clinic A
    const patientRes = await request(app.getHttpServer())
      .post('/v1/patients')
      .set('Authorization', `Bearer ${receptionToken}`)
      .send({ name: 'Patient Four', phone: '+8801744444444' })
      .expect(201);
    const patientId = patientRes.body.id as string;

    const procsRes = await request(app.getHttpServer())
      .get('/v1/procedures')
      .set('Authorization', `Bearer ${dentistToken}`)
      .expect(200);
    const fillingProc = procsRes.body.find((p: { code: string }) => p.code === 'D2392');

    const planRes = await request(app.getHttpServer())
      .post(`/v1/patients/${patientId}/treatment-plans`)
      .set('Authorization', `Bearer ${dentistToken}`)
      .send({
        title: 'Phase 4 Restorative Plan',
        items: [
          {
            procedureId: fillingProc.id,
            procedureCode: fillingProc.code,
            procedureName: fillingProc.name,
            toothCode: '36',
            surface: 'O',
            qty: 1,
            unitPrice: 12000,
          },
        ],
      })
      .expect(201);
    const planId = planRes.body.id as string;
    const planItemId = planRes.body.items[0].id as string;

    // 1. Receptionist schedules appointment linked to treatment plan item
    const baseDate = new Date();
    baseDate.setUTCHours(10, 0, 0, 0);
    const slot1Iso = baseDate.toISOString();

    const apptRes = await request(app.getHttpServer())
      .post('/v1/appointments')
      .set('Authorization', `Bearer ${receptionToken}`)
      .send({
        patientId,
        dentistId,
        chairId: 'chair-1',
        appointmentType: 'regular',
        procedureId: fillingProc.id,
        treatmentPlanItemId: planItemId,
        startsAt: slot1Iso,
        durationMin: 45,
        bufferAfterMin: 15,
      })
      .expect(201);

    const apptId = apptRes.body.appointment.id as string;
    expect(apptRes.body.appointment.status).toBe('booked');
    expect(apptRes.body.appointment.treatmentPlanItemId).toBe(planItemId);

    // 2. Conflict detection: overlapping booking inside buffer (10:50 overlaps 10:00..11:00 effective) returns 409
    const overlapIso = new Date(baseDate.getTime() + 50 * 60_000).toISOString();
    const conflictRes = await request(app.getHttpServer())
      .post('/v1/appointments')
      .set('Authorization', `Bearer ${receptionToken}`)
      .send({
        patientId,
        dentistId,
        chairId: 'chair-1',
        appointmentType: 'emergency',
        title: 'Urgent Toothache',
        startsAt: overlapIso,
        durationMin: 30,
      })
      .expect(409);
    expect(conflictRes.body.code).toBe('CONFLICT');
    expect(conflictRes.body.details.length).toBeGreaterThan(0);

    // Emergency double-book with allowConflict: true succeeds
    await request(app.getHttpServer())
      .post('/v1/appointments')
      .set('Authorization', `Bearer ${receptionToken}`)
      .send({
        patientId,
        chairId: 'chair-1',
        appointmentType: 'emergency',
        title: 'Urgent Toothache Override',
        startsAt: overlapIso,
        durationMin: 20,
        allowConflict: true,
      })
      .expect(201);

    // 3. Blocked slot + recurring appointment series (2 occurrences, 7 days apart)
    const blockStart = new Date(baseDate.getTime() + 3 * 3_600_000).toISOString();
    await request(app.getHttpServer())
      .post('/v1/appointments')
      .set('Authorization', `Bearer ${receptionToken}`)
      .send({
        appointmentType: 'blocked',
        title: 'Team Huddle',
        chairId: 'chair-2',
        startsAt: blockStart,
        durationMin: 30,
      })
      .expect(201);

    const recurringStart = new Date(baseDate.getTime() + 5 * 3_600_000).toISOString();
    const recurringRes = await request(app.getHttpServer())
      .post('/v1/appointments')
      .set('Authorization', `Bearer ${receptionToken}`)
      .send({
        patientId,
        dentistId,
        chairId: 'chair-2',
        appointmentType: 'follow_up',
        title: 'Ortho Adjustment',
        startsAt: recurringStart,
        durationMin: 20,
        recurrenceCount: 2,
        recurrenceIntervalDays: 7,
      })
      .expect(201);
    expect(recurringRes.body.items.length).toBe(2);

    // 4. Day-of workflow & queue
    await request(app.getHttpServer())
      .post(`/v1/appointments/${apptId}/status`)
      .set('Authorization', `Bearer ${receptionToken}`)
      .send({ status: 'arrived' })
      .expect(201);

    const queueDate = slot1Iso.slice(0, 10);
    const queueRes = await request(app.getHttpServer())
      .get(`/v1/appointments/queue?date=${queueDate}`)
      .set('Authorization', `Bearer ${receptionToken}`)
      .expect(200);
    expect(queueRes.body.counts.waiting).toBe(1);

    // 5. RBAC: Receptionist cannot read or write clinical visits
    await request(app.getHttpServer())
      .get(`/v1/patients/${patientId}/visits`)
      .set('Authorization', `Bearer ${receptionToken}`)
      .expect(403);

    // Dentist creates Visit linked to apptId + planItemId, recording tooth 36 in chart
    const visitRes = await request(app.getHttpServer())
      .post(`/v1/patients/${patientId}/visits`)
      .set('Authorization', `Bearer ${dentistToken}`)
      .send({
        appointmentId: apptId,
        chiefComplaint: 'Sensitivity on lower left molar',
        examFindings: 'Occlusal caries on 36',
        diagnosis: 'Dentinal caries',
        clinicalNotes: 'Composite placement completed under rubber dam.',
        vitals: { bp: '120/80', pulse: 72, tempC: 36.6 },
        anesthesia: { type: 'lidocaine_2_epi', dose: '1.8 mL', site: 'IANB Left' },
        postOpInstructions: 'Avoid hard chewing until numbness subsides.',
        followUpDate: '2026-12-10',
        procedures: [
          {
            procedureId: fillingProc.id,
            procedureCode: fillingProc.code,
            procedureName: fillingProc.name,
            toothCode: '36',
            surface: 'O',
            qty: 1,
            unitPrice: 12000,
            discount: 0,
            treatmentPlanItemId: planItemId,
            recordInChart: true,
          },
        ],
      })
      .expect(201);

    const visitId = visitRes.body.id as string;
    expect(visitRes.body.procedures[0].chartEntryId).toBeTruthy();

    // Verify chart & treatment plan synced cleanly
    const chartRes = await request(app.getHttpServer())
      .get(`/v1/patients/${patientId}/chart`)
      .set('Authorization', `Bearer ${dentistToken}`)
      .expect(200);
    expect(
      chartRes.body.entries.some(
        (e: { toothCode: string; status: string }) =>
          e.toothCode === '36' && e.status === 'completed',
      ),
    ).toBe(true);

    const updatedPlanRes = await request(app.getHttpServer())
      .get(`/v1/treatment-plans/${planId}`)
      .set('Authorization', `Bearer ${dentistToken}`)
      .expect(200);
    expect(updatedPlanRes.body.items[0].status).toBe('completed');
    expect(updatedPlanRes.body.status).toBe('completed');

    // 6. RBAC: Assistant cannot finalize clinical visit (403); Dentist CAN finalize (201)
    await request(app.getHttpServer())
      .post(`/v1/visits/${visitId}/finalize`)
      .set('Authorization', `Bearer ${assistantToken}`)
      .expect(403);

    const finalizedRes = await request(app.getHttpServer())
      .post(`/v1/visits/${visitId}/finalize`)
      .set('Authorization', `Bearer ${dentistToken}`)
      .expect(201);
    expect(finalizedRes.body.finalizedAt).toBeTruthy();

    // Linked appointment auto-completed upon visit finalization
    const apptAfterRes = await request(app.getHttpServer())
      .get(`/v1/appointments/${apptId}`)
      .set('Authorization', `Bearer ${receptionToken}`)
      .expect(200);
    expect(apptAfterRes.body.status).toBe('completed');

    // Direct PATCH on finalized visit rejected with 409 CONFLICT
    await request(app.getHttpServer())
      .patch(`/v1/visits/${visitId}`)
      .set('Authorization', `Bearer ${dentistToken}`)
      .send({ diagnosis: 'Mutated diagnosis' })
      .expect(409);

    // Addendum allowed after finalization
    const addendumRes = await request(app.getHttpServer())
      .post(`/v1/visits/${visitId}/addendums`)
      .set('Authorization', `Bearer ${dentistToken}`)
      .send({ content: 'Patient called next day; zero sensitivity.' })
      .expect(201);
    expect(addendumRes.body.addendums).toHaveLength(1);

    // 7. Tenant RLS isolation: Clinic B cannot access Clinic A appointments or visits
    await request(app.getHttpServer())
      .get(`/v1/appointments/${apptId}`)
      .set('Authorization', `Bearer ${ownerBToken}`)
      .expect(404);

    await request(app.getHttpServer())
      .get(`/v1/visits/${visitId}`)
      .set('Authorization', `Bearer ${ownerBToken}`)
      .expect(404);
  });
});
