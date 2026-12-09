import type { ApiOrganization, ApiOrganizationMember } from '@loadify/types';

export function memberDisplayName(m: ApiOrganizationMember): string {
  const name = [m.account.firstName, m.account.lastName].filter(Boolean).join(' ').trim();
  return name || 'Unnamed member';
}

const ROLE: Record<ApiOrganization['role'], { label: string; tone: 'success' | 'info' | 'warning' }> = {
  OWNER: { label: 'Owner', tone: 'success' },
  ADMIN: { label: 'Admin', tone: 'success' },
  DISPATCHER: { label: 'Dispatcher', tone: 'info' },
  MEMBER: { label: 'Member', tone: 'info' },
};

export function roleBadge(role: string): { label: string; className: string } {
  const r = ROLE[role as ApiOrganization['role']] ?? { label: role, tone: 'info' as const };
  return { label: r.label, className: `badge badge-${r.tone}` };
}

/** Owners first, then admins, dispatchers, members; stable by name within a role. */
export function sortMembers(members: ApiOrganizationMember[]): ApiOrganizationMember[] {
  const rank: Record<string, number> = { OWNER: 0, ADMIN: 1, DISPATCHER: 2, MEMBER: 3 };
  return [...members].sort(
    (a, b) => (rank[a.role] ?? 9) - (rank[b.role] ?? 9) || memberDisplayName(a).localeCompare(memberDisplayName(b)),
  );
}
