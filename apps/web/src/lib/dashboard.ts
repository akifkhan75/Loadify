import type { ApiDashboard, ApiDashboardShipment } from '@loadify/types';
import { formatMoney } from './format';

export interface Kpi {
  label: string;
  value: string;
  note: string;
  icon: string;
}

export function shortId(id: string): string {
  return `SHP-${id.slice(0, 8).toUpperCase()}`;
}

/** Address when the shipment has one, otherwise its coordinates, otherwise a dash. */
export function describePlace(address: string | null, lat: number | null, lng: number | null): string {
  if (address && address.trim()) return address.trim();
  if (lat !== null && lng !== null) return `${lat.toFixed(4)}°, ${lng.toFixed(4)}°`;
  return '—';
}

export function formatFare(fare: ApiDashboardShipment['fare']): string {
  return fare ? formatMoney(fare.amountMinor, fare.currency) : '—';
}

export function formatSpend(spend: ApiDashboard['spendThisMonth']): string {
  if (spend.length === 0) return '—';
  return spend.map((s) => formatMoney(s.amountMinor, s.currency)).join(' + ');
}

const STATUS: Record<string, { label: string; tone: 'success' | 'info' | 'warning' | 'danger' }> = {
  PENDING: { label: 'Pending', tone: 'info' },
  ACCEPTED: { label: 'Accepted', tone: 'info' },
  DISPATCHED: { label: 'Driver En Route', tone: 'warning' },
  ARRIVED: { label: 'Driver Arrived', tone: 'warning' },
  LOADING: { label: 'Loading', tone: 'warning' },
  IN_TRANSIT: { label: 'In Transit', tone: 'info' },
  DELIVERED: { label: 'Delivered', tone: 'success' },
  CANCELLED: { label: 'Cancelled', tone: 'danger' },
  FAILED: { label: 'Failed', tone: 'danger' },
};

export function statusBadge(status: string): { label: string; className: string } {
  const s = STATUS[status] ?? { label: status, tone: 'info' as const };
  return { label: s.label, className: `badge badge-${s.tone}` };
}

export function buildKpis(d: ApiDashboard, formatDate: (iso: string) => string): Kpi[] {
  return [
    { label: 'Active Shipments', value: String(d.counts.active), note: 'In progress now', icon: '🚚' },
    {
      label: 'Scheduled Jobs',
      value: String(d.counts.scheduled),
      note: d.nextScheduledPickup ? `Next: ${formatDate(d.nextScheduledPickup)}` : 'None scheduled',
      icon: '📅',
    },
    { label: 'Freight Spend This Month', value: formatSpend(d.spendThisMonth), note: 'Paid and collected (UTC month)', icon: '💳' },
    { label: 'Delivered (30 days)', value: String(d.counts.deliveredLast30Days), note: 'Completed deliveries', icon: '✅' },
  ];
}
