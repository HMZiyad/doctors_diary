import { z } from 'zod';
import { USER_ROLES, type Permission, type UserRole } from './roles';
import { TOOTH_NUMBERING_SYSTEMS } from './teeth';
import { chairSchema, workingHoursSchema, type ClinicProfile } from './clinic';

export const passwordPolicySchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be at most 128 characters')
  .regex(/[A-Za-z]/, 'Password must include at least one letter')
  .regex(/[0-9]/, 'Password must include at least one number');

export const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address').toLowerCase(),
  password: z.string().min(1, 'Password is required').max(128),
  clinicSlug: z.string().trim().min(1).max(120).optional(),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const registerClinicSchema = z.object({
  ownerName: z.string().trim().min(2, 'Your name must be at least 2 characters').max(160),
  email: z.string().trim().email('Please enter a valid email address').toLowerCase(),
  password: passwordPolicySchema,
  clinicName: z.string().trim().min(2, 'Clinic name must be at least 2 characters').max(200),
  clinicSlug: z
    .string()
    .trim()
    .min(2)
    .max(120)
    .regex(
      /^[a-z0-9-]+$/,
      'Clinic URL code may only contain lowercase letters, numbers, and hyphens',
    )
    .optional(),
  phone: z.string().trim().max(40).optional(),
  address: z.string().trim().max(1000).optional(),
  toothNumberingSystem: z.enum(TOOTH_NUMBERING_SYSTEMS).optional().default('FDI'),
  currency: z
    .string()
    .trim()
    .length(3)
    .transform((v) => v.toUpperCase())
    .optional()
    .default('USD'),
  timezone: z.string().trim().min(1).max(80).optional().default('UTC'),
  chairs: z.array(chairSchema).min(1).max(20).optional(),
  workingHours: workingHoursSchema.optional(),
});

export type RegisterClinicInput = z.infer<typeof registerClinicSchema>;

export const verify2faSchema = z.object({
  challengeToken: z.string().min(1, 'Verification challenge expired. Please sign in again.'),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Enter the 6-digit code from your authenticator app'),
});

export type Verify2faInput = z.infer<typeof verify2faSchema>;

export const enable2faSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Enter the 6-digit code from your authenticator app'),
});

export type Enable2faInput = z.infer<typeof enable2faSchema>;

export const disable2faSchema = z.object({
  password: z.string().min(1, 'Current password is required'),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Enter the 6-digit code from your authenticator app'),
});

export type Disable2faInput = z.infer<typeof disable2faSchema>;

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address').toLowerCase(),
  clinicSlug: z.string().trim().min(1).max(120).optional(),
});

export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z.object({
  token: z.string().min(10, 'Invalid or expired reset link'),
  newPassword: passwordPolicySchema,
});

export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: passwordPolicySchema,
});

export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(1).optional(),
});

export interface AuthUser {
  id: string;
  clinicId: string;
  name: string;
  email: string;
  role: UserRole;
  totpEnabled: boolean;
  isActive: boolean;
  lastLoginAt: string | null;
}

export interface AuthSuccessResponse {
  requiresTwoFactor: false;
  accessToken: string;
  refreshToken: string;
  user: AuthUser;
  clinic: ClinicProfile;
  permissions: readonly Permission[];
}

export interface AuthTwoFactorChallengeResponse {
  requiresTwoFactor: true;
  challengeToken: string;
  user: {
    name: string;
    email: string;
  };
}

export type LoginResponse = AuthSuccessResponse | AuthTwoFactorChallengeResponse;

export interface TwoFactorSetupResponse {
  secret: string;
  otpauthUrl: string;
  qrDataUrl: string;
}

export interface AuthSessionItem {
  id: string;
  userAgent: string | null;
  ip: string | null;
  lastUsedAt: string;
  expiresAt: string;
  createdAt: string;
  isCurrent: boolean;
}

export const STAFF_ROLES = USER_ROLES;
