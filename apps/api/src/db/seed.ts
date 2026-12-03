import { DEFAULT_WORKING_HOURS } from '@dental-crm/shared';
import { and, eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { hashPassword } from '../common/security/password';
import { getEnv } from '../config/env';
import * as schema from './schema';
import { clinics, medicalHistory, medicalHistoryRevisions, patients, users } from './schema';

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
  } finally {
    await pool.end();
  }
}

seed().catch((err: unknown) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
