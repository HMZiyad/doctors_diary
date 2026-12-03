import { z } from 'zod';

export const CONSENT_TYPES = [
  'general_intake',
  'extraction',
  'root_canal',
  'implant',
  'orthodontics',
  'surgery',
  'whitening',
  'custom',
] as const;

export type ConsentType = (typeof CONSENT_TYPES)[number];

export interface ConsentTemplate {
  type: ConsentType;
  label: string;
  title: string;
  body: string;
}

export const CONSENT_TEMPLATES: readonly ConsentTemplate[] = [
  {
    type: 'general_intake',
    label: 'General Intake & Examination',
    title: 'General Dental Examination & Treatment Consent',
    body: 'I confirm that the medical history and allergy information I provided is accurate to the best of my knowledge. I consent to a dental examination, diagnostic radiographs if clinically indicated, and discussion of recommended treatment options and fees.',
  },
  {
    type: 'extraction',
    label: 'Tooth Extraction',
    title: 'Informed Consent for Tooth Extraction',
    body: 'I understand the purpose, benefits, and common risks of tooth extraction—including swelling, discomfort, bleeding, dry socket, temporary numbness, or sinus involvement where adjacent—and consent to local anesthesia and the planned extraction.',
  },
  {
    type: 'root_canal',
    label: 'Root Canal Therapy',
    title: 'Informed Consent for Endodontic (Root Canal) Treatment',
    body: 'I understand the purpose of root canal therapy to save the tooth, alternatives including extraction, potential post-operative tenderness or need for a protective crown afterwards, and consent to endodontic treatment.',
  },
  {
    type: 'implant',
    label: 'Dental Implant',
    title: 'Informed Consent for Dental Implant Placement',
    body: 'I understand the surgical and restorative phases of dental implant placement, healing timelines, risks such as infection or failure of integration, and alternative tooth replacement options.',
  },
  {
    type: 'orthodontics',
    label: 'Orthodontics / Aligners',
    title: 'Informed Consent for Orthodontic Treatment',
    body: 'I understand the expected duration, importance of oral hygiene and retainer wear, and potential risks including temporary soreness or root shortening during orthodontic tooth movement.',
  },
  {
    type: 'surgery',
    label: 'Minor Oral Surgery',
    title: 'Informed Consent for Minor Oral Surgery',
    body: 'I understand the planned surgical procedure, anesthesia options, post-operative care instructions, and possible healing complications.',
  },
  {
    type: 'whitening',
    label: 'Teeth Whitening',
    title: 'Informed Consent for Teeth Whitening',
    body: 'I understand that temporary tooth sensitivity or gum irritation may occur and that existing crowns or fillings do not lighten with whitening treatment.',
  },
  {
    type: 'custom',
    label: 'Custom Consent',
    title: 'Procedure Informed Consent',
    body: 'I confirm that the planned procedure, alternatives, and expected fees have been explained to me clearly and my questions have been answered.',
  },
];

export const createConsentSchema = z.object({
  type: z.enum(CONSENT_TYPES),
  title: z.string().trim().min(2, 'Consent title is required').max(200),
  content: z.string().trim().min(10, 'Consent text is required').max(10000),
  signedByName: z.string().trim().min(2, 'Signer full name is required').max(180),
  signatureDataUrl: z
    .string()
    .regex(
      /^data:image\/(png|svg\+xml);base64,[A-Za-z0-9+/=]+$/,
      'Please provide a valid drawn signature',
    )
    .max(500_000, 'Signature image is too large'),
});

export type CreateConsentInput = z.infer<typeof createConsentSchema>;

export interface ConsentRecord {
  id: string;
  clinicId: string;
  patientId: string;
  type: ConsentType;
  title: string;
  content: string;
  signedByName: string;
  signatureFileId: string;
  signedAt: string;
  createdBy: string | null;
  createdByName: string | null;
}
