import { DEFAULT_PROCEDURES, DEFAULT_WORKING_HOURS } from '@dental-crm/shared';
import { and, eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { hashPassword } from '../common/security/password';
import { getEnv } from '../config/env';
import * as schema from './schema';
import {
  appointments,
  chartEntries,
  clinics,
  communicationLogs,
  equipment,
  equipmentMaintenanceLogs,
  expenses,
  installmentItems,
  installmentPlans,
  inventoryItems,
  invoiceItems,
  invoices,
  labCases,
  medicalHistory,
  medicalHistoryRevisions,
  messageTemplates,
  patients,
  payments,
  prescriptions,
  proceduresCatalog,
  recallRules,
  stockMovements,
  treatmentPlanItems,
  treatmentPlans,
  users,
  visitProcedures,
  visits,
} from './schema';

const DEMO_CLINIC_SLUG = 'smilecare';
const DEMO_PASSWORD = 'Password123!';

async function seed(): Promise<void> {
  const env = getEnv();
  const pool = new Pool({ connectionString: env.DATABASE_URL });
  const db = drizzle(pool, { schema });

  try {
    const existing = await db
      .select()
      .from(clinics)
      .where(eq(clinics.slug, DEMO_CLINIC_SLUG))
      .limit(1);

    let clinicId = existing[0]?.id;
    const passwordHash = await hashPassword(DEMO_PASSWORD);

    if (!clinicId) {
      const [created] = await db
        .insert(clinics)
        .values({
          name: 'SmileCare Dental Clinic',
          slug: DEMO_CLINIC_SLUG,
          phone: '+880-1700-000100',
          email: 'hello@smilecare.local',
          address: '42 Lakeview Road, Dhanmondi, Dhaka',
          licenseNumber: 'DC-2026-0042',
          toothNumberingSystem: 'FDI',
          currency: 'USD',
          timezone: 'Asia/Dhaka',
          settings: {
            workingHours: DEFAULT_WORKING_HOURS,
            chairs: [
              { id: 'chair-1', name: 'Chair 1' },
              { id: 'chair-2', name: 'Chair 2' },
            ],
            dateFormat: 'DD/MM/YYYY',
            locale: 'en',
            onboardingCompleted: true,
          },
        })
        .returning({ id: clinics.id });
      clinicId = created?.id;
    }

    if (!clinicId) {
      throw new Error('Failed to create or locate demo clinic');
    }

    const demoUsers = [
      { name: 'Mr. Karim', email: 'owner@smilecare.local', role: 'owner' as const },
      { name: 'Dr. Rahim', email: 'dr.rahim@smilecare.local', role: 'dentist' as const },
      { name: 'Ayesha Begum', email: 'assistant@smilecare.local', role: 'assistant' as const },
      { name: 'Nusrat Jahan', email: 'nusrat@smilecare.local', role: 'receptionist' as const },
      { name: 'Tariq Hasan', email: 'accountant@smilecare.local', role: 'accountant' as const },
    ];

    for (const member of demoUsers) {
      await db
        .insert(users)
        .values({
          clinicId,
          name: member.name,
          email: member.email,
          passwordHash,
          role: member.role,
          isActive: true,
        })
        .onConflictDoNothing({
          target: [users.clinicId, users.email],
        });
    }

    // Assign Dr. Rahim as default dentist for Chair 1 if not already set.
    const [dentist] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, 'dr.rahim@smilecare.local'))
      .limit(1);

    if (dentist) {
      const [clinicRow] = await db.select().from(clinics).where(eq(clinics.id, clinicId)).limit(1);

      if (clinicRow && clinicRow.settings.chairs?.length) {
        const updatedChairs = clinicRow.settings.chairs.map((chair, idx) =>
          idx === 0 && !chair.defaultDentistId ? { ...chair, defaultDentistId: dentist.id } : chair,
        );
        await db
          .update(clinics)
          .set({
            settings: {
              ...clinicRow.settings,
              chairs: updatedChairs,
            },
          })
          .where(eq(clinics.id, clinicId));
      }
    }

    // eslint-disable-next-line no-console
    console.info('Seed completed. Demo clinic slug: smilecare (password: Password123!)');

    // Seed Phase 2 demo patients idempotently
    const demoPatients = [
      {
        chartNumber: 'PT-1001',
        name: 'Ayesha Khan',
        dob: '1991-05-14',
        sex: 'female' as const,
        phone: '+8801711001001',
        email: 'ayesha.khan@example.com',
        address: '14 Green Road, Dhanmondi, Dhaka',
        occupation: 'Architect',
        referralSource: 'friend' as const,
        tags: ['VIP', 'Regular'],
        emergencyContact: { name: 'Tariq Khan', relationship: 'Spouse', phone: '+8801711001999' },
        medical: {
          allergies: ['Penicillin'],
          allergyNotes: 'Develops urticaria with penicillin-class antibiotics.',
          conditions: ['Hypertension'],
          medications: ['Amlodipine 5mg daily'],
          previousDentalHistory: 'Composite filling on tooth 36 in 2024.',
          habits: [],
          physicianConsultRequired: false,
          physicianNotes: null,
          notes: 'Prefers afternoon appointments.',
        },
      },
      {
        chartNumber: 'PT-1002',
        name: 'Tanvir Hossain',
        dob: '1984-11-02',
        sex: 'male' as const,
        phone: '+8801711001002',
        email: 'tanvir.h@example.com',
        address: '88 Banani Block C, Dhaka',
        occupation: 'Software Engineer',
        referralSource: 'walk_in' as const,
        tags: ['Anxious'],
        emergencyContact: {
          name: 'Nadia Hossain',
          relationship: 'Sister',
          phone: '+8801711001888',
        },
        medical: {
          allergies: ['Latex'],
          allergyNotes: 'Use nitrile gloves.',
          conditions: ['Diabetes', 'Heart disease'],
          medications: ['Metformin 500mg BD', 'Aspirin 75mg'],
          previousDentalHistory: 'Root canal on tooth 16 three years ago.',
          habits: ['Bruxism (teeth grinding)'],
          physicianConsultRequired: true,
          physicianNotes: 'Confirm INR / antiplatelet clearance before extraction.',
          notes: null,
        },
      },
      {
        chartNumber: 'PT-1003',
        name: 'Sadia Rahman',
        dob: '2014-08-21',
        sex: 'female' as const,
        phone: '+8801711001003',
        email: null,
        address: '7 Uttara Sector 4, Dhaka',
        occupation: 'Student',
        guardianName: 'Farhana Rahman',
        guardianPhone: '+8801711001003',
        referralSource: 'doctor_referral' as const,
        tags: ['Pediatric', 'Orthodontic'],
        emergencyContact: {
          name: 'Farhana Rahman',
          relationship: 'Mother',
          phone: '+8801711001003',
        },
        medical: null,
      },
    ];

    for (const p of demoPatients) {
      await db
        .insert(patients)
        .values({
          clinicId,
          chartNumber: p.chartNumber,
          name: p.name,
          dob: p.dob,
          sex: p.sex,
          phone: p.phone,
          email: p.email,
          address: p.address,
          occupation: p.occupation,
          guardianName: p.guardianName ?? null,
          guardianPhone: p.guardianPhone ?? null,
          referralSource: p.referralSource,
          tags: p.tags,
          emergencyContact: p.emergencyContact,
          createdBy: dentist?.id ?? null,
        })
        .onConflictDoNothing({
          target: [patients.clinicId, patients.chartNumber],
        });

      if (p.medical) {
        const [patientRow] = await db
          .select({ id: patients.id })
          .from(patients)
          .where(and(eq(patients.clinicId, clinicId), eq(patients.chartNumber, p.chartNumber)))
          .limit(1);

        if (patientRow) {
          const inserted = await db
            .insert(medicalHistory)
            .values({
              clinicId,
              patientId: patientRow.id,
              allergies: p.medical.allergies,
              allergyNotes: p.medical.allergyNotes,
              conditions: p.medical.conditions,
              medications: p.medical.medications,
              previousDentalHistory: p.medical.previousDentalHistory,
              habits: p.medical.habits,
              physicianConsultRequired: p.medical.physicianConsultRequired,
              physicianNotes: p.medical.physicianNotes,
              notes: p.medical.notes,
              updatedBy: dentist?.id ?? null,
            })
            .onConflictDoNothing({
              target: [medicalHistory.clinicId, medicalHistory.patientId],
            })
            .returning({ id: medicalHistory.id });

          if (inserted[0]?.id) {
            await db.insert(medicalHistoryRevisions).values({
              clinicId,
              patientId: patientRow.id,
              medicalHistoryId: inserted[0].id,
              changedFields: ['allergies', 'conditions', 'medications', 'physicianConsultRequired'],
              snapshot: p.medical,
              updatedBy: dentist?.id ?? null,
            });
          }
        }
      }
    }

    // Seed Phase 3 default procedures catalog idempotently
    for (const proc of DEFAULT_PROCEDURES) {
      await db
        .insert(proceduresCatalog)
        .values({
          clinicId,
          code: proc.code,
          name: proc.name,
          category: proc.category,
          description: proc.description ?? null,
          defaultPrice: proc.defaultPrice,
          estMaterialCost: proc.estMaterialCost,
          estDurationMin: proc.estDurationMin,
          isActive: true,
        })
        .onConflictDoNothing({
          target: [proceduresCatalog.clinicId, proceduresCatalog.code],
        });
    }

    // Seed sample chart entries & treatment plan for PT-1001 if empty
    const [ayesha] = await db
      .select({ id: patients.id })
      .from(patients)
      .where(and(eq(patients.clinicId, clinicId), eq(patients.chartNumber, 'PT-1001')))
      .limit(1);

    if (ayesha) {
      const existingEntries = await db
        .select({ id: chartEntries.id })
        .from(chartEntries)
        .where(and(eq(chartEntries.clinicId, clinicId), eq(chartEntries.patientId, ayesha.id)))
        .limit(1);

      if (existingEntries.length === 0) {
        const now = Date.now();
        await db.insert(chartEntries).values([
          {
            clinicId,
            patientId: ayesha.id,
            toothCode: '36',
            surface: 'O',
            entryType: 'treatment',
            code: 'filling',
            label: 'Composite / Filling',
            status: 'completed',
            note: 'Existing occlusal restoration from 2024',
            dentistId: dentist?.id ?? null,
            recordedAt: new Date(now - 30 * 86_400_000),
          },
          {
            clinicId,
            patientId: ayesha.id,
            toothCode: '16',
            surface: 'M',
            entryType: 'condition',
            code: 'caries',
            label: 'Caries (Decay)',
            status: 'existing',
            note: 'Mesial-occlusal carious lesion detected on bitewing',
            dentistId: dentist?.id ?? null,
            recordedAt: new Date(now - 2 * 86_400_000),
          },
          {
            clinicId,
            patientId: ayesha.id,
            toothCode: '46',
            surface: 'ALL',
            entryType: 'treatment',
            code: 'root_canal',
            label: 'Root Canal (RCT)',
            status: 'planned',
            note: 'Symptomatic pulpitis; endodontic therapy planned',
            dentistId: dentist?.id ?? null,
            recordedAt: new Date(now - 86_400_000),
          },
        ]);
      }

      const existingPlans = await db
        .select({ id: treatmentPlans.id })
        .from(treatmentPlans)
        .where(and(eq(treatmentPlans.clinicId, clinicId), eq(treatmentPlans.patientId, ayesha.id)))
        .limit(1);

      if (existingPlans.length === 0) {
        const [plan] = await db
          .insert(treatmentPlans)
          .values({
            clinicId,
            patientId: ayesha.id,
            dentistId: dentist?.id ?? null,
            title: 'Restorative & Endodontic Care Plan',
            optionLabel: 'Option A',
            status: 'presented',
            totalEstimate: 92000,
            discountTotal: 0,
            notes: 'Phase 1 addresses symptomatic tooth 46 before restorative crown.',
            presentedAt: new Date(),
            createdBy: dentist?.id ?? null,
          })
          .returning({ id: treatmentPlans.id });

        if (plan) {
          await db.insert(treatmentPlanItems).values([
            {
              clinicId,
              planId: plan.id,
              procedureCode: 'D3330',
              procedureName: 'Root Canal Therapy — Molar',
              toothCode: '46',
              surface: 'ALL',
              phaseNo: 1,
              phaseTitle: 'Phase 1: Urgent / Endodontic',
              sortOrder: 0,
              qty: 1,
              unitPrice: 35000,
              discount: 0,
              lineTotal: 35000,
              status: 'planned',
            },
            {
              clinicId,
              planId: plan.id,
              procedureCode: 'D2392',
              procedureName: 'Composite Resin Filling (2+ surfaces)',
              toothCode: '16',
              surface: 'M',
              phaseNo: 2,
              phaseTitle: 'Phase 2: Restorative',
              sortOrder: 1,
              qty: 1,
              unitPrice: 12000,
              discount: 0,
              lineTotal: 12000,
              status: 'planned',
            },
            {
              clinicId,
              planId: plan.id,
              procedureCode: 'D2740',
              procedureName: 'All-Ceramic / Zirconia Crown',
              toothCode: '46',
              surface: 'ALL',
              phaseNo: 2,
              phaseTitle: 'Phase 2: Restorative',
              sortOrder: 2,
              qty: 1,
              unitPrice: 45000,
              discount: 0,
              lineTotal: 45000,
              status: 'planned',
            },
          ]);
        }
      }
    }

    // Seed Phase 4 demo appointments & historical visit idempotently
    const [assistantUser] = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.clinicId, clinicId), eq(users.email, 'assistant@smilecare.local')))
      .limit(1);

    const [tanvir] = await db
      .select({ id: patients.id })
      .from(patients)
      .where(and(eq(patients.clinicId, clinicId), eq(patients.chartNumber, 'PT-1002')))
      .limit(1);

    const [sadia] = await db
      .select({ id: patients.id })
      .from(patients)
      .where(and(eq(patients.clinicId, clinicId), eq(patients.chartNumber, 'PT-1003')))
      .limit(1);

    const existingAppts = await db
      .select({ id: appointments.id })
      .from(appointments)
      .where(eq(appointments.clinicId, clinicId))
      .limit(1);

    const [fillingProc] = await db
      .select({ id: proceduresCatalog.id })
      .from(proceduresCatalog)
      .where(and(eq(proceduresCatalog.clinicId, clinicId), eq(proceduresCatalog.code, 'D2392')))
      .limit(1);

    const [rctProc] = await db
      .select({ id: proceduresCatalog.id })
      .from(proceduresCatalog)
      .where(and(eq(proceduresCatalog.clinicId, clinicId), eq(proceduresCatalog.code, 'D3330')))
      .limit(1);

    if (existingAppts.length === 0 && ayesha) {
      const todayAt = (hour: number, min = 0, dayOffset = 0): Date => {
        const d = new Date();
        d.setHours(hour, min, 0, 0);
        if (dayOffset !== 0) d.setDate(d.getDate() + dayOffset);
        return d;
      };

      await db.insert(appointments).values([
        {
          clinicId,
          patientId: ayesha.id,
          dentistId: dentist?.id ?? null,
          chairId: 'chair-1',
          appointmentType: 'regular',
          title: 'Tooth 46 Endodontic Assessment',
          procedureId: rctProc?.id ?? null,
          startsAt: todayAt(9, 30),
          endsAt: todayAt(10, 30),
          durationMin: 60,
          bufferAfterMin: 10,
          status: 'arrived',
          arrivedAt: todayAt(9, 20),
          notes: 'Checked in at reception; prefers clear step-by-step explanation.',
          createdBy: dentist?.id ?? null,
        },
        ...(tanvir
          ? [
              {
                clinicId,
                patientId: tanvir.id,
                dentistId: dentist?.id ?? null,
                chairId: 'chair-2',
                appointmentType: 'regular' as const,
                title: 'Latex-free Composite Restoration',
                procedureId: fillingProc?.id ?? null,
                startsAt: todayAt(10, 45),
                endsAt: todayAt(11, 30),
                durationMin: 45,
                bufferAfterMin: 5,
                status: 'in_treatment' as const,
                arrivedAt: todayAt(10, 38),
                seatedAt: todayAt(10, 45),
                notes: 'Prepare nitrile gloves; physician consult verified.',
                createdBy: dentist?.id ?? null,
              },
            ]
          : []),
        ...(sadia
          ? [
              {
                clinicId,
                patientId: sadia.id,
                dentistId: dentist?.id ?? null,
                chairId: 'chair-1',
                appointmentType: 'follow_up' as const,
                title: 'Pediatric Recall Check-up',
                startsAt: todayAt(14, 0),
                endsAt: todayAt(14, 30),
                durationMin: 30,
                bufferAfterMin: 0,
                status: 'confirmed' as const,
                notes: 'Confirmed by guardian.',
                createdBy: dentist?.id ?? null,
              },
            ]
          : []),
        {
          clinicId,
          patientId: null,
          dentistId: dentist?.id ?? null,
          chairId: 'chair-1',
          appointmentType: 'blocked',
          title: 'Lunch & Sterilization Break',
          startsAt: todayAt(13, 0),
          endsAt: todayAt(14, 0),
          durationMin: 60,
          bufferAfterMin: 0,
          status: 'booked',
          createdBy: dentist?.id ?? null,
        },
      ]);

      const existingVisits = await db
        .select({ id: visits.id })
        .from(visits)
        .where(and(eq(visits.clinicId, clinicId), eq(visits.patientId, ayesha.id)))
        .limit(1);

      if (existingVisits.length === 0) {
        const pastDate = todayAt(11, 0, -30);
        const [pastVisit] = await db
          .insert(visits)
          .values({
            clinicId,
            patientId: ayesha.id,
            dentistId: dentist?.id ?? null,
            assistantId: assistantUser?.id ?? null,
            visitDate: pastDate,
            chiefComplaint: 'Mild cold sensitivity on lower left molar.',
            examFindings: 'Occlusal caries on tooth 36; normal periapical response.',
            diagnosis: 'Primary occlusal caries (Tooth 36).',
            treatmentSummary: 'Completed occlusal composite resin restoration on Tooth 36.',
            clinicalNotes:
              'Rubber dam isolation. Selective enamel etch, universal bond, nanofilled composite A2.',
            vitals: { bp: '118/76', pulse: 74, tempC: 36.7 },
            anesthesia: { type: 'lidocaine_2_epi', dose: '1.8 mL', site: 'Left IANB' },
            postOpInstructions: 'Avoid chewing hard foods until numbness wears off.',
            followUpDate: null,
            finalizedAt: pastDate,
            finalizedBy: dentist?.id ?? null,
            createdBy: dentist?.id ?? null,
          })
          .returning({ id: visits.id });

        if (pastVisit) {
          await db.insert(visitProcedures).values({
            clinicId,
            visitId: pastVisit.id,
            procedureId: fillingProc?.id ?? null,
            procedureCode: 'D2392',
            procedureName: 'Composite Resin Filling (2+ surfaces)',
            toothCode: '36',
            surface: 'O',
            qty: 1,
            unitPrice: 12000,
            discount: 0,
            lineTotal: 12000,
          });
        }
      }
    }

    // Seed Phase 5 demo invoices, payment, and installment plan idempotently
    if (ayesha) {
      const existingInvoices = await db
        .select({ id: invoices.id })
        .from(invoices)
        .where(eq(invoices.clinicId, clinicId))
        .limit(1);

      if (existingInvoices.length === 0) {
        const todayYmd = new Date().toISOString().slice(0, 10);
        const nextMonth = new Date();
        nextMonth.setDate(nextMonth.getDate() + 30);
        const nextMonthYmd = nextMonth.toISOString().slice(0, 10);

        const [ownerRow] = await db
          .select({ id: users.id })
          .from(users)
          .where(and(eq(users.clinicId, clinicId), eq(users.email, 'owner@smilecare.local')))
          .limit(1);

        const [inv1] = await db
          .insert(invoices)
          .values({
            clinicId,
            patientId: ayesha.id,
            invoiceNumber: 'INV-1001',
            status: 'partially_paid',
            currency: 'USD',
            subtotal: 35000,
            discountTotal: 0,
            taxTotal: 0,
            total: 35000,
            amountPaid: 17500,
            balanceDue: 17500,
            dueDate: nextMonthYmd,
            issuedAt: new Date(),
            notes:
              'Phase 1 Root Canal Therapy deposit paid; remaining split across 2 installments.',
            createdBy: ownerRow?.id ?? null,
          })
          .returning({ id: invoices.id });

        if (inv1) {
          await db.insert(invoiceItems).values({
            clinicId,
            invoiceId: inv1.id,
            procedureId: rctProc?.id ?? null,
            procedureCode: 'D3330',
            description: 'Root Canal Therapy — Molar (Tooth 46)',
            toothCode: '46',
            surface: 'ALL',
            qty: 1,
            unitPrice: 35000,
            discount: 0,
            taxRateBp: 0,
            taxAmount: 0,
            lineTotal: 35000,
            sortOrder: 0,
          });

          await db.insert(payments).values({
            clinicId,
            invoiceId: inv1.id,
            patientId: ayesha.id,
            receiptNumber: 'RCP-1001',
            kind: 'payment',
            amount: 17500,
            method: 'cash',
            reference: 'Front desk deposit',
            idempotencyKey: 'seed-rcp-1001-ayesha',
            paidAt: new Date(),
            recordedBy: ownerRow?.id ?? null,
          });

          const [planRow] = await db
            .insert(installmentPlans)
            .values({
              clinicId,
              invoiceId: inv1.id,
              patientId: ayesha.id,
              totalAmount: 35000,
              installmentCount: 2,
              notes: '50% at start, 50% on obturation completion',
              createdBy: ownerRow?.id ?? null,
            })
            .returning({ id: installmentPlans.id });

          if (planRow) {
            await db.insert(installmentItems).values([
              {
                clinicId,
                planId: planRow.id,
                sequenceNo: 1,
                dueDate: todayYmd,
                amountDue: 17500,
                amountPaid: 17500,
                status: 'paid',
                paidAt: new Date(),
              },
              {
                clinicId,
                planId: planRow.id,
                sequenceNo: 2,
                dueDate: nextMonthYmd,
                amountDue: 17500,
                amountPaid: 0,
                status: 'pending',
              },
            ]);
          }
        }

        if (tanvir) {
          const [inv2] = await db
            .insert(invoices)
            .values({
              clinicId,
              patientId: tanvir.id,
              invoiceNumber: 'INV-1002',
              status: 'issued',
              currency: 'USD',
              subtotal: 12000,
              discountTotal: 0,
              taxTotal: 0,
              total: 12000,
              amountPaid: 0,
              balanceDue: 12000,
              dueDate: todayYmd,
              issuedAt: new Date(),
              notes: 'Latex-free composite filling session.',
              createdBy: ownerRow?.id ?? null,
            })
            .returning({ id: invoices.id });

          if (inv2) {
            await db.insert(invoiceItems).values({
              clinicId,
              invoiceId: inv2.id,
              procedureId: fillingProc?.id ?? null,
              procedureCode: 'D2392',
              description: 'Composite Resin Filling (2+ surfaces)',
              toothCode: '16',
              surface: 'M',
              qty: 1,
              unitPrice: 12000,
              discount: 0,
              taxRateBp: 0,
              taxAmount: 0,
              lineTotal: 12000,
              sortOrder: 0,
            });
          }
        }
      }
    }

    // Seed Phase 6 demo expenses, equipment, inventory & lab cases idempotently
    const [ownerForOps] = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.clinicId, clinicId), eq(users.email, 'owner@smilecare.local')))
      .limit(1);

    const existingExpenses = await db
      .select({ id: expenses.id })
      .from(expenses)
      .where(eq(expenses.clinicId, clinicId))
      .limit(1);

    if (existingExpenses.length === 0) {
      const todayYmd = new Date().toISOString().slice(0, 10);
      await db.insert(expenses).values([
        {
          clinicId,
          category: 'rent',
          amount: 180000,
          expenseDate: todayYmd,
          vendorName: 'Dhanmondi Medical Plaza',
          description: 'Monthly clinic suite rent',
          paymentMethod: 'bank_transfer',
          recurrence: 'monthly',
          recordedBy: ownerForOps?.id ?? null,
        },
        {
          clinicId,
          category: 'materials',
          amount: 24500,
          expenseDate: todayYmd,
          vendorName: 'MedDent Supplies Ltd',
          description: 'Composite syringes, bond & barrier consumables',
          paymentMethod: 'card',
          recurrence: 'none',
          recordedBy: ownerForOps?.id ?? null,
        },
        {
          clinicId,
          category: 'lab_fees',
          amount: 9500,
          expenseDate: todayYmd,
          vendorName: 'Precision Ceramic Lab',
          description: 'Zirconia crown fabrication fee',
          paymentMethod: 'bank_transfer',
          recurrence: 'none',
          recordedBy: ownerForOps?.id ?? null,
        },
      ]);
    }

    const existingEquipment = await db
      .select({ id: equipment.id })
      .from(equipment)
      .where(eq(equipment.clinicId, clinicId))
      .limit(1);

    if (existingEquipment.length === 0) {
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 5);
      const nextHalfYear = new Date();
      nextHalfYear.setDate(nextHalfYear.getDate() + 180);
      const warrantyFuture = new Date();
      warrantyFuture.setFullYear(warrantyFuture.getFullYear() + 2);

      const [autoclave] = await db
        .insert(equipment)
        .values({
          clinicId,
          name: 'Class-B Autoclave Sterilizer 23L',
          model: 'Melag Vacuklav 43B+',
          serialNumber: 'MLG-2025-8841',
          supplier: 'BioMed Dental Systems',
          purchaseDate: '2025-01-15',
          purchaseCost: 420000,
          warrantyExpiry: warrantyFuture.toISOString().slice(0, 10),
          maintenanceIntervalDays: 90,
          nextMaintenanceDate: yesterday.toISOString().slice(0, 10),
          status: 'maintenance_due',
          notes: 'Quarterly spore test and door gasket check.',
        })
        .returning({ id: equipment.id });

      if (autoclave) {
        await db.insert(equipmentMaintenanceLogs).values({
          clinicId,
          equipmentId: autoclave.id,
          serviceDate: '2026-08-15',
          technician: 'Eng. Rafiq (BioMed)',
          cost: 8500,
          summary: 'Replaced silicone door seal and passed Bowie-Dick steam test.',
          recordedBy: ownerForOps?.id ?? null,
        });
      }

      await db.insert(equipment).values({
        clinicId,
        name: 'Oil-Free Dental Compressor',
        model: 'Cattani AC200',
        serialNumber: 'CAT-2025-1190',
        supplier: 'BioMed Dental Systems',
        chairId: 'chair-1',
        purchaseDate: '2025-03-01',
        purchaseCost: 260000,
        warrantyExpiry: warrantyFuture.toISOString().slice(0, 10),
        maintenanceIntervalDays: 180,
        nextMaintenanceDate: nextHalfYear.toISOString().slice(0, 10),
        status: 'active',
        notes: 'Serves Chair 1 and Chair 2.',
      });
    }

    const existingInventory = await db
      .select({ id: inventoryItems.id })
      .from(inventoryItems)
      .where(eq(inventoryItems.clinicId, clinicId))
      .limit(1);

    if (existingInventory.length === 0) {
      const soonExpiry = new Date();
      soonExpiry.setDate(soonExpiry.getDate() + 20);
      const farExpiry = new Date();
      farExpiry.setFullYear(farExpiry.getFullYear() + 1);

      const seededItems = await db
        .insert(inventoryItems)
        .values([
          {
            clinicId,
            sku: 'GLV-NIT-M',
            name: 'Nitrile Exam Gloves (Medium, Box/100)',
            category: 'disposables',
            unit: 'box',
            currentQty: 3,
            reorderThreshold: 10,
            unitCost: 850,
            supplier: 'MedDent Supplies Ltd',
            notes: 'Low stock alert — use for latex-sensitive patients.',
          },
          {
            clinicId,
            sku: 'ANE-LIDO-2',
            name: 'Lidocaine 2% w/ Epi 1:100k (Box/50)',
            category: 'anesthetics',
            unit: 'box',
            currentQty: 14,
            reorderThreshold: 5,
            unitCost: 2800,
            supplier: 'MedDent Supplies Ltd',
          },
          {
            clinicId,
            sku: 'COMP-A2',
            name: 'Nanohybrid Composite Syringe A2',
            category: 'composites',
            unit: 'syringe',
            currentQty: 8,
            reorderThreshold: 4,
            unitCost: 3400,
            supplier: 'MedDent Supplies Ltd',
          },
        ])
        .returning({
          id: inventoryItems.id,
          name: inventoryItems.name,
          currentQty: inventoryItems.currentQty,
          unitCost: inventoryItems.unitCost,
        });

      for (const item of seededItems) {
        const isAnesthetic = item.name.includes('Lidocaine');
        await db.insert(stockMovements).values({
          clinicId,
          itemId: item.id,
          type: 'in',
          qtyChange: item.currentQty,
          balanceAfter: item.currentQty,
          batchNumber: isAnesthetic ? 'LOT-26A' : 'LOT-101',
          expiryDate: isAnesthetic
            ? soonExpiry.toISOString().slice(0, 10)
            : farExpiry.toISOString().slice(0, 10),
          unitCost: item.unitCost,
          reason: 'Opening clinic inventory',
          recordedBy: ownerForOps?.id ?? null,
        });
      }
    }

    const existingLab = await db
      .select({ id: labCases.id })
      .from(labCases)
      .where(eq(labCases.clinicId, clinicId))
      .limit(1);

    if (existingLab.length === 0 && ayesha) {
      const sentYmd = new Date().toISOString().slice(0, 10);
      const dueFuture = new Date();
      dueFuture.setDate(dueFuture.getDate() + 5);

      await db.insert(labCases).values([
        {
          clinicId,
          patientId: ayesha.id,
          labVendorName: 'Precision Ceramic Lab',
          caseType: 'Monolithic Zirconia Crown',
          toothCodes: ['46'],
          shade: 'A2',
          instructions: 'Check occlusal clearance on distal marginal ridge.',
          cost: 9500,
          status: 'in_progress',
          sentDate: sentYmd,
          dueDate: dueFuture.toISOString().slice(0, 10),
          createdBy: ownerForOps?.id ?? null,
        },
        ...(tanvir
          ? [
              {
                clinicId,
                patientId: tanvir.id,
                labVendorName: 'SmileCraft Ortho Lab',
                caseType: 'Hard/Soft Bruxism Night Guard',
                toothCodes: [],
                shade: 'Clear',
                instructions: 'Maxillary full-coverage appliance.',
                cost: 6500,
                status: 'received' as const,
                sentDate: sentYmd,
                dueDate: sentYmd,
                receivedDate: sentYmd,
                createdBy: ownerForOps?.id ?? null,
              },
            ]
          : []),
      ]);
    }

    // Seed Phase 8 templates, recall rules & communication logs idempotently
    const existingTemplates = await db
      .select({ id: messageTemplates.id })
      .from(messageTemplates)
      .where(eq(messageTemplates.clinicId, clinicId))
      .limit(1);

    if (existingTemplates.length === 0) {
      await db.insert(messageTemplates).values([
        {
          clinicId,
          name: '24h Appointment Reminder',
          channel: 'sms',
          category: 'appointment_reminder',
          body: 'Hi {{patientName}}, reminder from {{clinicName}} for your dental visit tomorrow. Reply or use the Patient Portal to confirm or reschedule.',
        },
        {
          clinicId,
          name: '6-Month Hygiene Recall',
          channel: 'email',
          category: 'recall',
          subject: 'Time for your 6-month dental checkup at {{clinicName}}',
          body: 'Hello {{patientName}}, it has been 6 months since your last cleaning. Book your hygiene visit easily via our Patient Portal.',
        },
        {
          clinicId,
          name: 'Installment / Balance Reminder',
          channel: 'whatsapp',
          category: 'payment_due',
          body: 'Hello {{patientName}}, this is a friendly reminder from {{clinicName}} regarding your upcoming balance/installment due date.',
        },
      ]);
    }

    const existingRecalls = await db
      .select({ id: recallRules.id })
      .from(recallRules)
      .where(eq(recallRules.clinicId, clinicId))
      .limit(1);

    if (existingRecalls.length === 0 && ayesha) {
      const overdueDate = new Date();
      overdueDate.setDate(overdueDate.getDate() - 10);
      const upcomingDate = new Date();
      upcomingDate.setDate(upcomingDate.getDate() + 14);

      await db.insert(recallRules).values([
        {
          clinicId,
          patientId: ayesha.id,
          title: '6-Month Hygiene & Scaling',
          intervalMonths: 6,
          dueDate: overdueDate.toISOString().slice(0, 10),
          status: 'pending',
          notes: 'Overdue routine cleaning recall.',
          createdBy: ownerForOps?.id ?? null,
        },
        ...(sadia
          ? [
              {
                clinicId,
                patientId: sadia.id,
                title: 'Orthodontic Retainer Check',
                intervalMonths: 3,
                dueDate: upcomingDate.toISOString().slice(0, 10),
                status: 'reminded' as const,
                lastRemindedAt: new Date(),
                notes: 'Reminder sent via portal.',
                createdBy: ownerForOps?.id ?? null,
              },
            ]
          : []),
      ]);
    }

    const existingComms = await db
      .select({ id: communicationLogs.id })
      .from(communicationLogs)
      .where(eq(communicationLogs.clinicId, clinicId))
      .limit(1);

    if (existingComms.length === 0 && ayesha) {
      await db.insert(communicationLogs).values([
        {
          clinicId,
          patientId: ayesha.id,
          channel: 'sms',
          direction: 'outbound',
          category: 'appointment_reminder',
          recipient: '+8801711000001',
          body: 'Hi Aysha Khan, reminder for your appointment at SmileCare Dental Clinic.',
          status: 'sent',
          sentByUserId: ownerForOps?.id ?? null,
        },
        ...(sadia
          ? [
              {
                clinicId,
                patientId: sadia.id,
                channel: 'email' as const,
                direction: 'inbound' as const,
                category: 'portal_reply' as const,
                recipient: 'sadia@example.com',
                subject: 'Question before visit',
                body: 'Can I arrive 10 minutes early to complete my consent form?',
                status: 'delivered' as const,
              },
            ]
          : []),
      ]);
    }

    // Seed Phase 9 demo prescription idempotently
    const existingRx = await db
      .select({ id: prescriptions.id })
      .from(prescriptions)
      .where(eq(prescriptions.clinicId, clinicId))
      .limit(1);

    if (existingRx.length === 0 && ayesha) {
      await db.insert(prescriptions).values({
        clinicId,
        patientId: ayesha.id,
        dentistId: dentist?.id ?? ownerForOps?.id ?? null,
        rxNumber: 'RX-1001',
        diagnosis: 'Acute pulpitis on tooth 46 (Penicillin-free regimen)',
        items: [
          {
            drugName: 'Azithromycin 500mg Tablet',
            dosage: '500 mg (1 tablet)',
            frequency: 'Once daily (OD)',
            duration: '3 days',
            instructions: 'Safe macrolide alternative for penicillin allergy.',
          },
          {
            drugName: 'Paracetamol (Acetaminophen) 500mg Tablet',
            dosage: '500 mg (1 tablet)',
            frequency: 'Every 6–8 hours as needed',
            duration: '3 days',
            instructions: 'Take after meals for discomfort.',
          },
        ],
        allergyWarnings: [],
        notes: 'Avoid penicillin-class antibiotics due to documented penicillin allergy.',
        createdBy: dentist?.id ?? ownerForOps?.id ?? null,
      });
    }
  } finally {
    await pool.end();
  }
}

seed().catch((err: unknown) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
