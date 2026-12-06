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
  'Phase 5 Integration: Invoices, Payments, Installments & Cash Closing',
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

    it('supports sequential invoicing, price-edit RBAC, idempotent partial payments, reversals, installment allocation, cash closing, and RLS', async () => {
      const suffix = Date.now();

      const regA = await request(app.getHttpServer())
        .post('/v1/auth/register')
        .send({
          ownerName: 'Owner P5 A',
          email: `p5-owner-a-${suffix}@test.local`,
          password: 'Password123!',
          clinicName: 'Phase5 Clinic A',
          clinicSlug: `p5-clinic-a-${suffix}`,
        })
        .expect(201);
      createdClinicIds.push(regA.body.clinic.id as string);
      const ownerAToken = regA.body.accessToken as string;

      const regB = await request(app.getHttpServer())
        .post('/v1/auth/register')
        .send({
          ownerName: 'Owner P5 B',
          email: `p5-owner-b-${suffix}@test.local`,
          password: 'Password123!',
          clinicName: 'Phase5 Clinic B',
          clinicSlug: `p5-clinic-b-${suffix}`,
        })
        .expect(201);
      createdClinicIds.push(regB.body.clinic.id as string);
      const ownerBToken = regB.body.accessToken as string;

      await request(app.getHttpServer())
        .post('/v1/users')
        .set('Authorization', `Bearer ${ownerAToken}`)
        .send({
          name: 'Receptionist P5',
          email: `p5-reception-${suffix}@test.local`,
          password: 'Password123!',
          role: 'receptionist',
        })
        .expect(201);

      const recLogin = await request(app.getHttpServer())
        .post('/v1/auth/login')
        .send({
          email: `p5-reception-${suffix}@test.local`,
          password: 'Password123!',
          clinicSlug: `p5-clinic-a-${suffix}`,
        })
        .expect(200);
      const recToken = recLogin.body.accessToken as string;

      const patientRes = await request(app.getHttpServer())
        .post('/v1/patients')
        .set('Authorization', `Bearer ${recToken}`)
        .send({ name: 'Patient Five', phone: '+8801755555555' })
        .expect(201);
      const patientId = patientRes.body.id as string;

      const procsRes = await request(app.getHttpServer())
        .get('/v1/procedures')
        .set('Authorization', `Bearer ${recToken}`)
        .expect(200);
      const rctProc = procsRes.body.find((p: { code: string }) => p.code === 'D3330');

      // 1. RBAC: Receptionist cannot apply discounts or override catalog unitPrice (billing:edit_prices)
      await request(app.getHttpServer())
        .post('/v1/invoices')
        .set('Authorization', `Bearer ${recToken}`)
        .send({
          patientId,
          items: [
            {
              procedureId: rctProc.id,
              procedureCode: rctProc.code,
              description: rctProc.name,
              qty: 1,
              unitPrice: rctProc.defaultPrice,
              discount: 500,
            },
          ],
        })
        .expect(403);

      // Receptionist CAN create invoice at standard catalog price (draft -> update -> issue)
      const draftInvRes = await request(app.getHttpServer())
        .post('/v1/invoices')
        .set('Authorization', `Bearer ${recToken}`)
        .send({
          patientId,
          issueNow: false,
          dueDate: '2026-12-20',
          items: [
            {
              procedureId: rctProc.id,
              procedureCode: rctProc.code,
              description: rctProc.name,
              toothCode: '46',
              surface: 'ALL',
              qty: 1,
              unitPrice: rctProc.defaultPrice,
              taxRateBp: 0,
            },
          ],
        })
        .expect(201);
      const inv1Id = draftInvRes.body.id as string;
      expect(draftInvRes.body.invoiceNumber).toBe('INV-1001');
      expect(draftInvRes.body.status).toBe('draft');
      expect(draftInvRes.body.total).toBe(rctProc.defaultPrice);

      // Issue draft
      const issuedRes = await request(app.getHttpServer())
        .post(`/v1/invoices/${inv1Id}/issue`)
        .set('Authorization', `Bearer ${recToken}`)
        .expect(201);
      expect(issuedRes.body.status).toBe('issued');

      // Issued invoice cannot be directly edited
      await request(app.getHttpServer())
        .patch(`/v1/invoices/${inv1Id}`)
        .set('Authorization', `Bearer ${ownerAToken}`)
        .send({ notes: 'Mutated after issue' })
        .expect(409);

      // 2. Owner creates custom discounted taxed invoice (INV-1002) -> 10000 with 1000 discount + 5% tax
      // Net before tax = 10000 - 1000 = 9000 -> tax = 450 -> total = 9450
      const inv2Res = await request(app.getHttpServer())
        .post('/v1/invoices')
        .set('Authorization', `Bearer ${ownerAToken}`)
        .send({
          patientId,
          dueDate: '2026-12-30',
          items: [
            {
              description: 'Custom Splint Therapy',
              qty: 1,
              unitPrice: 10000,
              discount: 1000,
              taxRateBp: 500,
            },
          ],
          issueNow: true,
        })
        .expect(201);
      const inv2Id = inv2Res.body.id as string;
      expect(inv2Res.body.invoiceNumber).toBe('INV-1002');
      expect(inv2Res.body.taxTotal).toBe(450);
      expect(inv2Res.body.total).toBe(9450);

      // 3. Create 3-part installment schedule on INV-1002 (9450 / 3 = [3150, 3150, 3150])
      const instRes = await request(app.getHttpServer())
        .post(`/v1/invoices/${inv2Id}/installments`)
        .set('Authorization', `Bearer ${recToken}`)
        .send({
          count: 3,
          firstDueDate: '2026-12-10',
          intervalDays: 30,
        })
        .expect(201);
      expect(instRes.body.installmentPlan.items).toHaveLength(3);

      // 4. Idempotent partial payment of 4000 cash on INV-1002
      const idemKey = `pay-${suffix}-abc12345`;
      const pay1 = await request(app.getHttpServer())
        .post(`/v1/invoices/${inv2Id}/payments`)
        .set('Authorization', `Bearer ${recToken}`)
        .send({
          amount: 4000,
          method: 'cash',
          idempotencyKey: idemKey,
        })
        .expect(201);
      expect(pay1.body.payment.receiptNumber).toBe('RCP-1001');
      expect(pay1.body.invoice.status).toBe('partially_paid');
      expect(pay1.body.invoice.amountPaid).toBe(4000);
      expect(pay1.body.invoice.balanceDue).toBe(5450);
      // First installment (3150) paid, second (3150) partial (850)
      expect(pay1.body.invoice.installmentPlan.items[0].status).toBe('paid');
      expect(pay1.body.invoice.installmentPlan.items[1].status).toBe('partial');
      expect(pay1.body.invoice.installmentPlan.items[1].amountPaid).toBe(850);

      // Retrying exact same idempotencyKey returns existing payment with NO double charge
      const payRetry = await request(app.getHttpServer())
        .post(`/v1/invoices/${inv2Id}/payments`)
        .set('Authorization', `Bearer ${recToken}`)
        .send({
          amount: 4000,
          method: 'cash',
          idempotencyKey: idemKey,
        })
        .expect(201);
      expect(payRetry.body.payment.id).toBe(pay1.body.payment.id);
      expect(payRetry.body.invoice.amountPaid).toBe(4000);

      // Reusing same idempotencyKey with different amount fails with 409 IDEMPOTENCY_CONFLICT
      await request(app.getHttpServer())
        .post(`/v1/invoices/${inv2Id}/payments`)
        .set('Authorization', `Bearer ${recToken}`)
        .send({
          amount: 1000,
          method: 'cash',
          idempotencyKey: idemKey,
        })
        .expect(409);

      // 5. Immutable payment reversal + void RBAC & rules
      const paymentId = pay1.body.payment.id as string;

      // Receptionist cannot reverse or void (billing:void = owner only)
      await request(app.getHttpServer())
        .post(`/v1/payments/${paymentId}/reverse`)
        .set('Authorization', `Bearer ${recToken}`)
        .send({ reason: 'Entered twice', idempotencyKey: `rev-${suffix}-123456` })
        .expect(403);

      await request(app.getHttpServer())
        .post(`/v1/invoices/${inv2Id}/void`)
        .set('Authorization', `Bearer ${recToken}`)
        .send({ reason: 'Cancelled' })
        .expect(403);

      // Cannot void invoice while net paid > 0
      await request(app.getHttpServer())
        .post(`/v1/invoices/${inv2Id}/void`)
        .set('Authorization', `Bearer ${ownerAToken}`)
        .send({ reason: 'Cancelled before reversal' })
        .expect(409);

      // Owner reverses payment -> balance returns to 9450
      const revRes = await request(app.getHttpServer())
        .post(`/v1/payments/${paymentId}/reverse`)
        .set('Authorization', `Bearer ${ownerAToken}`)
        .send({ reason: 'Wrong patient selected', idempotencyKey: `rev-${suffix}-123456` })
        .expect(201);
      expect(revRes.body.reversal.amount).toBe(-4000);
      expect(revRes.body.invoice.amountPaid).toBe(0);
      expect(revRes.body.invoice.balanceDue).toBe(9450);

      // Now owner can void INV-1002
      const voidedRes = await request(app.getHttpServer())
        .post(`/v1/invoices/${inv2Id}/void`)
        .set('Authorization', `Bearer ${ownerAToken}`)
        .send({ reason: 'Patient deferred treatment' })
        .expect(201);
      expect(voidedRes.body.status).toBe('void');

      // 6. Pay INV-1001 in full via card -> verify daily cash closing summary & close
      await request(app.getHttpServer())
        .post(`/v1/invoices/${inv1Id}/payments`)
        .set('Authorization', `Bearer ${recToken}`)
        .send({
          amount: rctProc.defaultPrice,
          method: 'card',
          reference: 'VISA-4242',
          idempotencyKey: `card-${suffix}-123456`,
        })
        .expect(201);

      const todayStr = new Date().toISOString().slice(0, 10);
      const cashSummary = await request(app.getHttpServer())
        .get(`/v1/billing/cash-closing?date=${todayStr}`)
        .set('Authorization', `Bearer ${recToken}`)
        .expect(200);
      expect(cashSummary.body.expectedCash).toBe(0); // +4000 cash & -4000 reversal
      expect(cashSummary.body.cardTotal).toBe(rctProc.defaultPrice);

      const closedRes = await request(app.getHttpServer())
        .post('/v1/billing/cash-closing')
        .set('Authorization', `Bearer ${recToken}`)
        .send({ date: todayStr, countedCash: 500, notes: 'Float extra $5.00' })
        .expect(201);
      expect(closedRes.body.variance).toBe(500);

      // 7. Tenant RLS isolation: Clinic B cannot see Clinic A invoices
      await request(app.getHttpServer())
        .get(`/v1/invoices/${inv1Id}`)
        .set('Authorization', `Bearer ${ownerBToken}`)
        .expect(404);
    });
  },
);
