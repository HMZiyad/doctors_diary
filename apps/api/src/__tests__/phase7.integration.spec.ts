import 'reflect-metadata';
import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../app.module';
import { HttpExceptionFilter } from '../common/filters/http-exception.filter';

const hasDatabase = Boolean(process.env['DATABASE_URL']);

describe.skipIf(!hasDatabase)('Phase 7 Integration: Dashboard & Reports', () => {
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
      const pool = new Pool({
        connectionString: process.env['DATABASE_URL'],
      });
      try {
        for (const id of createdClinicIds) {
          await pool.query('DELETE FROM lab_cases WHERE clinic_id = $1', [id]);
          await pool.query('DELETE FROM stock_movements WHERE clinic_id = $1', [id]);
          await pool.query('DELETE FROM inventory_items WHERE clinic_id = $1', [id]);
          await pool.query('DELETE FROM equipment_maintenance_logs WHERE clinic_id = $1', [id]);
          await pool.query('DELETE FROM equipment WHERE clinic_id = $1', [id]);
          await pool.query('DELETE FROM expenses WHERE clinic_id = $1', [id]);
          await pool.query('DELETE FROM daily_cash_closings WHERE clinic_id = $1', [id]);
          await pool.query('DELETE FROM installment_items WHERE clinic_id = $1', [id]);
          await pool.query('DELETE FROM installment_plans WHERE clinic_id = $1', [id]);
          await pool.query('DELETE FROM payments WHERE clinic_id = $1', [id]);
          await pool.query('DELETE FROM invoice_items WHERE clinic_id = $1', [id]);
          await pool.query('DELETE FROM invoices WHERE clinic_id = $1', [id]);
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

  it('computes financial & clinical analytics, aging receivables, CSV exports with audit logs, RBAC, and tenant isolation', async () => {
    const suffix = Date.now();
    const today = new Date().toISOString().slice(0, 10);

    const regA = await request(app.getHttpServer())
      .post('/v1/auth/register')
      .send({
        ownerName: 'Owner P7 A',
        email: `p7-owner-a-${suffix}@test.local`,
        password: 'Password123!',
        clinicName: 'Phase7 Clinic A',
        clinicSlug: `p7-clinic-a-${suffix}`,
      })
      .expect(201);
    createdClinicIds.push(regA.body.clinic.id as string);
    const ownerToken = regA.body.accessToken as string;

    const regB = await request(app.getHttpServer())
      .post('/v1/auth/register')
      .send({
        ownerName: 'Owner P7 B',
        email: `p7-owner-b-${suffix}@test.local`,
        password: 'Password123!',
        clinicName: 'Phase7 Clinic B',
        clinicSlug: `p7-clinic-b-${suffix}`,
      })
      .expect(201);
    createdClinicIds.push(regB.body.clinic.id as string);
    const clinicBToken = regB.body.accessToken as string;

    // Create dentist, accountant, and receptionist in Clinic A
    const dentistRes = await request(app.getHttpServer())
      .post('/v1/users')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: 'Dr. Rahman',
        email: `p7-dentist-${suffix}@test.local`,
        password: 'Password123!',
        role: 'dentist',
      })
      .expect(201);
    const dentistId = dentistRes.body.id as string;

    await request(app.getHttpServer())
      .post('/v1/users')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: 'Acc Tariq',
        email: `p7-accountant-${suffix}@test.local`,
        password: 'Password123!',
        role: 'accountant',
      })
      .expect(201);

    await request(app.getHttpServer())
      .post('/v1/users')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: 'Rec Sara',
        email: `p7-reception-${suffix}@test.local`,
        password: 'Password123!',
        role: 'receptionist',
      })
      .expect(201);

    const dentistToken = (
      await request(app.getHttpServer())
        .post('/v1/auth/login')
        .send({
          email: `p7-dentist-${suffix}@test.local`,
          password: 'Password123!',
        })
        .expect(200)
    ).body.accessToken as string;

    const accountantToken = (
      await request(app.getHttpServer())
        .post('/v1/auth/login')
        .send({
          email: `p7-accountant-${suffix}@test.local`,
          password: 'Password123!',
        })
        .expect(200)
    ).body.accessToken as string;

    const receptionistToken = (
      await request(app.getHttpServer())
        .post('/v1/auth/login')
        .send({
          email: `p7-reception-${suffix}@test.local`,
          password: 'Password123!',
        })
        .expect(200)
    ).body.accessToken as string;

    // Seed patient + accepted treatment plan + visit + appointments
    const patientRes = await request(app.getHttpServer())
      .post('/v1/patients')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: 'Patient Analytics',
        phone: '+15550007777',
        referralSource: 'doctor_referral',
      })
      .expect(201);
    const patientId = patientRes.body.id as string;

    const planRes = await request(app.getHttpServer())
      .post(`/v1/patients/${patientId}/treatment-plans`)
      .set('Authorization', `Bearer ${dentistToken}`)
      .send({
        title: 'Crown Plan',
        dentistId,
        items: [
          {
            procedureCode: 'D2740',
            procedureName: 'Zirconia Crown',
            qty: 1,
            unitPrice: 50000,
          },
        ],
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/v1/treatment-plans/${planRes.body.id}/accept`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        signedByName: 'Patient Analytics',
        signatureDataUrl:
          'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
      })
      .expect(200);

    // Appointments: 1 completed, 1 no_show
    const start1 = new Date(`${today}T09:00:00.000Z`);
    const end1 = new Date(`${today}T09:30:00.000Z`);
    const appt1 = await request(app.getHttpServer())
      .post('/v1/appointments')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        patientId,
        dentistId,
        title: 'Crown Prep',
        startsAt: start1.toISOString(),
        endsAt: end1.toISOString(),
        durationMin: 30,
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/v1/appointments/${appt1.body.appointment.id}/status`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ status: 'completed' })
      .expect(201);

    const start2 = new Date(`${today}T10:00:00.000Z`);
    const end2 = new Date(`${today}T10:30:00.000Z`);
    const appt2 = await request(app.getHttpServer())
      .post('/v1/appointments')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        patientId,
        dentistId,
        title: 'Follow-up Check',
        startsAt: start2.toISOString(),
        endsAt: end2.toISOString(),
        durationMin: 30,
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/v1/appointments/${appt2.body.appointment.id}/status`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ status: 'no_show' })
      .expect(201);

    // Visit with procedure
    const visitRes = await request(app.getHttpServer())
      .post(`/v1/patients/${patientId}/visits`)
      .set('Authorization', `Bearer ${dentistToken}`)
      .send({
        appointmentId: appt1.body.appointment.id,
        dentistId,
        chiefComplaint: 'Fractured molar',
        procedures: [
          {
            procedureCode: 'D2740',
            procedureName: 'Zirconia Crown',
            qty: 1,
            unitPrice: 50000,
          },
        ],
      })
      .expect(201);

    // Invoice 1 (issued & partially paid 30000 -> balance 20000, current)
    const inv1 = await request(app.getHttpServer())
      .post('/v1/invoices')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        patientId,
        visitId: visitRes.body.id,
        dueDate: today,
        items: [
          {
            procedureCode: 'D2740',
            description: 'Zirconia Crown',
            qty: 1,
            unitPrice: 50000,
          },
        ],
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/v1/invoices/${inv1.body.id}/payments`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        amount: 30000,
        method: 'card',
        idempotencyKey: `p7-pay-${suffix}`,
      })
      .expect(201);

    // Invoice 2 (issued, unpaid 15000, old dueDate -> 90+ days bucket)
    await request(app.getHttpServer())
      .post('/v1/invoices')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        patientId,
        dueDate: '2025-01-15',
        items: [
          {
            procedureCode: 'D0150',
            description: 'Comprehensive Exam',
            qty: 1,
            unitPrice: 15000,
          },
        ],
      })
      .expect(201);

    // Expense 12000 for materials today
    await request(app.getHttpServer())
      .post('/v1/expenses')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        category: 'materials',
        amount: 12000,
        expenseDate: today,
        vendorName: 'Dental Depot',
        description: 'Impression putty',
        paymentMethod: 'cash',
      })
      .expect(201);

    // Low-stock inventory item so notification center triggers an alert
    await request(app.getHttpServer())
      .post('/v1/inventory')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: 'Bonding Agent',
        category: 'materials',
        unit: 'bottle',
        currentQty: 1,
        reorderThreshold: 5,
      })
      .expect(201);

    // RBAC checks
    await request(app.getHttpServer())
      .get('/v1/reports/financial')
      .set('Authorization', `Bearer ${dentistToken}`)
      .expect(403);
    await request(app.getHttpServer())
      .get('/v1/reports/export?dataset=revenue')
      .set('Authorization', `Bearer ${dentistToken}`)
      .expect(403);
    await request(app.getHttpServer())
      .get('/v1/reports/clinical')
      .set('Authorization', `Bearer ${accountantToken}`)
      .expect(403);
    await request(app.getHttpServer())
      .get('/v1/reports/financial')
      .set('Authorization', `Bearer ${receptionistToken}`)
      .expect(403);

    // Financial report verification (accountant)
    const finRes = await request(app.getHttpServer())
      .get('/v1/reports/financial?preset=month')
      .set('Authorization', `Bearer ${accountantToken}`)
      .expect(200);

    expect(finRes.body.kpis.billedTotal).toBe(65000);
    expect(finRes.body.kpis.collectedTotal).toBe(30000);
    expect(finRes.body.kpis.expensesTotal).toBe(12000);
    expect(finRes.body.kpis.netProfit).toBe(18000);
    expect(finRes.body.kpis.outstandingTotal).toBe(35000);
    expect(finRes.body.kpis.overdueTotal).toBe(15000);
    expect(finRes.body.revenueByProcedure.length).toBeGreaterThanOrEqual(2);
    expect(finRes.body.expenseByCategory[0]).toMatchObject({
      category: 'materials',
      amount: 12000,
    });
    expect(
      finRes.body.receivablesAging.buckets.find(
        (b: { bucket: string }) => b.bucket === 'days90Plus',
      ),
    ).toMatchObject({ count: 1, amount: 15000 });
    expect(
      finRes.body.receivablesAging.buckets.find((b: { bucket: string }) => b.bucket === 'current'),
    ).toMatchObject({ count: 1, amount: 20000 });

    // Dentist filter narrows financial report to dentist's invoice
    const finDentistRes = await request(app.getHttpServer())
      .get(`/v1/reports/financial?preset=month&dentistId=${dentistId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(finDentistRes.body.kpis.billedTotal).toBe(50000);
    expect(finDentistRes.body.kpis.collectedTotal).toBe(30000);

    // Clinical report verification (dentist)
    const clinRes = await request(app.getHttpServer())
      .get('/v1/reports/clinical?preset=month')
      .set('Authorization', `Bearer ${dentistToken}`)
      .expect(200);
    expect(clinRes.body.kpis.newPatientsCount).toBe(1);
    expect(clinRes.body.kpis.totalAppointments).toBe(2);
    expect(clinRes.body.kpis.completedAppointments).toBe(1);
    expect(clinRes.body.kpis.noShowAppointments).toBe(1);
    expect(clinRes.body.kpis.noShowRatePct).toBe(50);
    expect(clinRes.body.kpis.treatmentPlansProposed).toBe(1);
    expect(clinRes.body.kpis.treatmentPlansAccepted).toBe(1);
    expect(clinRes.body.kpis.acceptanceRatePct).toBe(100);
    expect(clinRes.body.newPatientsBySource[0]).toMatchObject({
      source: 'doctor_referral',
      count: 1,
    });
    expect(clinRes.body.commonProcedures[0]).toMatchObject({
      procedureCode: 'D2740',
      count: 1,
    });

    // CSV export verification + audit log entry
    const exportRes = await request(app.getHttpServer())
      .get('/v1/reports/export?preset=month&dataset=receivables')
      .set('Authorization', `Bearer ${accountantToken}`)
      .expect(200);
    expect(exportRes.headers['content-type']).toContain('text/csv');
    expect(exportRes.headers['content-disposition']).toContain('receivables');
    expect(exportRes.text).toContain('Patient Analytics');

    const auditRes = await request(app.getHttpServer())
      .get('/v1/audit-logs?entity=report_export')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(auditRes.body.items.length).toBeGreaterThanOrEqual(1);
    expect(auditRes.body.items[0].action).toBe('export');

    // Role-scoped dashboard snapshot & notifications
    const dashDentist = await request(app.getHttpServer())
      .get('/v1/reports/dashboard')
      .set('Authorization', `Bearer ${dentistToken}`)
      .expect(200);
    expect(dashDentist.body.financial).toBeNull();
    expect(dashDentist.body.clinical.monthNewPatients).toBe(1);

    const notifRes = await request(app.getHttpServer())
      .get('/v1/reports/notifications')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(notifRes.body.totalCount).toBeGreaterThanOrEqual(2);
    expect(notifRes.body.items.some((n: { id: string }) => n.id === 'ops-low-stock')).toBe(true);
    expect(notifRes.body.items.some((n: { id: string }) => n.id === 'billing-overdue')).toBe(true);

    // Tenant isolation (RLS): Clinic B reports return 0 across all metrics
    const finBRes = await request(app.getHttpServer())
      .get('/v1/reports/financial?preset=month')
      .set('Authorization', `Bearer ${clinicBToken}`)
      .expect(200);
    expect(finBRes.body.kpis.billedTotal).toBe(0);
    expect(finBRes.body.kpis.collectedTotal).toBe(0);
    expect(finBRes.body.kpis.expensesTotal).toBe(0);
    expect(finBRes.body.receivablesAging.topDebtors).toHaveLength(0);
  });
});
