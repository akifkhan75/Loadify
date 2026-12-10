// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const mocks = vi.hoisted(() => ({ getSavedLocations: vi.fn(), saveLocation: vi.fn(), deleteSavedLocation: vi.fn() }));
vi.mock('../../lib/api', () => ({ apiClient: mocks }));

import LocationsPage from '../locations/page';
import { validateLocationDraft } from '../../lib/location-form';

const loc = (over: any = {}) => ({ id: 'l1', name: 'Main warehouse', lat: 31.5204, lng: 74.3587, address: 'Sundar Estate', createdAt: '2026-12-01T00:00:00Z', ...over });
const fill = (v: Record<string, string>) => {
  for (const [label, value] of Object.entries(v)) fireEvent.change(screen.getByLabelText(label), { target: { value } });
};

describe('LocationsPage', () => {
  beforeEach(() => Object.values(mocks).forEach((m) => m.mockReset()));
  afterEach(cleanup);

  it('loads, lists, and shows empty and error states (with retry)', async () => {
    mocks.getSavedLocations.mockReturnValueOnce(new Promise(() => undefined));
    const { unmount } = render(<LocationsPage />);
    expect(screen.getByTestId('locations-loading')).toBeTruthy();
    unmount();
    mocks.getSavedLocations.mockResolvedValueOnce([loc()]);
    render(<LocationsPage />);
    expect(await screen.findByText('Main warehouse')).toBeTruthy();
    cleanup();
    mocks.getSavedLocations.mockResolvedValueOnce([]);
    render(<LocationsPage />);
    expect(await screen.findByTestId('locations-empty')).toBeTruthy();
    cleanup();
    mocks.getSavedLocations.mockRejectedValueOnce(new Error('x')).mockResolvedValueOnce([loc()]);
    render(<LocationsPage />);
    fireEvent.click(await screen.findByText('Retry'));
    expect(await screen.findByTestId('location-card')).toBeTruthy();
  });

  it('validates before calling the server, then saves and reloads', async () => {
    mocks.getSavedLocations.mockResolvedValue([]);
    mocks.saveLocation.mockResolvedValue({});
    render(<LocationsPage />);
    await screen.findByTestId('locations-empty');
    fireEvent.click(screen.getByText('Add location'));
    expect(screen.getByTestId('location-form-error').textContent).toContain('name');
    expect(mocks.saveLocation).not.toHaveBeenCalled();
    fill({ Name: 'Depot', Latitude: '24.86', Longitude: '67.0', Address: ' Port Qasim ' });
    fireEvent.click(screen.getByText('Add location'));
    await waitFor(() => expect(mocks.saveLocation).toHaveBeenCalledWith({ name: 'Depot', lat: 24.86, lng: 67, address: 'Port Qasim' }));
    await waitFor(() => expect(mocks.getSavedLocations).toHaveBeenCalledTimes(2));
  });

  it('shows the server error when saving or deleting fails', async () => {
    mocks.getSavedLocations.mockResolvedValue([loc()]);
    mocks.saveLocation.mockRejectedValue({ response: { data: { message: 'User profile required' } } });
    mocks.deleteSavedLocation.mockRejectedValue(new Error('nope'));
    render(<LocationsPage />);
    await screen.findByTestId('location-card');
    fill({ Name: 'X', Latitude: '1', Longitude: '2' });
    fireEvent.click(screen.getByText('Add location'));
    await waitFor(() => expect(screen.getByTestId('location-form-error').textContent).toContain('User profile required'));
    fireEvent.click(screen.getByText('Delete'));
    await waitFor(() => expect(screen.getByTestId('location-form-error').textContent).toContain('nope'));
  });

  it('deletes a place and refreshes the list', async () => {
    mocks.getSavedLocations.mockResolvedValueOnce([loc()]).mockResolvedValueOnce([]);
    mocks.deleteSavedLocation.mockResolvedValue({ deleted: true });
    render(<LocationsPage />);
    fireEvent.click(await screen.findByText('Delete'));
    await waitFor(() => expect(mocks.deleteSavedLocation).toHaveBeenCalledWith('l1'));
    expect(await screen.findByTestId('locations-empty')).toBeTruthy();
  });
});

describe('validateLocationDraft', () => {
  const ok = { name: 'A', lat: '10', lng: '20', address: '' };
  it('accepts valid input and omits a blank address', () => {
    expect(validateLocationDraft(ok)).toEqual({ ok: true, payload: { name: 'A', lat: 10, lng: 20 } });
  });
  it.each([
    [{ ...ok, name: '  ' }, 'name'],
    [{ ...ok, name: 'x'.repeat(101) }, 'too long'],
    [{ ...ok, lat: '' }, 'Latitude'],
    [{ ...ok, lat: '91' }, 'Latitude'],
    [{ ...ok, lng: 'abc' }, 'Longitude'],
    [{ ...ok, lng: '181' }, 'Longitude'],
    [{ ...ok, address: 'x'.repeat(301) }, 'Address'],
  ])('rejects %j', (d, msg) => {
    const r = validateLocationDraft(d as any);
    expect(r.ok).toBe(false);
    expect((r as any).error).toContain(msg);
  });
});
