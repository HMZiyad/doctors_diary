import { z } from 'zod';

export const DRUG_ALLERGEN_CLASSES = [
  'penicillin',
  'cephalosporin',
  'macrolide',
  'nitroimidazole',
  'lincosamide',
  'nsaid',
  'acetaminophen',
  'local_anesthetic',
  'antiseptic',
  'fluoride',
] as const;
export type DrugAllergenClass = (typeof DRUG_ALLERGEN_CLASSES)[number];

export interface DentalMedicationCatalogItem {
  drugName: string;
  defaultDosage: string;
  defaultFrequency: string;
  defaultDuration: string;
  defaultInstructions: string;
  allergenClass: DrugAllergenClass;
  keywords: readonly string[];
}

export const DENTAL_MEDICATION_CATALOG: readonly DentalMedicationCatalogItem[] = [
  {
    drugName: 'Amoxicillin 500mg Capsule',
    defaultDosage: '500 mg (1 capsule)',
    defaultFrequency: 'Every 8 hours (TID)',
    defaultDuration: '5 days',
    defaultInstructions: 'Complete full course after meals.',
    allergenClass: 'penicillin',
    keywords: ['penicillin', 'amoxicillin', 'ampicillin', 'beta-lactam'],
  },
  {
    drugName: 'Amoxicillin + Clavulanate 625mg Tablet',
    defaultDosage: '625 mg (1 tablet)',
    defaultFrequency: 'Every 12 hours (BID)',
    defaultDuration: '5 days',
    defaultInstructions: 'Take at the start of a meal.',
    allergenClass: 'penicillin',
    keywords: ['penicillin', 'amoxicillin', 'augmentin', 'clavulanate', 'beta-lactam'],
  },
  {
    drugName: 'Metronidazole 400mg Tablet',
    defaultDosage: '400 mg (1 tablet)',
    defaultFrequency: 'Every 8 hours (TID)',
    defaultDuration: '5 days',
    defaultInstructions: 'Avoid alcohol during therapy and for 48 hours after.',
    allergenClass: 'nitroimidazole',
    keywords: ['metronidazole', 'flagyl'],
  },
  {
    drugName: 'Clindamycin 300mg Capsule',
    defaultDosage: '300 mg (1 capsule)',
    defaultFrequency: 'Every 8 hours (TID)',
    defaultDuration: '5 days',
    defaultInstructions: 'Take with a full glass of water.',
    allergenClass: 'lincosamide',
    keywords: ['clindamycin'],
  },
  {
    drugName: 'Azithromycin 500mg Tablet',
    defaultDosage: '500 mg (1 tablet)',
    defaultFrequency: 'Once daily (OD)',
    defaultDuration: '3 days',
    defaultInstructions: 'Safe alternative for penicillin-allergic patients.',
    allergenClass: 'macrolide',
    keywords: ['azithromycin', 'macrolide', 'erythromycin'],
  },
  {
    drugName: 'Ibuprofen 400mg Tablet',
    defaultDosage: '400 mg (1 tablet)',
    defaultFrequency: 'Every 8 hours as needed for pain',
    defaultDuration: '3–5 days',
    defaultInstructions: 'Take after food; avoid if stomach ulcer or NSAID sensitivity.',
    allergenClass: 'nsaid',
    keywords: ['nsaid', 'ibuprofen', 'aspirin', 'naproxen', 'diclofenac'],
  },
  {
    drugName: 'Paracetamol (Acetaminophen) 500mg Tablet',
    defaultDosage: '500–1000 mg (1–2 tablets)',
    defaultFrequency: 'Every 6–8 hours as needed',
    defaultDuration: '3–5 days',
    defaultInstructions: 'Do not exceed 4,000 mg in 24 hours.',
    allergenClass: 'acetaminophen',
    keywords: ['paracetamol', 'acetaminophen'],
  },
  {
    drugName: 'Ketorolac 10mg Tablet',
    defaultDosage: '10 mg (1 tablet)',
    defaultFrequency: 'Every 6 hours as needed for severe pain',
    defaultDuration: '3 days max',
    defaultInstructions: 'Short-term acute post-op pain relief only; take with food.',
    allergenClass: 'nsaid',
    keywords: ['nsaid', 'ketorolac', 'aspirin'],
  },
  {
    drugName: 'Chlorhexidine Gluconate 0.12% Oral Rinse',
    defaultDosage: '15 mL',
    defaultFrequency: 'Rinse 30 seconds twice daily',
    defaultDuration: '7 days',
    defaultInstructions: 'Do not swallow. Wait 30 minutes after brushing.',
    allergenClass: 'antiseptic',
    keywords: ['chlorhexidine'],
  },
];

export interface PrescriptionTemplateItem {
  id: string;
  label: string;
  diagnosis: string;
  notes: string;
  items: Array<{
    drugName: string;
    dosage: string;
    frequency: string;
    duration: string;
    instructions: string;
  }>;
}

