// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  activeOrg: null as any,
  getBusinessDashboard: vi.fn(),
}));

vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: any) => <a href={href} {...rest}>{children}</a> }));
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ activeOrg: mocks.activeOrg }) }));
vi.mock('../../lib/api', () => ({
  apiClient: { getBusinessDashboard: mocks.getBusinessDashboard },
  formatPKDate: (iso: string) => `date(${iso})`,
}));

import DashboardPage from '../page';

const ORG = { id: '44444444-4444-4444-8444-444444444444', name: 'Acme Freight', taxId: 'NTN-1', role: 'OWNER' };
const row = (over: any = {}) => ({
  id: '3f2a9c1e-aaaa-4bbb-8ccc-123456789abc',
  status: 'IN_TRANSIT',
  pickupAddress: 'Sundar Industrial Estate, Lahore',
  dropoffAddress: null,
  pickupLat: 31.5, pickupLng: 74.3, dropoffLat: 24.8607, dropoffLng: 67.0011,
  pickupTime: null,
  updatedAt: '2026-12-08T10:00:00Z',
  driverName: 'Rashid Khan',
  fare: { amountMinor: 950000, currency: 'PKR' },
  cargo: { type: 'GENERAL', weightKg: 1200 },
  ...over,
});
const dashboard = (over: any = {}) => ({
  generatedAt: '2026-12-09T00:00:00Z',
  periodStartUtc: '2026-12-01T00:00:00Z',
  counts: { active: 1, scheduled: 0, deliveredLast30Days: 5 },
  nextScheduledPickup: null,
  spendThisMonth: [],
  activeShipments: [row()],
  recentShipments: [row({ id: '99999999-aaaa-4bbb-8ccc-123456789abc', status: 'DELIVERED', driverName: null })],
  ...over,
});

describe('DashboardPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.activeOrg = ORG;
    mocks.getBusinessDashboard.mockResolvedValue(dashboard());
  });
  afterEach(cleanup);

  it('asks the user to join an organization and makes no API call when there is none', () => {
    mocks.activeOrg = null;
    render(<DashboardPage />);
    expect(screen.getByTestId('no-org')).toBeTruthy();
    expect(screen.getByText(/No organization selected/)).toBeTruthy();
    expect(mocks.getBusinessDashboard).not.toHaveBeenCalled();
  });

  it('shows a loading state, then the real data for the active organization', async () => {
    let resolve!: (d: unknown) => void;
    mocks.getBusinessDashboard.mockReturnValue(new Promise((r) => (resolve = r)));
    render(<DashboardPage />);
    expect(screen.getByTestId('dashboard-loading')).toBeTruthy();
    expect(mocks.getBusinessDashboard).toHaveBeenCalledWith(ORG.id);
    resolve(dashboard());
    await waitFor(() => expect(screen.queryByTestId('dashboard-loading')).toBeNull());
    expect(screen.getByText('Acme Freight')).toBeTruthy();
    expect(screen.getByText('Delivered (30 days)')).toBeTruthy();
  });

  it('renders active and completed shipments from the API (addresses, coordinates fallback, driver, fare)', async () => {
    render(<DashboardPage />);
    await waitFor(() => expect(screen.getAllByTestId('active-shipment')).toHaveLength(1));
    const card = screen.getByTestId('active-shipment');
    expect(card.textContent).toContain('SHP-3F2A9C1E');
    expect(card.textContent).toContain('Sundar Industrial Estate, Lahore');
    expect(card.textContent).toContain('24.8607°, 67.0011°');
    expect(card.textContent).toContain('Rashid Khan');
    expect(card.textContent).toContain('In Transit');
    expect(card.textContent).toMatch(/9,500/);
    expect(screen.getAllByTestId('recent-shipment')).toHaveLength(1);
    expect(screen.getByTestId('recent-shipment').textContent).toContain('Delivered');
  });

  it('shows nothing from the old demo data and never renders OTPs', async () => {
    render(<DashboardPage />);
    await waitFor(() => screen.getByTestId('active-shipment'));
    const text = document.body.textContent ?? '';
    for (const fake of ['SHP-PK-', 'Muhammad Tariq', '22-WHEELER', '98.6%', 'RECIPIENT OTP', '2,450,000']) {
      expect(text).not.toContain(fake);
    }
  });

  it('says so when there are no active or completed shipments', async () => {
    mocks.getBusinessDashboard.mockResolvedValue(dashboard({ activeShipments: [], recentShipments: [], counts: { active: 0, scheduled: 0, deliveredLast30Days: 0 } }));
    render(<DashboardPage />);
    await waitFor(() => screen.getByTestId('no-active'));
    expect(screen.getByTestId('no-recent')).toBeTruthy();
    expect(screen.queryByTestId('active-shipment')).toBeNull();
  });

  it('shows the API error message and lets the user retry', async () => {
    mocks.getBusinessDashboard.mockRejectedValueOnce(Object.assign(new Error('boom'), { response: { data: { message: 'Not a member of this organization' } } }));
    render(<DashboardPage />);
    const alert = await waitFor(() => screen.getByTestId('dashboard-error'));
    expect(alert.textContent).toContain('Not a member of this organization');
    mocks.getBusinessDashboard.mockResolvedValue(dashboard());
    fireEvent.click(screen.getByText('Retry'));
    await waitFor(() => screen.getByTestId('active-shipment'));
    expect(mocks.getBusinessDashboard).toHaveBeenCalledTimes(2);
  });

  it('reloads when the user switches organization and ignores a stale response', async () => {
    const OTHER = { ...ORG, id: '55555555-5555-4555-8555-555555555555', name: 'Beta Co' };
    let resolveFirst!: (d: unknown) => void;
    mocks.getBusinessDashboard.mockReturnValueOnce(new Promise((r) => (resolveFirst = r)));
    const { rerender } = render(<DashboardPage />);
    mocks.activeOrg = OTHER;
    mocks.getBusinessDashboard.mockResolvedValueOnce(dashboard({ activeShipments: [row({ driverName: 'Second Org Driver' })] }));
    rerender(<DashboardPage />);
    await waitFor(() => screen.getByText('Second Org Driver'));
    resolveFirst(dashboard({ activeShipments: [row({ driverName: 'Stale Driver' })] }));
    await Promise.resolve();
    expect(screen.queryByText('Stale Driver')).toBeNull();
    expect(mocks.getBusinessDashboard).toHaveBeenLastCalledWith(OTHER.id);
  });

  it('falls back to a generic message for non-API errors', async () => {
    mocks.getBusinessDashboard.mockRejectedValueOnce('nope');
    render(<DashboardPage />);
    expect((await waitFor(() => screen.getByTestId('dashboard-error'))).textContent).toContain('Could not load the dashboard');
  });
});
