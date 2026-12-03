import { z } from 'zod';

export const PROCEDURE_CATEGORIES = [
  'diagnostic',
  'preventive',
  'restorative',
  'endodontic',
  'periodontic',
  'prosthodontic',
  'oral_surgery',
  'orthodontic',
  'cosmetic',
] as const;

export type ProcedureCategory = (typeof PROCEDURE_CATEGORIES)[number];

export const createProcedureSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, 'Procedure code is required')
    .max(32)
    .transform((v) => v.toUpperCase()),
  name: z.string().trim().min(2, 'Procedure name is required').max(180),
  category: z.enum(PROCEDURE_CATEGORIES),
  description: z.string().trim().max(1000).nullable().optional(),
  defaultPrice: z.number().int().min(0, 'Price cannot be negative').max(1_000_000_000),
  estMaterialCost: z
    .number()
    .int()
    .min(0, 'Material cost cannot be negative')
    .max(1_000_000_000)
    .default(0),
  estDurationMin: z.number().int().min(5).max(480).default(30),
  isActive: z.boolean().optional().default(true),
});

export type CreateProcedureInput = z.infer<typeof createProcedureSchema>;

export const updateProcedureSchema = createProcedureSchema.partial();
export type UpdateProcedureInput = z.infer<typeof updateProcedureSchema>;

export const procedureQuerySchema = z.object({
  query: z.string().trim().max(120).optional(),
  category: z.enum(PROCEDURE_CATEGORIES).optional(),
  includeInactive: z.coerce.boolean().optional().default(false),
});

export type ProcedureQueryInput = z.infer<typeof procedureQuerySchema>;

export interface ProcedureCatalogItem {
  id: string;
  clinicId: string;
  code: string;
  name: string;
  category: ProcedureCategory;
  description: string | null;
  defaultPrice: number;
  estMaterialCost: number;
  estDurationMin: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export const DEFAULT_PROCEDURES: readonly CreateProcedureInput[] = [
  {
    code: 'D0150',
    name: 'Comprehensive Oral Evaluation',
    category: 'diagnostic',
    description: 'Initial full-mouth examination and charting.',
    defaultPrice: 5000,
    estMaterialCost: 200,
    estDurationMin: 30,
    isActive: true,
  },
  {
    code: 'D0220',
    name: 'Intraoral Periapical X-Ray (IOPA)',
    category: 'diagnostic',
    description: 'Single-tooth diagnostic radiograph.',
    defaultPrice: 2000,
    estMaterialCost: 300,
    estDurationMin: 15,
    isActive: true,
  },
  {
    code: 'D1110',
    name: 'Scaling & Polishing (Adult Prophylaxis)',
    category: 'preventive',
    description: 'Ultrasonic scaling and stain removal.',
    defaultPrice: 8000,
    estMaterialCost: 700,
    estDurationMin: 40,
    isActive: true,
  },
  {
    code: 'D1351',
    name: 'Pit & Fissure Sealant (per tooth)',
    category: 'preventive',
    description: 'Protective resin sealant on molars/premolars.',
    defaultPrice: 4500,
    estMaterialCost: 600,
    estDurationMin: 20,
    isActive: true,
  },
  {
    code: 'D2392',
    name: 'Composite Resin Filling (2+ surfaces)',
    category: 'restorative',
    description: 'Tooth-colored bonded restoration.',
    defaultPrice: 12000,
    estMaterialCost: 1800,
    estDurationMin: 45,
    isActive: true,
  },
  {
    code: 'D2740',
    name: 'All-Ceramic / Zirconia Crown',
    category: 'prosthodontic',
    description: 'Full-coverage ceramic crown including lab fee.',
    defaultPrice: 45000,
    estMaterialCost: 14000,
    estDurationMin: 60,
    isActive: true,
  },
  {
    code: 'D2962',
    name: 'Porcelain Labial Veneer',
    category: 'cosmetic',
    description: 'Custom ceramic aesthetic veneer.',
    defaultPrice: 55000,
    estMaterialCost: 16000,
    estDurationMin: 60,
    isActive: true,
  },
  {
    code: 'D3330',
    name: 'Root Canal Therapy — Molar',
    category: 'endodontic',
    description: 'Endodontic cleaning, shaping, and obturation.',
    defaultPrice: 35000,
    estMaterialCost: 5500,
    estDurationMin: 75,
    isActive: true,
  },
  {
    code: 'D4341',
    name: 'Periodontal Scaling & Root Planing',
    category: 'periodontic',
    description: 'Deep periodontal debridement per quadrant.',
    defaultPrice: 18000,
    estMaterialCost: 1500,
    estDurationMin: 45,
    isActive: true,
  },
  {
    code: 'D6010',
    name: 'Endosteal Dental Implant',
    category: 'oral_surgery',
    description: 'Surgical placement of titanium dental implant fixture.',
    defaultPrice: 95000,
    estMaterialCost: 32000,
    estDurationMin: 90,
    isActive: true,
  },
  {
    code: 'D6750',
    name: 'Bridge Retainer Crown',
    category: 'prosthodontic',
    description: 'Fixed partial denture abutment crown.',
    defaultPrice: 42000,
    estMaterialCost: 13000,
    estDurationMin: 60,
    isActive: true,
  },
  {
    code: 'D7140',
    name: 'Simple Tooth Extraction',
    category: 'oral_surgery',
    description: 'Routine non-surgical tooth extraction.',
    defaultPrice: 9000,
    estMaterialCost: 1000,
    estDurationMin: 30,
    isActive: true,
  },
  {
    code: 'D7240',
    name: 'Surgical Extraction (Impacted Tooth)',
    category: 'oral_surgery',
    description: 'Flap elevation and surgical removal of impacted tooth.',
    defaultPrice: 26000,
    estMaterialCost: 3200,
    estDurationMin: 60,
    isActive: true,
  },
];
