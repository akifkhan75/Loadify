// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  auth: { user: { id: 'acc-1' } as any, activeOrg: null as any },
  getOrganization: vi.fn(),
  getBusinessDashboard: vi.fn(),
}));

vi.mock('../../context/AuthContext', () => ({ useAuth: () => mocks.auth }));
vi.mock('../../lib/api', () => ({
  apiClient: { getOrganization: mocks.getOrganization, getBusinessDashboard: mocks.getBusinessDashboard },
  formatPKDate: (iso: string) => `date(${iso})`,
}));

import TeamPage from '../team/page';
import BillingPage from '../billing/page';

const ORG = { id: '44444444-4444-4444-8444-444444444444', name: 'Acme Freight', taxId: 'NTN-1', role: 'OWNER' };
const member = (accountId: string, role: string, firstName: string | null, lastName: string | null) => ({
  accountId,
  role,
  account: { id: accountId, firstName, lastName, role: 'USER' },
});
const billing = (spend: any[] = [{ currency: 'PKR', amountMinor: 850000000 }]) => ({
  generatedAt: '2026-12-09T00:00:00Z',
  periodStartUtc: '2026-12-01T00:00:00Z',
  counts: { active: 0, scheduled: 0, deliveredLast30Days: 0 },
  nextScheduledPickup: null,
  spendThisMonth: spend,
  activeShipments: [],
  recentShipments: [],
});

const DEMO = ['Hamza Malik', 'Bilal Chaudhry', 'Ayesha Siddiqui', 'Usman Ghani', 'apexlogistics', 'INV-2026', '5,000,000', '2,450,000', '1004892', 'Verified NTN', 'FBR', 'Loadify Pakistan (Pvt.)'];
const expectNoDemo = () => {
  const text = document.body.textContent ?? '';
  for (const d of DEMO) expect(text).not.toContain(d);
};

describe('TeamPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.auth = { user: { id: 'acc-1' }, activeOrg: ORG };
    mocks.getOrganization.mockResolvedValue({
      id: ORG.id,
      name: 'Acme Freight',
      taxId: 'NTN-1',
      members: [member('acc-3', 'MEMBER', 'Zed', 'Khan'), member('acc-1', 'OWNER', 'Hira', 'Ali'), member('acc-2', 'DISPATCHER', null, null)],
    });
  });
  afterEach(cleanup);

  it('asks for an organization and makes no call without one', () => {
    mocks.auth.activeOrg = null;
    render(<TeamPage />);
    expect(screen.getByTestId('no-org')).toBeTruthy();
    expect(mocks.getOrganization).not.toHaveBeenCalled();
  });

  it('shows loading, then the real members sorted by role with (You) marked', async () => {
    let resolve!: (v: unknown) => void;
    mocks.getOrganization.mockReturnValue(new Promise((r) => (resolve = r)));
    render(<TeamPage />);
    expect(screen.getByTestId('team-loading')).toBeTruthy();
    resolve({ id: ORG.id, name: 'Acme Freight', taxId: null, members: [member('acc-3', 'MEMBER', 'Zed', 'Khan'), member('acc-1', 'OWNER', 'Hira', 'Ali')] });
    await waitFor(() => expect(screen.getAllByTestId('member-row')).toHaveLength(2));
    const rows = screen.getAllByTestId('member-row').map((r) => r.textContent);
    expect(rows[0]).toContain('Hira Ali (You)');
    expect(rows[0]).toContain('Owner');
    expect(rows[1]).toContain('Zed Khan');
    expect(mocks.getOrganization).toHaveBeenCalledWith(ORG.id);
  });

  it('labels members without a name honestly and shows no contact details or demo people', async () => {
    render(<TeamPage />);
    await waitFor(() => screen.getAllByTestId('member-row'));
    expect(document.body.textContent).toContain('Unnamed member');
    expect(document.body.textContent).not.toMatch(/\+92|@/);
    expectNoDemo();
  });

  it('states that invitations are unavailable instead of faking one', async () => {
    render(<TeamPage />);
    await waitFor(() => screen.getByTestId('invite-unavailable'));
    expect(screen.queryByText(/Send Invitation/)).toBeNull();
    expect(screen.queryByText(/Invite Colleague/)).toBeNull();
  });

  it('shows the API error with a working retry', async () => {
    mocks.getOrganization.mockRejectedValueOnce(Object.assign(new Error('x'), { response: { data: { message: 'You are not a member of this organization' } } }));
    render(<TeamPage />);
    expect((await waitFor(() => screen.getByTestId('team-error'))).textContent).toContain('not a member');
    fireEvent.click(screen.getByText('Retry'));
    await waitFor(() => screen.getAllByTestId('member-row'));
    expect(mocks.getOrganization).toHaveBeenCalledTimes(2);
  });

  it('ignores a stale response after switching organization', async () => {
    const OTHER = { ...ORG, id: '55555555-5555-4555-8555-555555555555', name: 'Beta Co' };
    let resolveFirst!: (v: unknown) => void;
    mocks.getOrganization.mockReturnValueOnce(new Promise((r) => (resolveFirst = r)));
    const { rerender } = render(<TeamPage />);
    mocks.auth = { user: { id: 'acc-1' }, activeOrg: OTHER };
    mocks.getOrganization.mockResolvedValueOnce({ id: OTHER.id, name: 'Beta Co', taxId: null, members: [member('acc-9', 'OWNER', 'Beta', 'Owner')] });
    rerender(<TeamPage />);
    await waitFor(() => screen.getByText(/Beta Owner/));
    resolveFirst({ id: ORG.id, name: 'Acme Freight', taxId: null, members: [member('acc-8', 'OWNER', 'Stale', 'Person')] });
    await Promise.resolve();
    expect(screen.queryByText(/Stale Person/)).toBeNull();
  });
});

