import 'reflect-metadata';
import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../app.module';
import { HttpExceptionFilter } from '../common/filters/http-exception.filter';

const hasDatabase = Boolean(process.env['DATABASE_URL']);

describe.skipIf(!hasDatabase)(
  'Phase 8 Integration: Reminders, Recall, Campaigns & Patient Portal',
  () => {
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
            await pool.query('DELETE FROM patient_portal_sessions WHERE clinic_id = $1', [id]);
            await pool.query('DELETE FROM patient_portal_otps WHERE clinic_id = $1', [id]);
            await pool.query('DELETE FROM recall_rules WHERE clinic_id = $1', [id]);
            await pool.query('DELETE FROM communication_logs WHERE clinic_id = $1', [id]);
            await pool.query('DELETE FROM message_templates WHERE clinic_id = $1', [id]);
            await pool.query('DELETE FROM appointments WHERE clinic_id = $1', [id]);
            await pool.query('DELETE FROM treatment_plan_items WHERE clinic_id = $1', [id]);
            await pool.query('DELETE FROM treatment_plans WHERE clinic_id = $1', [id]);
            await pool.query('DELETE FROM consents WHERE clinic_id = $1', [id]);
            await pool.query('DELETE FROM medical_history_revisions WHERE clinic_id = $1', [id]);
            await pool.query('DELETE FROM medical_history WHERE clinic_id = $1', [id]);
            await pool.query('DELETE FROM files WHERE clinic_id = $1', [id]);
            await pool.query('DELETE FROM patients WHERE clinic_id = $1', [id]);
            await pool.query('DELETE FROM procedures_catalog WHERE clinic_id = $1', [id]);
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

    it('runs appointment reminders, recall tracking, campaigns, and full Patient Portal OTP & actions with token separation and RLS', async () => {
      const suffix = Date.now();
      const slugA = `p8-clinic-a-${suffix}`;

      const regA = await request(app.getHttpServer())
        .post('/v1/auth/register')
        .send({
          ownerName: 'Owner P8 A',
          email: `p8-owner-a-${suffix}@test.local`,
          password: 'Password123!',
          clinicName: 'Phase8 Clinic A',
          clinicSlug: slugA,
        })
        .expect(201);
      createdClinicIds.push(regA.body.clinic.id as string);
      const ownerToken = regA.body.accessToken as string;

      const regB = await request(app.getHttpServer())
        .post('/v1/auth/register')
        .send({
          ownerName: 'Owner P8 B',
          email: `p8-owner-b-${suffix}@test.local`,
          password: 'Password123!',
          clinicName: 'Phase8 Clinic B',
          clinicSlug: `p8-clinic-b-${suffix}`,
        })
        .expect(201);
      createdClinicIds.push(regB.body.clinic.id as string);
      const clinicBToken = regB.body.accessToken as string;

      // Create receptionist (cannot manage templates, can send messages & recalls)
      await request(app.getHttpServer())
        .post('/v1/users')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          name: 'Rec P8',
          email: `p8-rec-${suffix}@test.local`,
          password: 'Password123!',
          role: 'receptionist',
        })
        .expect(201);

      const recToken = (
        await request(app.getHttpServer())
          .post('/v1/auth/login')
          .send({ email: `p8-rec-${suffix}@test.local`, password: 'Password123!' })
          .expect(200)
      ).body.accessToken as string;

      // Receptionist cannot create templates (clinic:manage required)
      await request(app.getHttpServer())
        .post('/v1/communications/templates')
        .set('Authorization', `Bearer ${recToken}`)
        .send({
          name: 'Unauthorized template',
          channel: 'sms',
          category: 'general',
          body: 'Should fail RBAC check.',
        })
        .expect(403);

      // Owner creates message template
      const tmplRes = await request(app.getHttpServer())
        .post('/v1/communications/templates')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          name: 'Checkup Reminder',
          channel: 'sms',
          category: 'recall',
          body: 'Hi {{patientName}}, time for your visit at {{clinicName}}.',
        })
        .expect(201);
      expect(tmplRes.body.name).toBe('Checkup Reminder');

      // Patient 1 (opted-in) + Patient 2 (opted-out via DB flag)
      const pat1 = await request(app.getHttpServer())
        .post('/v1/patients')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          name: 'Sadia Portal',
          phone: `+1555800${String(suffix).slice(-4)}`,
          email: `sadia-${suffix}@example.com`,
        })
        .expect(201);
      const pat1Id = pat1.body.id as string;
      const pat1Phone = pat1.body.phone as string;

      const pat2 = await request(app.getHttpServer())
        .post('/v1/patients')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          name: 'Opted Out Patient',
          phone: `+1555900${String(suffix).slice(-4)}`,
        })
        .expect(201);

      const pool = new Pool({ connectionString: process.env['DATABASE_URL'] });
      await pool.query('UPDATE patients SET marketing_opt_in = false WHERE id = $1', [
        pat2.body.id,
      ]);
      await pool.end();

      // Upcoming appointment in 4 hours for Patient 1 -> automated reminder batch sends 1 & dedupes rerun
      const in4h = new Date(Date.now() + 4 * 3_600_000).toISOString();
      const apptRes = await request(app.getHttpServer())
        .post('/v1/appointments')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          patientId: pat1Id,
          chairId: 'chair-1',
          title: 'Hygiene Check',
          startsAt: in4h,
          durationMin: 30,
        })
        .expect(201);
      const staffApptId = apptRes.body.appointment.id as string;

      const reminderRun1 = await request(app.getHttpServer())
        .post('/v1/communications/reminders/run')
        .set('Authorization', `Bearer ${recToken}`)
        .send({ hoursAhead: 24, channel: 'sms' })
        .expect(201);
      expect(reminderRun1.body.sentCount).toBe(1);

      const reminderRun2 = await request(app.getHttpServer())
        .post('/v1/communications/reminders/run')
        .set('Authorization', `Bearer ${recToken}`)
        .send({ hoursAhead: 24, channel: 'sms' })
        .expect(201);
      expect(reminderRun2.body.sentCount).toBe(0);

      // Overdue recall rule + campaign dispatch respecting opt-out
      const recallRes = await request(app.getHttpServer())
        .post('/v1/communications/recalls')
        .set('Authorization', `Bearer ${recToken}`)
        .send({
          patientId: pat1Id,
          title: '6-Month Cleaning',
          dueDate: '2025-01-01',
        })
        .expect(201);
      expect(recallRes.body.overdue).toBe(true);

      const campRes = await request(app.getHttpServer())
        .post('/v1/communications/campaigns')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          segment: 'all_opted_in',
          channel: 'sms',
          body: 'Hi {{patientName}}, seasonal smile checkup offer at {{clinicName}}.',
        })
        .expect(201);
      expect(campRes.body.sentCount).toBe(1);
      expect(campRes.body.skippedOptOutCount).toBe(1);

      // Create presented treatment plan for patient 1 to approve in Portal
      const planRes = await request(app.getHttpServer())
        .post(`/v1/patients/${pat1Id}/treatment-plans`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          title: 'Portal Approval Plan',
          items: [
            { procedureCode: 'D1110', procedureName: 'Prophylaxis', qty: 1, unitPrice: 8000 },
          ],
        })
        .expect(201);

      await request(app.getHttpServer())
        .patch(`/v1/treatment-plans/${planRes.body.id}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ status: 'presented' })
        .expect(200);

      // Patient Portal OTP Login flow
      const otpReq = await request(app.getHttpServer())
        .post('/v1/portal/auth/request-otp')
        .send({ clinicSlug: slugA, identifier: pat1Phone })
        .expect(200);
      expect(otpReq.body.devPreviewCode).toMatch(/^\d{6}$/);

      // Wrong OTP rejected
      await request(app.getHttpServer())
        .post('/v1/portal/auth/verify-otp')
        .send({ clinicSlug: slugA, identifier: pat1Phone, code: '000000' })
        .expect(401);

      // Valid OTP succeeds
      const verifyRes = await request(app.getHttpServer())
        .post('/v1/portal/auth/verify-otp')
        .send({
          clinicSlug: slugA,
          identifier: pat1Phone,
          code: otpReq.body.devPreviewCode,
        })
        .expect(200);
      const portalToken = verifyRes.body.portalToken as string;
      expect(portalToken).toBeTruthy();

      // Token separation: portal token cannot call staff API; staff token cannot call portal API
      await request(app.getHttpServer())
        .get('/v1/patients')
        .set('Authorization', `Bearer ${portalToken}`)
        .expect(401);
      await request(app.getHttpServer())
        .get('/v1/portal/me')
        .set('Authorization', `Bearer ${ownerToken}`)
        .expect(401);

      // Portal summary & interactive workflows
      const summary = await request(app.getHttpServer())
        .get('/v1/portal/me')
        .set('Authorization', `Bearer ${portalToken}`)
        .expect(200);
      expect(summary.body.patient.id).toBe(pat1Id);
      expect(summary.body.upcomingAppointments.length).toBe(1);
      expect(summary.body.treatmentPlans.length).toBe(1);

      // Confirm appointment via Portal
      const confirmRes = await request(app.getHttpServer())
        .post(`/v1/portal/appointments/${staffApptId}/confirm`)
        .set('Authorization', `Bearer ${portalToken}`)
        .expect(200);
      expect(confirmRes.body.status).toBe('confirmed');

      // Book new appointment via Portal (tomorrow)
      const tomorrow = new Date(Date.now() + 26 * 3_600_000).toISOString();
      const portalBook = await request(app.getHttpServer())
        .post('/v1/portal/appointments/request')
        .set('Authorization', `Bearer ${portalToken}`)
        .send({
          startsAt: tomorrow,
          durationMin: 30,
          reason: 'Hygiene Cleaning Booking',
        })
        .expect(201);
      const portalApptId = portalBook.body.appointment.id as string;

      // Cancel newly booked appointment via Portal
      const cancelRes = await request(app.getHttpServer())
        .post(`/v1/portal/appointments/${portalApptId}/cancel`)
        .set('Authorization', `Bearer ${portalToken}`)
        .send({ reason: 'Need different day' })
        .expect(200);
      expect(cancelRes.body.status).toBe('cancelled');

      // Approve treatment plan via Portal
      const approveRes = await request(app.getHttpServer())
        .post(`/v1/portal/treatment-plans/${planRes.body.id}/approve`)
        .set('Authorization', `Bearer ${portalToken}`)
        .send({
          signedByName: 'Sadia Portal',
          signatureDataUrl:
            'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
        })
        .expect(200);
      expect(approveRes.body.status).toBe('accepted');

      // Submit pre-visit medical intake & sign consent via Portal
      await request(app.getHttpServer())
        .post('/v1/portal/intake')
        .set('Authorization', `Bearer ${portalToken}`)
        .send({
          allergies: ['Latex'],
          conditions: [],
          medications: [],
          habits: [],
          physicianConsultRequired: false,
        })
        .expect(200);

      await request(app.getHttpServer())
        .post('/v1/portal/consents')
        .set('Authorization', `Bearer ${portalToken}`)
        .send({
          consentType: 'general_intake',
          title: 'General Dental Examination & Treatment Consent',
          signedByName: 'Sadia Portal',
          signatureDataUrl:
            'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
        })
        .expect(201);

      // Send inbound portal message -> visible in Clinic Inbox
      await request(app.getHttpServer())
        .post('/v1/portal/messages')
        .set('Authorization', `Bearer ${portalToken}`)
        .send({ body: 'Hi clinic, is parking available behind the building?' })
        .expect(201);

      const inboxRes = await request(app.getHttpServer())
        .get('/v1/communications/logs')
        .set('Authorization', `Bearer ${recToken}`)
        .expect(200);
      expect(
        inboxRes.body.some(
          (l: { direction: string; body: string }) =>
            l.direction === 'inbound' && l.body.includes('parking available'),
        ),
      ).toBe(true);

      // Portal logout revokes session cleanly
      await request(app.getHttpServer())
        .post('/v1/portal/auth/logout')
        .set('Authorization', `Bearer ${portalToken}`)
        .expect(204);

      await request(app.getHttpServer())
        .get('/v1/portal/me')
        .set('Authorization', `Bearer ${portalToken}`)
        .expect(401);

      // Tenant isolation: Clinic B sees 0 templates, recalls, and communication logs from Clinic A
      const bLogs = await request(app.getHttpServer())
        .get('/v1/communications/logs')
        .set('Authorization', `Bearer ${clinicBToken}`)
        .expect(200);
      expect(bLogs.body).toHaveLength(0);

      const bRecalls = await request(app.getHttpServer())
        .get('/v1/communications/recalls')
        .set('Authorization', `Bearer ${clinicBToken}`)
        .expect(200);
      expect(bRecalls.body).toHaveLength(0);
    });
  },
);
