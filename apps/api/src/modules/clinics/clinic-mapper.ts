import type { AuthUser, ClinicProfile, TeamMember } from '@dental-crm/shared';
import type { ClinicRow, UserRow } from '../../db/schema';

export function mapClinicRow(row: ClinicRow): ClinicProfile {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    phone: row.phone,
    email: row.email,
    address: row.address,
    licenseNumber: row.licenseNumber,
    toothNumberingSystem: row.toothNumberingSystem,
    currency: row.currency,
    timezone: row.timezone,
    settings: row.settings ?? {},
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function mapAuthUser(row: UserRow): AuthUser {
  return {
    id: row.id,
    clinicId: row.clinicId,
    name: row.name,
    email: row.email,
    role: row.role,
    totpEnabled: row.totpEnabled,
    isActive: row.isActive,
    lastLoginAt: row.lastLoginAt ? row.lastLoginAt.toISOString() : null,
  };
}

export function mapTeamMember(row: UserRow): TeamMember {
  return {
    id: row.id,
    clinicId: row.clinicId,
    name: row.name,
    email: row.email,
    role: row.role,
    isActive: row.isActive,
    totpEnabled: row.totpEnabled,
    lastLoginAt: row.lastLoginAt ? row.lastLoginAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}
