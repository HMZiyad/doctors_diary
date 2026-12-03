export const USER_ROLES = [
  'owner',
  'dentist',
  'assistant',
  'receptionist',
  'accountant',
] as const;

export type UserRole = (typeof USER_ROLES)[number];

export const PERMISSIONS = [
  'clinic:manage',
  'users:manage',
  'audit:read',
  'patients:read',
  'patients:write',
  'patients:archive',
  'clinical_notes:read',
  'clinical_notes:write',
  'clinical_notes:finalize',
  'chart:read',
  'chart:write',
  'treatment_plans:read',
  'treatment_plans:write',
  'procedures:manage',
  'appointments:read',
  'appointments:write',
  'billing:read',
  'billing:write',
  'billing:void',
  'billing:edit_prices',
  'expenses:read',
  'expenses:write',
  'inventory:read',
  'inventory:write',
  'reports:financial',
  'reports:clinical',
  'reports:export',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export const ROLE_PERMISSIONS: Record<UserRole, readonly Permission[]> = {
  owner: [...PERMISSIONS],
  dentist: [
    'patients:read',
    'patients:write',
    'clinical_notes:read',
    'clinical_notes:write',
    'clinical_notes:finalize',
    'chart:read',
    'chart:write',
    'treatment_plans:read',
    'treatment_plans:write',
    'appointments:read',
    'appointments:write',
    'billing:read',
    'billing:edit_prices',
    'inventory:read',
    'reports:clinical',
  ],
  assistant: [
    'patients:read',
    'patients:write',
    'clinical_notes:read',
    'clinical_notes:write',
    'chart:read',
    'chart:write',
    'treatment_plans:read',
    'appointments:read',
    'appointments:write',
    'inventory:read',
    'inventory:write',
  ],
  receptionist: [
    'patients:read',
    'patients:write',
    'treatment_plans:read',
    'appointments:read',
    'appointments:write',
    'billing:read',
    'billing:write',
    'expenses:read',
    'expenses:write',
  ],
  accountant: [
    'billing:read',
    'expenses:read',
    'expenses:write',
    'inventory:read',
    'reports:financial',
    'reports:export',
    'audit:read',
  ],
};

export function hasPermission(role: UserRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}
