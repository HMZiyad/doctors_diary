import type { UserRole } from '@dental-crm/shared';

export interface AuthContext {
  userId: string;
  clinicId: string;
  role: UserRole;
  email: string;
  sessionId: string;
}

export interface PortalAuthContext {
  patientId: string;
  clinicId: string;
  sessionId: string;
}

export interface RequestMetadata {
  ip: string | null;
  userAgent: string | null;
  requestId: string | null;
}
