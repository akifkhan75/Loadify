import { OrgRole, Role } from '@prisma/client';

export const Permissions = {
  VERIFICATION_REVIEW: 'verification.review',
  VEHICLE_REVIEW: 'vehicle.review',
  SERVICE_AREA_MANAGE: 'service_area.manage',
  SUPPORT_RESOLVE: 'support.resolve',
  FINANCE_REFUND: 'finance.refund',
  FINANCE_CASH_RECONCILE: 'finance.cash_reconcile',
  COUNTRY_MANAGE: 'country.manage',
  PRICING_MANAGE: 'pricing.manage',
  ORG_MANAGE_MEMBERS: 'org.manage_members',
  ORG_IMPORT: 'org.import',
  ADMIN_IMPERSONATE: 'admin.impersonate',
} as const;

export type Permission = (typeof Permissions)[keyof typeof Permissions];

const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  USER: [],
  DRIVER: [],
  ADMIN: [
    Permissions.VERIFICATION_REVIEW,
    Permissions.VEHICLE_REVIEW,
    Permissions.SERVICE_AREA_MANAGE,
    Permissions.SUPPORT_RESOLVE,
    Permissions.FINANCE_REFUND,
    Permissions.FINANCE_CASH_RECONCILE,
    Permissions.COUNTRY_MANAGE,
    Permissions.PRICING_MANAGE,
    Permissions.ADMIN_IMPERSONATE,
  ],
};

const ORG_ROLE_PERMISSIONS: Record<OrgRole, Permission[]> = {
  OWNER: [Permissions.ORG_MANAGE_MEMBERS, Permissions.ORG_IMPORT, Permissions.FINANCE_REFUND],
  ADMIN: [Permissions.ORG_MANAGE_MEMBERS, Permissions.ORG_IMPORT],
  DISPATCHER: [Permissions.ORG_IMPORT],
  MEMBER: [],
};

export function permissionsForRole(role: Role): Permission[] {
  return ROLE_PERMISSIONS[role] ?? [];
}

export function permissionsForOrgRole(role: OrgRole): Permission[] {
  return ORG_ROLE_PERMISSIONS[role] ?? [];
}

export function hasPermission(role: Role, permission: Permission): boolean {
  return permissionsForRole(role).includes(permission);
}
