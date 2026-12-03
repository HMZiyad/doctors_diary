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
  'Phase 2 Integration: Patients, Medical History, Consents & Files',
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
            await pool.query('DELETE FROM procedures_catalog WHERE clinic_id = $1', [id]);
            await pool.query('DELETE FROM consents WHERE clinic_id = $1', [id]);
            await pool.query('DELETE FROM files WHERE clinic_id = $1', [id]);
            await pool.query('DELETE FROM medical_history_revisions WHERE clinic_id = $1', [id]);
            await pool.query('DELETE FROM medical_history WHERE clinic_id = $1', [id]);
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

    it('supports patient CRUD, sequential chart numbers, duplicates, medical history revisions, consents, S3 files, RBAC, and tenant isolation', async () => {
      const suffix = Date.now();

      // Register Clinic A & Clinic B
      const regA = await request(app.getHttpServer())
        .post('/v1/auth/register')
        .send({
          ownerName: 'Owner A',
          email: `p2-owner-a-${suffix}@test.local`,
          password: 'Password123!',
          clinicName: 'Phase2 Clinic A',
          clinicSlug: `p2-clinic-a-${suffix}`,
        })
        .expect(201);
      const clinicAId = regA.body.clinic.id as string;
      createdClinicIds.push(clinicAId);
      const ownerAToken = regA.body.accessToken as string;

      const regB = await request(app.getHttpServer())
        .post('/v1/auth/register')
        .send({
          ownerName: 'Owner B',
          email: `p2-owner-b-${suffix}@test.local`,
          password: 'Password123!',
          clinicName: 'Phase2 Clinic B',
          clinicSlug: `p2-clinic-b-${suffix}`,
        })
        .expect(201);
      createdClinicIds.push(regB.body.clinic.id as string);
      const ownerBToken = regB.body.accessToken as string;

      // Create Dentist & Accountant in Clinic A
      await request(app.getHttpServer())
        .post('/v1/users')
        .set('Authorization', `Bearer ${ownerAToken}`)
        .send({
          name: 'Dentist A',
          email: `p2-dentist-${suffix}@test.local`,
          password: 'Password123!',
          role: 'dentist',
        })
        .expect(201);

      await request(app.getHttpServer())
        .post('/v1/users')
        .set('Authorization', `Bearer ${ownerAToken}`)
        .send({
          name: 'Accountant A',
          email: `p2-accountant-${suffix}@test.local`,
          password: 'Password123!',
          role: 'accountant',
        })
        .expect(201);

      const dentistLogin = await request(app.getHttpServer())
        .post('/v1/auth/login')
        .send({ email: `p2-dentist-${suffix}@test.local`, password: 'Password123!' })
        .expect(200);
      const dentistToken = dentistLogin.body.accessToken as string;

      const accountantLogin = await request(app.getHttpServer())
        .post('/v1/auth/login')
        .send({ email: `p2-accountant-${suffix}@test.local`, password: 'Password123!' })
        .expect(200);
      const accountantToken = accountantLogin.body.accessToken as string;

      // 1. Create patients -> sequential chart numbers
      const p1Res = await request(app.getHttpServer())
        .post('/v1/patients')
        .set('Authorization', `Bearer ${dentistToken}`)
        .send({
          name: 'Ayesha Khan',
          dob: '1991-05-14',
          sex: 'female',
          phone: '+8801711223344',
          email: 'ayesha@example.com',
          tags: ['VIP'],
        })
        .expect(201);
      expect(p1Res.body.chartNumber).toBe('PT-1001');
      const patient1Id = p1Res.body.id as string;

      const p2Res = await request(app.getHttpServer())
        .post('/v1/patients')
        .set('Authorization', `Bearer ${dentistToken}`)
        .send({
          name: 'Tanvir Ahmed',
          phone: '+8801711998877',
        })
        .expect(201);
      expect(p2Res.body.chartNumber).toBe('PT-1002');

      // 2. Duplicate check
      const dupRes = await request(app.getHttpServer())
        .get('/v1/patients/check-duplicates?phone=01711223344')
        .set('Authorization', `Bearer ${dentistToken}`)
        .expect(200);
      expect(dupRes.body.length).toBe(1);
      expect(dupRes.body[0].id).toBe(patient1Id);

      // 3. Search by name / chartNumber / tag
      const searchRes = await request(app.getHttpServer())
        .get('/v1/patients?query=PT-1001')
        .set('Authorization', `Bearer ${dentistToken}`)
        .expect(200);
      expect(searchRes.body.items).toHaveLength(1);
      expect(searchRes.body.items[0].name).toBe('Ayesha Khan');

      // 4. Medical history + revisions + alert surface
      await request(app.getHttpServer())
        .put(`/v1/patients/${patient1Id}/medical-history`)
        .set('Authorization', `Bearer ${dentistToken}`)
        .send({
          allergies: ['Penicillin', 'Latex'],
          allergyNotes: 'Severe rash',
          conditions: ['Hypertension'],
          medications: ['Amlodipine 5mg'],
          habits: [],
          physicianConsultRequired: true,
          physicianNotes: 'Check BP before LA',
        })
        .expect(200);

      await request(app.getHttpServer())
        .put(`/v1/patients/${patient1Id}/medical-history`)
        .set('Authorization', `Bearer ${dentistToken}`)
        .send({
          allergies: ['Penicillin', 'Latex', 'Aspirin'],
          allergyNotes: 'Severe rash',
          conditions: ['Hypertension'],
          medications: ['Amlodipine 5mg'],
          habits: [],
          physicianConsultRequired: true,
          physicianNotes: 'Check BP before LA',
        })
        .expect(200);

      const revRes = await request(app.getHttpServer())
        .get(`/v1/patients/${patient1Id}/medical-history/revisions`)
        .set('Authorization', `Bearer ${dentistToken}`)
        .expect(200);
      expect(revRes.body).toHaveLength(2);
      expect(revRes.body[0].changedFields).toContain('allergies');

      const detailRes = await request(app.getHttpServer())
        .get(`/v1/patients/${patient1Id}`)
        .set('Authorization', `Bearer ${dentistToken}`)
        .expect(200);
      expect(detailRes.body.allergies).toEqual(['Penicillin', 'Latex', 'Aspirin']);
      expect(detailRes.body.physicianConsultRequired).toBe(true);

      // 5. Digital consent capture + signature stored in MinIO
      const tinyPngBase64 =
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
      const consentRes = await request(app.getHttpServer())
        .post(`/v1/patients/${patient1Id}/consents`)
        .set('Authorization', `Bearer ${dentistToken}`)
        .send({
          type: 'extraction',
          title: 'Informed Consent for Tooth Extraction',
          content: 'I understand the risks and benefits of the planned extraction.',
          signedByName: 'Ayesha Khan',
          signatureDataUrl: `data:image/png;base64,${tinyPngBase64}`,
        })
        .expect(201);
      expect(consentRes.body.signatureFileId).toBeTruthy();

      const sigContentRes = await request(app.getHttpServer())
        .get(`/v1/files/${consentRes.body.signatureFileId}/content`)
        .set('Authorization', `Bearer ${dentistToken}`)
        .expect(200);
      expect(sigContentRes.headers['content-type']).toContain('image/png');

      // 6. Multipart file upload + validation + download + soft delete
      await request(app.getHttpServer())
        .post('/v1/files/upload')
        .set('Authorization', `Bearer ${dentistToken}`)
        .field('patientId', patient1Id)
        .field('kind', 'xray')
        .attach('file', Buffer.from('not-allowed'), {
          filename: 'script.sh',
          contentType: 'application/x-sh',
        })
        .expect(400);

      const uploadRes = await request(app.getHttpServer())
        .post('/v1/files/upload')
        .set('Authorization', `Bearer ${dentistToken}`)
        .field('patientId', patient1Id)
        .field('kind', 'xray')
        .field('notes', 'Periapical tooth 36')
        .attach('file', Buffer.from(tinyPngBase64, 'base64'), {
          filename: 'tooth-36.png',
          contentType: 'image/png',
        })
        .expect(201);
      const uploadedFileId = uploadRes.body.id as string;

      const filesListRes = await request(app.getHttpServer())
        .get(`/v1/patients/${patient1Id}/files`)
        .set('Authorization', `Bearer ${dentistToken}`)
        .expect(200);
      expect(filesListRes.body.some((f: { id: string }) => f.id === uploadedFileId)).toBe(true);

      await request(app.getHttpServer())
        .get(`/v1/files/${uploadedFileId}/content`)
        .set('Authorization', `Bearer ${dentistToken}`)
        .expect(200);

      // 7. Export patient data
      const exportRes = await request(app.getHttpServer())
        .get(`/v1/patients/${patient1Id}/export`)
        .set('Authorization', `Bearer ${dentistToken}`)
        .expect(200);
      expect(exportRes.body.patient.id).toBe(patient1Id);
      expect(exportRes.body.consents).toHaveLength(1);

      // 8. Soft delete file
      await request(app.getHttpServer())
        .delete(`/v1/files/${uploadedFileId}`)
        .set('Authorization', `Bearer ${dentistToken}`)
        .expect(204);

      await request(app.getHttpServer())
        .get(`/v1/files/${uploadedFileId}/content`)
        .set('Authorization', `Bearer ${dentistToken}`)
        .expect(404);

      // 9. RBAC: Accountant cannot access patients; Dentist cannot archive; Owner can archive/restore
      await request(app.getHttpServer())
        .get('/v1/patients')
        .set('Authorization', `Bearer ${accountantToken}`)
        .expect(403);

      await request(app.getHttpServer())
        .post(`/v1/patients/${patient1Id}/archive`)
        .set('Authorization', `Bearer ${dentistToken}`)
        .expect(403);

      const archived = await request(app.getHttpServer())
        .post(`/v1/patients/${patient1Id}/archive`)
        .set('Authorization', `Bearer ${ownerAToken}`)
        .expect(200);
      expect(archived.body.deletedAt).toBeTruthy();

      const restored = await request(app.getHttpServer())
        .post(`/v1/patients/${patient1Id}/restore`)
        .set('Authorization', `Bearer ${ownerAToken}`)
        .expect(200);
      expect(restored.body.deletedAt).toBeNull();

      // 10. Multi-tenant isolation: Clinic B cannot see or mutate Clinic A patient
      await request(app.getHttpServer())
        .get(`/v1/patients/${patient1Id}`)
        .set('Authorization', `Bearer ${ownerBToken}`)
        .expect(404);

      await request(app.getHttpServer())
        .patch(`/v1/patients/${patient1Id}`)
        .set('Authorization', `Bearer ${ownerBToken}`)
        .send({ name: 'Cross-Tenant Tamper' })
        .expect(404);
    });
  },
);