describe('BillingPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.auth = { user: { id: 'acc-1' }, activeOrg: ORG };
    mocks.getBusinessDashboard.mockResolvedValue(billing());
  });
  afterEach(cleanup);

  it('asks for an organization and makes no call without one', () => {
    mocks.auth.activeOrg = null;
    render(<BillingPage />);
    expect(screen.getByTestId('no-org')).toBeTruthy();
    expect(mocks.getBusinessDashboard).not.toHaveBeenCalled();
  });

  it('shows real spend per currency with the period, and nothing invented', async () => {
    mocks.getBusinessDashboard.mockResolvedValue(billing([{ currency: 'PKR', amountMinor: 850000000 }, { currency: 'USD', amountMinor: 12345 }]));
    render(<BillingPage />);
    await waitFor(() => screen.getByTestId('spend-card'));
    const lines = screen.getAllByTestId('spend-line').map((l) => (l.textContent ?? '').replace(/ /g, ' '));
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatch(/8,500,000/);
    expect(lines[1]).toMatch(/123\.45/);
    expect(screen.getByTestId('spend-card').textContent).toContain('date(2026-12-01T00:00:00Z)');
    expectNoDemo();
  });

  it('says so when nothing was paid this month', async () => {
    mocks.getBusinessDashboard.mockResolvedValue(billing([]));
    render(<BillingPage />);
    await waitFor(() => screen.getByTestId('no-spend'));
    expect(screen.queryByTestId('spend-line')).toBeNull();
  });

  it('is explicit that credit lines, invoices and bank/1BILL settlement do not exist yet', async () => {
    render(<BillingPage />);
    await waitFor(() => screen.getByTestId('billing-unavailable'));
    const note = screen.getByTestId('billing-unavailable').textContent ?? '';
    expect(note).toMatch(/not available yet/);
    expect(screen.queryByText(/Download PDF/)).toBeNull();
    expect(screen.queryByText(/View Wire Details/)).toBeNull();
  });

  it('shows loading and error-with-retry states', async () => {
    mocks.getBusinessDashboard.mockRejectedValueOnce('boom');
    render(<BillingPage />);
    expect(screen.getByTestId('billing-loading')).toBeTruthy();
    expect((await waitFor(() => screen.getByTestId('billing-error'))).textContent).toContain('Could not load billing information');
    fireEvent.click(screen.getByText('Retry'));
    await waitFor(() => screen.getByTestId('spend-card'));
  });
});
