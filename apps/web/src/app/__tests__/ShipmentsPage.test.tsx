// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const mocks = vi.hoisted(() => ({ activeOrg: null as any, getBusinessShipments: vi.fn() }));

vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: any) => <a href={href} {...rest}>{children}</a> }));
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ activeOrg: mocks.activeOrg }) }));
vi.mock('../../lib/api', () => ({
  apiClient: { getBusinessShipments: mocks.getBusinessShipments },
  formatPKDate: (iso: string) => `date(${iso})`,
}));

import ShipmentsPage from '../shipments/page';
import { filterShipments } from '../../lib/shipment-filter';

const ORG = { id: '44444444-4444-4444-8444-444444444444', name: 'Acme', taxId: null, role: 'OWNER' };
const row = (over: any = {}) => ({
  id: '3f2a9c1e-aaaa-4bbb-8ccc-123456789abc', status: 'IN_TRANSIT', pickupAddress: 'Sundar Estate, Lahore', dropoffAddress: 'SITE, Karachi',
  pickupLat: 31.5, pickupLng: 74.3, dropoffLat: 24.8, dropoffLng: 67, pickupTime: null, updatedAt: '2026-12-08T10:00:00Z',
  driverName: 'Rashid Khan', fare: { amountMinor: 950000, currency: 'PKR' }, cargo: { type: 'GENERAL', weightKg: 1200 }, ...over,
});

describe('ShipmentsPage', () => {
  beforeEach(() => {
    mocks.activeOrg = ORG;
    mocks.getBusinessShipments.mockReset();
  });
  afterEach(cleanup);

  it('asks for an organization first and loads nothing without one', () => {
    mocks.activeOrg = null;
    render(<ShipmentsPage />);
    expect(screen.getByTestId('shipments-no-org')).toBeTruthy();
    expect(mocks.getBusinessShipments).not.toHaveBeenCalled();
  });

  it('shows a loading state, then the real rows', async () => {
    mocks.getBusinessShipments.mockReturnValue(new Promise(() => undefined));
    const { unmount } = render(<ShipmentsPage />);
    expect(screen.getByTestId('shipments-loading')).toBeTruthy();
    unmount();
    mocks.getBusinessShipments.mockResolvedValue([row()]);
    render(<ShipmentsPage />);
    await waitFor(() => expect(screen.getAllByTestId('shipment-row')).toHaveLength(1));
    expect(mocks.getBusinessShipments).toHaveBeenLastCalledWith(ORG.id);
    expect(screen.getByText('Rashid Khan')).toBeTruthy();
  });

  it('shows an empty state with a way forward, and an error state that can retry', async () => {
    mocks.getBusinessShipments.mockResolvedValueOnce([]);
    render(<ShipmentsPage />);
    expect(await screen.findByTestId('shipments-empty')).toBeTruthy();
    cleanup();
    mocks.getBusinessShipments.mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce([row()]);
    render(<ShipmentsPage />);
    expect(await screen.findByTestId('shipments-error')).toBeTruthy();
    fireEvent.click(screen.getByText('Retry'));
    await waitFor(() => expect(screen.getAllByTestId('shipment-row')).toHaveLength(1));
  });

  it('filters by status and search text, and explains when nothing matches', async () => {
    mocks.getBusinessShipments.mockResolvedValue([row(), row({ id: '9f2a9c1e-aaaa-4bbb-8ccc-123456789abc', status: 'DELIVERED', driverName: 'Bilal', pickupAddress: 'Gulberg' })]);
    render(<ShipmentsPage />);
    await waitFor(() => expect(screen.getAllByTestId('shipment-row')).toHaveLength(2));
    fireEvent.change(screen.getByLabelText('Filter by status'), { target: { value: 'DELIVERED' } });
    expect(screen.getAllByTestId('shipment-row')).toHaveLength(1);
    fireEvent.change(screen.getByLabelText('Search shipments'), { target: { value: 'nonexistent' } });
    expect(screen.getByTestId('shipment-no-match'.replace('shipment-', 'shipments-'))).toBeTruthy();
  });

  it('opens and closes a detail panel without exposing contact details or codes', async () => {
    mocks.getBusinessShipments.mockResolvedValue([row()]);
    render(<ShipmentsPage />);
    fireEvent.click((await screen.findAllByTestId('shipment-row'))[0]);
    const detail = screen.getByTestId('shipment-detail');
    expect(detail.textContent).toContain('GENERAL, 1,200 kg');
    expect(detail.textContent).not.toMatch(/otp|phone|code/i);
    fireEvent.click(screen.getByText('Close'));
    expect(screen.queryByTestId('shipment-detail')).toBeNull();
  });
});

describe('filterShipments', () => {
  const rows = [row(), row({ id: 'aaaaaaaa-0000-4000-8000-000000000000', status: 'PENDING', driverName: null, pickupAddress: null, cargo: null })];
  it('matches ids, places, driver and cargo case-insensitively', () => {
    expect(filterShipments(rows as any, 'ALL', 'SUNDAR')).toHaveLength(1);
    expect(filterShipments(rows as any, 'ALL', 'rashid')).toHaveLength(1);
    expect(filterShipments(rows as any, 'ALL', 'general')).toHaveLength(1);
    expect(filterShipments(rows as any, 'ALL', 'shp-aaaaaaaa')).toHaveLength(1);
    expect(filterShipments(rows as any, 'PENDING', '')).toHaveLength(1);
    expect(filterShipments(rows as any, 'ALL', '  ')).toHaveLength(2);
  });
});
