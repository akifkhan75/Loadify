import { describe, it, expect } from 'vitest';
import type { ApiOrganizationMember } from '@loadify/types';
import { memberDisplayName, roleBadge, sortMembers } from '../team';

const m = (accountId: string, role: ApiOrganizationMember['role'], firstName: string | null, lastName: string | null): ApiOrganizationMember => ({
  accountId,
  role,
  account: { id: accountId, firstName, lastName, role: 'USER' },
});

describe('team helpers', () => {
  it('builds a display name from whatever parts exist, never inventing one', () => {
    expect(memberDisplayName(m('1', 'MEMBER', 'Ayesha', 'Siddiqui'))).toBe('Ayesha Siddiqui');
    expect(memberDisplayName(m('1', 'MEMBER', 'Ayesha', null))).toBe('Ayesha');
    expect(memberDisplayName(m('1', 'MEMBER', null, 'Siddiqui'))).toBe('Siddiqui');
    expect(memberDisplayName(m('1', 'MEMBER', null, null))).toBe('Unnamed member');
    expect(memberDisplayName(m('1', 'MEMBER', '  ', ' '))).toBe('Unnamed member');
  });

  it('maps every server role and degrades gracefully for unknown ones', () => {
    expect(roleBadge('OWNER')).toEqual({ label: 'Owner', className: 'badge badge-success' });
    expect(roleBadge('ADMIN').label).toBe('Admin');
    expect(roleBadge('DISPATCHER').label).toBe('Dispatcher');
    expect(roleBadge('MEMBER').label).toBe('Member');
    expect(roleBadge('BILLING')).toEqual({ label: 'BILLING', className: 'badge badge-info' });
  });

  it('sorts owners first, then by role, then by name, without mutating the input', () => {
    const input = [m('4', 'MEMBER', 'Zed', null), m('2', 'ADMIN', 'Bob', null), m('1', 'OWNER', 'Cara', null), m('3', 'ADMIN', 'Abe', null)];
    const before = input.map((x) => x.accountId);
    expect(sortMembers(input).map((x) => x.accountId)).toEqual(['1', '3', '2', '4']);
    expect(input.map((x) => x.accountId)).toEqual(before);
  });
});
