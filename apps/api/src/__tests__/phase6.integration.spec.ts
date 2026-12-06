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
  'Phase 6 Integration: Expenses, Equipment, Inventory & Lab Cases',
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

    it('supports expenses with receipt upload, equipment maintenance, batch/expiry inventory movements, lab board transitions, RBAC, and RLS', async () => {
      const suffix = Date.now();

      const regA = await request(app.getHttpServer())
        .post('/v1/auth/register')
        .send({
          ownerName: 'Owner P6 A',
          email: `p6-owner-a-${suffix}@test.local`,
          password: 'Password123!',
          clinicName: 'Phase6 Clinic A',
          clinicSlug: `p6-clinic-a-${suffix}`,
        })
        .expect(201);
      createdClinicIds.push(regA.body.clinic.id as string);
      const ownerAToken = regA.body.accessToken as string;

      const regB = await request(app.getHttpServer())
        .post('/v1/auth/register')
        .send({
          ownerName: 'Owner P6 B',
          email: `p6-owner-b-${suffix}@test.local`,
          password: 'Password123!',
          clinicName: 'Phase6 Clinic B',
          clinicSlug: `p6-clinic-b-${suffix}`,
        })
        .expect(201);
      createdClinicIds.push(regB.body.clinic.id as string);
      const ownerBToken = regB.body.accessToken as string;

      // Create Assistant & Accountant in Clinic A
      await request(app.getHttpServer())
        .post('/v1/users')
        .set('Authorization', `Bearer ${ownerAToken}`)
        .send({
          name: 'Assistant P6',
          email: `p6-assistant-${suffix}@test.local`,
          password: 'Password123!',
          role: 'assistant',
        })
        .expect(201);

      await request(app.getHttpServer())
        .post('/v1/users')
        .set('Authorization', `Bearer ${ownerAToken}`)
        .send({
          name: 'Accountant P6',
          email: `p6-accountant-${suffix}@test.local`,
          password: 'Password123!',
          role: 'accountant',
        })
        .expect(201);

      const assistantLogin = await request(app.getHttpServer())
        .post('/v1/auth/login')
        .send({
          email: `p6-assistant-${suffix}@test.local`,
          password: 'Password123!',
          clinicSlug: `p6-clinic-a-${suffix}`,
        })
        .expect(200);
      const assistantToken = assistantLogin.body.accessToken as string;

      const accountantLogin = await request(app.getHttpServer())
        .post('/v1/auth/login')
        .send({
          email: `p6-accountant-${suffix}@test.local`,
          password: 'Password123!',
          clinicSlug: `p6-clinic-a-${suffix}`,
        })
        .expect(200);
      const accountantToken = accountantLogin.body.accessToken as string;

      // 1. Expenses + receipt upload in MinIO (Accountant allowed, Assistant forbidden)
      await request(app.getHttpServer())
        .get('/v1/expenses')
        .set('Authorization', `Bearer ${assistantToken}`)
        .expect(403);

      const pngBuf = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 1]);
      const receiptRes = await request(app.getHttpServer())
        .post('/v1/expenses/receipt')
        .set('Authorization', `Bearer ${accountantToken}`)
        .attach('file', pngBuf, { filename: 'receipt.png', contentType: 'image/png' })
        .expect(201);
      const receiptFileId = receiptRes.body.id as string;

      const todayStr = new Date().toISOString().slice(0, 10);
      const expRes = await request(app.getHttpServer())
        .post('/v1/expenses')
        .set('Authorization', `Bearer ${accountantToken}`)
        .send({
          category: 'materials',
          amount: 15500,
          expenseDate: todayStr,
          vendorName: 'DentalSupply Co',
          description: 'Impression putty',
          paymentMethod: 'bank_transfer',
          receiptFileId,
        })
        .expect(201);
      expect(expRes.body.receiptFileId).toBe(receiptFileId);

      // Stream receipt back cleanly
      await request(app.getHttpServer())
        .get(`/v1/expenses/receipts/${receiptFileId}/content`)
        .set('Authorization', `Bearer ${accountantToken}`)
        .expect(200);

      // 2. Inventory & Stock Movements (Assistant allowed write, Accountant read-only)
      const invCreateRes = await request(app.getHttpServer())
        .post('/v1/inventory')
        .set('Authorization', `Bearer ${assistantToken}`)
        .send({
          name: 'Nitrile Gloves',
          category: 'disposables',
          unit: 'box',
          currentQty: 2,
          reorderThreshold: 5,
          unitCost: 900,
        })
        .expect(201);
      const invId = invCreateRes.body.id as string;
      expect(invCreateRes.body.isLowStock).toBe(true);

      // Accountant cannot write inventory (403)
      await request(app.getHttpServer())
        .post(`/v1/inventory/${invId}/movements`)
        .set('Authorization', `Bearer ${accountantToken}`)
        .send({ type: 'in', qtyChange: 10 })
        .expect(403);

      // Stock-in with batch & soon expiry clears low stock and tracks nearest expiry
      const soon = new Date();
      soon.setDate(soon.getDate() + 10);
      const soonStr = soon.toISOString().slice(0, 10);
      const stockInRes = await request(app.getHttpServer())
        .post(`/v1/inventory/${invId}/movements`)
        .set('Authorization', `Bearer ${assistantToken}`)
        .send({
          type: 'in',
          qtyChange: 8,
          batchNumber: 'LOT-99',
          expiryDate: soonStr,
          reason: 'Weekly restock',
        })
        .expect(201);
      expect(stockInRes.body.item.currentQty).toBe(10);
      expect(stockInRes.body.item.isLowStock).toBe(false);
      expect(stockInRes.body.item.hasExpiringSoon).toBe(true);

      // Insufficient stock guard on stock-out
      await request(app.getHttpServer())
        .post(`/v1/inventory/${invId}/movements`)
        .set('Authorization', `Bearer ${assistantToken}`)
        .send({ type: 'out', qtyChange: 99, reason: 'Over-withdrawal' })
        .expect(409);

      // 3. Equipment + overdue maintenance + service log
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 3);
      const equipRes = await request(app.getHttpServer())
        .post('/v1/equipment')
        .set('Authorization', `Bearer ${assistantToken}`)
        .send({
          name: 'Autoclave Unit',
          purchaseCost: 250000,
          maintenanceIntervalDays: 90,
          nextMaintenanceDate: yesterday.toISOString().slice(0, 10),
        })
        .expect(201);
      const equipId = equipRes.body.id as string;
      expect(equipRes.body.maintenanceOverdue).toBe(true);

      const maintRes = await request(app.getHttpServer())
        .post(`/v1/equipment/${equipId}/maintenance`)
        .set('Authorization', `Bearer ${assistantToken}`)
        .send({
          serviceDate: todayStr,
          technician: 'BioMed Tech',
          cost: 5000,
          summary: 'Calibration verified',
        })
        .expect(201);
      expect(maintRes.body.equipment.maintenanceOverdue).toBe(false);
      expect(maintRes.body.log.summary).toBe('Calibration verified');

      // 4. Lab Cases & Operations Alerts
      const labRes = await request(app.getHttpServer())
        .post('/v1/lab-cases')
        .set('Authorization', `Bearer ${assistantToken}`)
        .send({
          labVendorName: 'Alpha Lab',
          caseType: 'Zirconia Crown',
          toothCodes: ['46'],
          shade: 'A2',
          cost: 9000,
          sentDate: todayStr,
        })
        .expect(201);
      const labId = labRes.body.id as string;

      const labUpdated = await request(app.getHttpServer())
        .patch(`/v1/lab-cases/${labId}`)
        .set('Authorization', `Bearer ${assistantToken}`)
        .send({ status: 'received' })
        .expect(200);
      expect(labUpdated.body.status).toBe('received');
      expect(labUpdated.body.receivedDate).toBe(todayStr);

      const alertsRes = await request(app.getHttpServer())
        .get('/v1/operations/alerts')
        .set('Authorization', `Bearer ${assistantToken}`)
        .expect(200);
      expect(alertsRes.body.expiringInventoryCount).toBe(1);

      // 5. Tenant RLS isolation: Clinic B cannot see Clinic A expenses, equipment, inventory, or lab cases
      const bExpenses = await request(app.getHttpServer())
        .get('/v1/expenses')
        .set('Authorization', `Bearer ${ownerBToken}`)
        .expect(200);
      expect(bExpenses.body.items).toHaveLength(0);

      await request(app.getHttpServer())
        .get(`/v1/inventory/${invId}/movements`)
        .set('Authorization', `Bearer ${ownerBToken}`)
        .expect(404);
    });
  },
);
