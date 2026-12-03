import { z } from 'zod';
import { USER_ROLES, type UserRole } from './roles';
import { passwordPolicySchema } from './auth';

export const createUserSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(160),
  email: z.string().trim().email('Please enter a valid email address').toLowerCase(),
  password: passwordPolicySchema,
  role: z.enum(USER_ROLES),
});

export type CreateUserInput = z.infer<typeof createUserSchema>;

export const updateUserSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(160).optional(),
  role: z.enum(USER_ROLES).optional(),
  isActive: z.boolean().optional(),
});

export type UpdateUserInput = z.infer<typeof updateUserSchema>;

export interface TeamMember {
  id: string;
  clinicId: string;
  name: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  totpEnabled: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface PractitionerSummary {
  id: string;
  name: string;
  role: UserRole;
}
