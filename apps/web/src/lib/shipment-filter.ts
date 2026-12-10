import type { ApiDashboardShipment } from '@loadify/types';
import { describePlace, shortId } from './dashboard';

export const STATUS_FILTERS = ['ALL', 'PENDING', 'ACCEPTED', 'DISPATCHED', 'ARRIVED', 'LOADING', 'IN_TRANSIT', 'DELIVERED', 'CANCELLED', 'FAILED'] as const;

/** Case-insensitive search over id, addresses, driver and cargo; exact match on status ("ALL" keeps everything). */
export function filterShipments(rows: ApiDashboardShipment[], status: string, search: string): ApiDashboardShipment[] {
  const q = search.trim().toLowerCase();
  return rows.filter((s) => {
    if (status !== 'ALL' && s.status !== status) return false;
    if (!q) return true;
    const hay = [
      shortId(s.id),
      s.id,
      describePlace(s.pickupAddress, s.pickupLat, s.pickupLng),
      describePlace(s.dropoffAddress, s.dropoffLat, s.dropoffLng),
      s.driverName ?? '',
      s.cargo?.type ?? '',
    ].join(' ').toLowerCase();
    return hay.includes(q);
  });
}