export const PRESCRIPTION_TEMPLATES: readonly PrescriptionTemplateItem[] = [
  {
    id: 'post_extraction',
    label: 'Post-Extraction Care',
    diagnosis: 'Post-extraction socket healing',
    notes:
      'Bite firmly on gauze for 30 minutes. Soft cool diet today; no straw or smoking for 48 hours.',
    items: [
      {
        drugName: 'Ibuprofen 400mg Tablet',
        dosage: '400 mg (1 tablet)',
        frequency: 'Every 8 hours as needed for pain',
        duration: '3–5 days',
        instructions: 'Take after food.',
      },
      {
        drugName: 'Chlorhexidine Gluconate 0.12% Oral Rinse',
        dosage: '15 mL',
        frequency: 'Gentle rinse twice daily starting tomorrow',
        duration: '7 days',
        instructions: 'Do not swish vigorously on day 1.',
      },
    ],
  },
  {
    id: 'acute_endodontic',
    label: 'Endodontic / Odontogenic Infection',
    diagnosis: 'Acute apical periodontitis / abscess',
    notes: 'Return promptly if facial swelling worsens or fever develops.',
    items: [
      {
        drugName: 'Amoxicillin 500mg Capsule',
        dosage: '500 mg (1 capsule)',
        frequency: 'Every 8 hours (TID)',
        duration: '5 days',
        instructions: 'Complete full course after meals.',
      },
      {
        drugName: 'Metronidazole 400mg Tablet',
        dosage: '400 mg (1 tablet)',
        frequency: 'Every 8 hours (TID)',
        duration: '5 days',
        instructions: 'Avoid alcohol during therapy.',
      },
      {
        drugName: 'Paracetamol (Acetaminophen) 500mg Tablet',
        dosage: '500 mg (1 tablet)',
        frequency: 'Every 6–8 hours as needed',
        duration: '3 days',
        instructions: 'For fever or discomfort.',
      },
    ],
  },
  {
    id: 'penicillin_free_infection',
    label: 'Penicillin-Safe Infection Regimen',
    diagnosis: 'Dental infection (Penicillin-allergic patient)',
    notes: 'Penicillin-free macrolide regimen.',
    items: [
      {
        drugName: 'Azithromycin 500mg Tablet',
        dosage: '500 mg (1 tablet)',
        frequency: 'Once daily (OD)',
        duration: '3 days',
        instructions: 'Take at the same time each day.',
      },
      {
        drugName: 'Paracetamol (Acetaminophen) 500mg Tablet',
        dosage: '500 mg (1 tablet)',
        frequency: 'Every 6–8 hours as needed',
        duration: '3 days',
        instructions: 'For pain relief.',
      },
    ],
  },
  {
    id: 'periodontal_rinse',
    label: 'Post-Scaling / Gingivitis',
    diagnosis: 'Plaque-induced gingivitis / post-SRP',
    notes: 'Use soft-bristle brush twice daily and interdental cleaning.',
    items: [
      {
        drugName: 'Chlorhexidine Gluconate 0.12% Oral Rinse',
        dosage: '15 mL',
        frequency: 'Rinse 30 seconds twice daily',
        duration: '7 days',
        instructions: 'Do not swallow.',
      },
    ],
  },
];

export const prescriptionItemSchema = z.object({
  drugName: z.string().trim().min(2, 'Medication name is required').max(180),
  dosage: z.string().trim().min(1, 'Dosage is required').max(100),
  frequency: z.string().trim().min(1, 'Frequency is required').max(120),
  duration: z.string().trim().min(1, 'Duration is required').max(80),
  instructions: z.string().trim().max(400).optional().default(''),
});

export type PrescriptionItemInput = z.infer<typeof prescriptionItemSchema>;

export const createPrescriptionSchema = z.object({
  visitId: z.string().uuid().nullable().optional(),
  diagnosis: z.string().trim().max(300).nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
  items: z.array(prescriptionItemSchema).min(1, 'Add at least one medication').max(20),
});

export type CreatePrescriptionInput = z.infer<typeof createPrescriptionSchema>;

export interface PrescriptionRecord {
  id: string;
  clinicId: string;
  patientId: string;
  visitId: string | null;
  dentistId: string | null;
  dentistName: string | null;
  rxNumber: string;
  diagnosis: string | null;
  items: PrescriptionItemInput[];
  allergyWarnings: string[];
  notes: string | null;
  prescribedAt: string;
  createdAt: string;
}

/**
 * Evaluates prescribed drug names against patient medical allergies and catalog keywords.
 */
export function detectPrescriptionAllergyWarnings(
  patientAllergies: readonly string[],
  items: ReadonlyArray<Pick<PrescriptionItemInput, 'drugName'>>,
): string[] {
  if (patientAllergies.length === 0 || items.length === 0) return [];
  const normalizedAllergies = patientAllergies.map((a) => a.trim().toLowerCase()).filter(Boolean);
  const warnings: string[] = [];

  for (const item of items) {
    const drugLower = item.drugName.toLowerCase();
    const catalogMatch = DENTAL_MEDICATION_CATALOG.find(
      (c) =>
        drugLower.includes(c.drugName.toLowerCase().split(' ')[0] ?? '') ||
        c.keywords.some((kw) => drugLower.includes(kw)),
    );

    for (const allergy of normalizedAllergies) {
      const directMatch = drugLower.includes(allergy) || allergy.includes(drugLower);
      const classMatch = catalogMatch
        ? catalogMatch.allergenClass === allergy ||
          catalogMatch.keywords.some((kw) => allergy.includes(kw) || kw.includes(allergy))
        : false;

      if (directMatch || classMatch) {
        const msg = `Allergy alert: Patient has "${allergy}" allergy — review "${item.drugName}" before dispensing.`;
        if (!warnings.includes(msg)) warnings.push(msg);
      }
    }
  }

  return warnings;
}
