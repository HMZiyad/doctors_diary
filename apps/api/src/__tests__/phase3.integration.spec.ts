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
  'Phase 3 Integration: Odontogram, Procedures Catalog & Treatment Plans',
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

    it('supports procedure catalog, append-only chart with as-of & voiding, phased treatment plans, signature acceptance, RBAC, and RLS', async () => {
      const suffix = Date.now();

      const regA = await request(app.getHttpServer())
        .post('/v1/auth/register')
        .send({
          ownerName: 'Owner P3 A',
          email: `p3-owner-a-${suffix}@test.local`,
          password: 'Password123!',
          clinicName: 'Phase3 Clinic A',
          clinicSlug: `p3-clinic-a-${suffix}`,
        })
        .expect(201);
      createdClinicIds.push(regA.body.clinic.id as string);
      const ownerAToken = regA.body.accessToken as string;

      const regB = await request(app.getHttpServer())
        .post('/v1/auth/register')
        .send({
          ownerName: 'Owner P3 B',
          email: `p3-owner-b-${suffix}@test.local`,
          password: 'Password123!',
          clinicName: 'Phase3 Clinic B',
          clinicSlug: `p3-clinic-b-${suffix}`,
        })
        .expect(201);
      createdClinicIds.push(regB.body.clinic.id as string);
      const ownerBToken = regB.body.accessToken as string;

      // Create Dentist & Receptionist in Clinic A
      await request(app.getHttpServer())
        .post('/v1/users')
        .set('Authorization', `Bearer ${ownerAToken}`)
        .send({
          name: 'Dentist P3',
          email: `p3-dentist-${suffix}@test.local`,
          password: 'Password123!',
          role: 'dentist',
        })
        .expect(201);

      await request(app.getHttpServer())
        .post('/v1/users')
        .set('Authorization', `Bearer ${ownerAToken}`)
        .send({
          name: 'Receptionist P3',
          email: `p3-reception-${suffix}@test.local`,
          password: 'Password123!',
          role: 'receptionist',
        })
        .expect(201);

      const dentistLogin = await request(app.getHttpServer())
        .post('/v1/auth/login')
        .send({ email: `p3-dentist-${suffix}@test.local`, password: 'Password123!' })
        .expect(200);
      const dentistToken = dentistLogin.body.accessToken as string;

      const receptionLogin = await request(app.getHttpServer())
        .post('/v1/auth/login')
        .send({ email: `p3-reception-${suffix}@test.local`, password: 'Password123!' })
        .expect(200);
      const receptionToken = receptionLogin.body.accessToken as string;

      // 1. Default procedure catalog seeded on register + Owner can manage, Dentist cannot
      const procListRes = await request(app.getHttpServer())
        .get('/v1/procedures')
        .set('Authorization', `Bearer ${dentistToken}`)
        .expect(200);
      expect(procListRes.body.length).toBeGreaterThanOrEqual(10);

      await request(app.getHttpServer())
        .post('/v1/procedures')
        .set('Authorization', `Bearer ${dentistToken}`)
        .send({
          code: 'D9999',
          name: 'Unauthorized Proc',
          category: 'cosmetic',
          defaultPrice: 10000,
        })
        .expect(403);

      const customProcRes = await request(app.getHttpServer())
        .post('/v1/procedures')
        .set('Authorization', `Bearer ${ownerAToken}`)
        .send({
          code: 'D9910',
          name: 'Custom Desensitizing Medicament',
          category: 'preventive',
          defaultPrice: 6500,
          estMaterialCost: 900,
          estDurationMin: 20,
        })
        .expect(201);
      expect(customProcRes.body.defaultPrice).toBe(6500);

      // 2. Create patient & record historical + current append-only chart entries
      const ptRes = await request(app.getHttpServer())
        .post('/v1/patients')
        .set('Authorization', `Bearer ${dentistToken}`)
        .send({ name: 'Chart Patient', phone: '+8801711887766' })
        .expect(201);
      const patientId = ptRes.body.id as string;

      // Receptionist cannot read or write dental chart
      await request(app.getHttpServer())
        .get(`/v1/patients/${patientId}/chart`)
        .set('Authorization', `Bearer ${receptionToken}`)
        .expect(403);

      const pastTime = '2026-01-10T10:00:00.000Z';
      const midTime = '2026-06-15T10:00:00.000Z';

      await request(app.getHttpServer())
        .post(`/v1/patients/${patientId}/chart-entries`)
        .set('Authorization', `Bearer ${dentistToken}`)
        .send({
          toothCodes: ['36'],
          surfaces: ['O'],
          entryType: 'treatment',
          code: 'filling',
          label: 'Composite / Filling',
          status: 'completed',
          recordedAt: pastTime,
        })
        .expect(201);

      // Multi-tooth & multi-surface entry later in time
      const cariesRes = await request(app.getHttpServer())
        .post(`/v1/patients/${patientId}/chart-entries`)
        .set('Authorization', `Bearer ${dentistToken}`)
        .send({
          toothCodes: ['16', '17'],
          surfaces: ['M', 'O'],
          entryType: 'condition',
          code: 'caries',
          label: 'Caries (Decay)',
          status: 'existing',
          recordedAt: midTime,
        })
        .expect(201);
      expect(cariesRes.body).toHaveLength(4);
      const firstCariesId = cariesRes.body[0].id as string;

      // "As of" before midTime only sees tooth 36
      const asOfBefore = await request(app.getHttpServer())
        .get(`/v1/patients/${patientId}/chart?asOf=2026-02-01T00:00:00.000Z`)
        .set('Authorization', `Bearer ${dentistToken}`)
        .expect(200);
      expect(asOfBefore.body.teeth['36']).toBeTruthy();
      expect(asOfBefore.body.teeth['16']).toBeUndefined();

      // Void one entry -> append-only correction event preserves original entry in timeline
      await request(app.getHttpServer())
        .post(`/v1/patients/${patientId}/chart-entries/${firstCariesId}/void`)
        .set('Authorization', `Bearer ${dentistToken}`)
        .send({ reason: 'Recorded on adjacent tooth by mistake' })
        .expect(201);

      const currentChart = await request(app.getHttpServer())
        .get(`/v1/patients/${patientId}/chart`)
        .set('Authorization', `Bearer ${dentistToken}`)
        .expect(200);
      const voidedEntry = currentChart.body.entries.find(
        (e: { id: string }) => e.id === firstCariesId,
      );
      expect(voidedEntry.isVoided).toBe(true);

      // 3. Treatment plan suggestions from charted findings
      const suggestionsRes = await request(app.getHttpServer())
        .get(`/v1/patients/${patientId}/treatment-plans/suggestions`)
        .set('Authorization', `Bearer ${dentistToken}`)
        .expect(200);
      expect(suggestionsRes.body.length).toBeGreaterThanOrEqual(1);

      // 4. Create phased treatment plan with integer minor units + discount
      const planRes = await request(app.getHttpServer())
        .post(`/v1/patients/${patientId}/treatment-plans`)
        .set('Authorization', `Bearer ${dentistToken}`)
        .send({
          title: 'Comprehensive Care Plan',
          optionLabel: 'Option A',
          items: [
            {
              procedureCode: 'D2392',
              procedureName: 'Composite Resin Filling (2+ surfaces)',
              toothCode: '16',
              surface: 'O',
              phaseNo: 1,
              phaseTitle: 'Phase 1: Urgent',
              qty: 1,
              unitPrice: 12000,
              discount: 2000,
            },
            {
              procedureCode: 'D2740',
              procedureName: 'All-Ceramic / Zirconia Crown',
              toothCode: '17',
              surface: 'ALL',
              phaseNo: 2,
              phaseTitle: 'Phase 2: Restorative',
              qty: 1,
              unitPrice: 45000,
              discount: 0,
            },
          ],
        })
        .expect(201);

      expect(planRes.body.totalEstimate).toBe(55000);
      expect(planRes.body.discountTotal).toBe(2000);
      const planId = planRes.body.id as string;
      const item1Id = planRes.body.items[0].id as string;
      const item2Id = planRes.body.items[1].id as string;

      // 5. Accept plan with signature stored in MinIO
      const tinyPngBase64 =
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
      const acceptRes = await request(app.getHttpServer())
        .post(`/v1/treatment-plans/${planId}/accept`)
        .set('Authorization', `Bearer ${dentistToken}`)
        .send({
          signedByName: 'Chart Patient',
          signatureDataUrl: `data:image/png;base64,${tinyPngBase64}`,
        })
        .expect(200);
      expect(acceptRes.body.status).toBe('accepted');
      expect(acceptRes.body.signatureFileId).toBeTruthy();

      // 6. Progress item statuses -> plan status transitions to in_progress then completed
      const pProg = await request(app.getHttpServer())
        .patch(`/v1/treatment-plans/${planId}/items/${item1Id}`)
        .set('Authorization', `Bearer ${dentistToken}`)
        .send({ status: 'completed' })
        .expect(200);
      expect(pProg.body.status).toBe('in_progress');

      const pDone = await request(app.getHttpServer())
        .patch(`/v1/treatment-plans/${planId}/items/${item2Id}`)
        .set('Authorization', `Bearer ${dentistToken}`)
        .send({ status: 'completed' })
        .expect(200);
      expect(pDone.body.status).toBe('completed');

      // 7. Tenant isolation: Clinic B cannot see Clinic A plan or chart
      await request(app.getHttpServer())
        .get(`/v1/treatment-plans/${planId}`)
        .set('Authorization', `Bearer ${ownerBToken}`)
        .expect(404);

      await request(app.getHttpServer())
        .get(`/v1/patients/${patientId}/chart`)
        .set('Authorization', `Bearer ${ownerBToken}`)
        .expect(404);
    });
  },
);
