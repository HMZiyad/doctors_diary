import 'reflect-metadata';
import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../app.module';
import { HttpExceptionFilter } from '../common/filters/http-exception.filter';

const hasDatabase = Boolean(process.env['DATABASE_URL']);

describe.skipIf(!hasDatabase)('Phase 9 Integration: Prescriptions & Enhanced Imaging', () => {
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
          await pool.query('DELETE FROM prescriptions WHERE clinic_id = $1', [id]);
          await pool.query('DELETE FROM patient_portal_sessions WHERE clinic_id = $1', [id]);
          await pool.query('DELETE FROM patient_portal_otps WHERE clinic_id = $1', [id]);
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

  it('writes Rx with sequential numbering & allergy warnings, tags imaging files, exposes Rx in portal, and enforces RBAC & RLS', async () => {
    const suffix = Date.now();
    const slugA = `p9-clinic-a-${suffix}`;

    const regA = await request(app.getHttpServer())
      .post('/v1/auth/register')
      .send({
        ownerName: 'Dr. Owner P9 A',
        email: `p9-owner-a-${suffix}@test.local`,
        password: 'Password123!',
        clinicName: 'Phase9 Clinic A',
        clinicSlug: slugA,
      })
      .expect(201);
    createdClinicIds.push(regA.body.clinic.id as string);
    const ownerToken = regA.body.accessToken as string;

    const regB = await request(app.getHttpServer())
      .post('/v1/auth/register')
      .send({
        ownerName: 'Dr. Owner P9 B',
        email: `p9-owner-b-${suffix}@test.local`,
        password: 'Password123!',
        clinicName: 'Phase9 Clinic B',
        clinicSlug: `p9-clinic-b-${suffix}`,
      })
      .expect(201);
    createdClinicIds.push(regB.body.clinic.id as string);
    const clinicBToken = regB.body.accessToken as string;

    // Receptionist cannot access clinical notes / prescriptions
    await request(app.getHttpServer())
      .post('/v1/users')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: 'Rec P9',
        email: `p9-rec-${suffix}@test.local`,
        password: 'Password123!',
        role: 'receptionist',
      })
      .expect(201);

    const recToken = (
      await request(app.getHttpServer())
        .post('/v1/auth/login')
        .send({ email: `p9-rec-${suffix}@test.local`, password: 'Password123!' })
        .expect(200)
    ).body.accessToken as string;

    await request(app.getHttpServer())
      .get('/v1/prescriptions/templates')
      .set('Authorization', `Bearer ${recToken}`)
      .expect(403);

    // Templates endpoint works for dentist/owner
    const tmplRes = await request(app.getHttpServer())
      .get('/v1/prescriptions/templates')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(tmplRes.body.medications.length).toBeGreaterThan(0);
    expect(tmplRes.body.templates.length).toBeGreaterThan(0);

    // Patient with Penicillin allergy
    const patPhone = `+1555910${String(suffix).slice(-4)}`;
    const patRes = await request(app.getHttpServer())
      .post('/v1/patients')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: 'Rx Patient',
        phone: patPhone,
      })
      .expect(201);
    const patientId = patRes.body.id as string;

    await request(app.getHttpServer())
      .put(`/v1/patients/${patientId}/medical-history`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        allergies: ['Penicillin'],
        conditions: [],
        medications: [],
        habits: [],
        physicianConsultRequired: false,
      })
      .expect(200);

    // Create Rx containing Amoxicillin -> automatic allergy warning recorded
    const rx1 = await request(app.getHttpServer())
      .post(`/v1/patients/${patientId}/prescriptions`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        diagnosis: 'Periapical abscess tooth 46',
        items: [
          {
            drugName: 'Amoxicillin 500mg Capsule',
            dosage: '500 mg',
            frequency: 'TID',
            duration: '5 days',
            instructions: 'After meals',
          },
        ],
      })
      .expect(201);
    expect(rx1.body.rxNumber).toBe('RX-1001');
    expect(rx1.body.allergyWarnings.length).toBe(1);
    expect(rx1.body.allergyWarnings[0]).toMatch(/amoxicillin/i);

    // Second Rx increments RX-1002 and soft-deletes cleanly
    const rx2 = await request(app.getHttpServer())
      .post(`/v1/patients/${patientId}/prescriptions`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        diagnosis: 'Mild pain relief',
        items: [
          {
            drugName: 'Paracetamol 500mg Tablet',
            dosage: '500 mg',
            frequency: 'TID',
            duration: '3 days',
          },
        ],
      })
      .expect(201);
    expect(rx2.body.rxNumber).toBe('RX-1002');
    expect(rx2.body.allergyWarnings).toHaveLength(0);

    await request(app.getHttpServer())
      .delete(`/v1/prescriptions/${rx2.body.id}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(204);

    const listRx = await request(app.getHttpServer())
      .get(`/v1/patients/${patientId}/prescriptions`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(listRx.body).toHaveLength(1);

    // Upload X-ray with toothCode + scanType + capturedDate, then update metadata
    const pngBuf = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 1]);
    const uploadRes = await request(app.getHttpServer())
      .post('/v1/files/upload')
      .set('Authorization', `Bearer ${ownerToken}`)
      .field('patientId', patientId)
      .field('kind', 'xray')
      .field('toothCode', '46')
      .field('scanType', 'iopa')
      .field('capturedDate', '2026-12-06')
      .attach('file', pngBuf, { filename: 'tooth46-iopa.png', contentType: 'image/png' })
      .expect(201);
    expect(uploadRes.body.toothCode).toBe('46');
    expect(uploadRes.body.scanType).toBe('iopa');
    expect(uploadRes.body.capturedDate).toBe('2026-12-06');

    const patchFile = await request(app.getHttpServer())
      .patch(`/v1/files/${uploadRes.body.id}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ toothCode: '47', scanType: 'bitewing' })
      .expect(200);
    expect(patchFile.body.toothCode).toBe('47');
    expect(patchFile.body.scanType).toBe('bitewing');

    // Patient Portal exposes active prescription & tagged imaging file
    const otpReq = await request(app.getHttpServer())
      .post('/v1/portal/auth/request-otp')
      .send({ clinicSlug: slugA, identifier: patPhone })
      .expect(200);
    const verifyRes = await request(app.getHttpServer())
      .post('/v1/portal/auth/verify-otp')
      .send({ clinicSlug: slugA, identifier: patPhone, code: otpReq.body.devPreviewCode })
      .expect(200);

    const portalMe = await request(app.getHttpServer())
      .get('/v1/portal/me')
      .set('Authorization', `Bearer ${verifyRes.body.portalToken}`)
      .expect(200);
    expect(portalMe.body.prescriptions).toHaveLength(1);
    expect(portalMe.body.prescriptions[0].rxNumber).toBe('RX-1001');
    expect(portalMe.body.sharedFiles[0].toothCode).toBe('47');

    // Tenant isolation (RLS): Clinic B cannot read Clinic A patient prescriptions
    await request(app.getHttpServer())
      .get(`/v1/patients/${patientId}/prescriptions`)
      .set('Authorization', `Bearer ${clinicBToken}`)
      .expect(404);
  });
});
