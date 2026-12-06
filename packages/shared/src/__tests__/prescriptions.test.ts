import { describe, expect, it } from 'vitest';
import { createPrescriptionSchema, detectPrescriptionAllergyWarnings } from '../prescriptions';

describe('prescriptions shared helpers', () => {
  it('detects penicillin and NSAID allergy warnings against medication names', () => {
    const warnings = detectPrescriptionAllergyWarnings(
      ['Penicillin', 'NSAIDs'],
      [
        { drugName: 'Amoxicillin 500mg Capsule' },
        { drugName: 'Ibuprofen 400mg Tablet' },
        { drugName: 'Chlorhexidine Gluconate 0.12% Oral Rinse' },
      ],
    );
    expect(warnings).toHaveLength(2);
    expect(warnings[0]).toMatch(/amoxicillin/i);
    expect(warnings[1]).toMatch(/ibuprofen/i);
  });

  it('validates prescription payloads', () => {
    const parsed = createPrescriptionSchema.parse({
      diagnosis: 'Acute pulpitis',
      items: [
        {
          drugName: 'Paracetamol 500mg',
          dosage: '500mg',
          frequency: 'TID',
          duration: '3 days',
        },
      ],
    });
    expect(parsed.items).toHaveLength(1);
    expect(() => createPrescriptionSchema.parse({ items: [] })).toThrow(/at least one/i);
  });
});
