import { describe, it, expect } from 'vitest';
import { formatMoney } from '../format';
import { buildKpis, describePlace, formatFare, formatSpend, shortId, statusBadge } from '../dashboard';
import type { ApiDashboard } from '@loadify/types';

const norm = (s: string) => s.replace(/ /g, ' ');

describe('formatMoney', () => {
  it('converts minor units using the currency exponent', () => {
    expect(norm(formatMoney(185000, 'PKR'))).toMatch(/1,850/);
    expect(norm(formatMoney(12345, 'USD', 'en-US'))).toBe('$123.45');
    expect(norm(formatMoney(500, 'JPY', 'en-US'))).toBe('¥500'); // JPY has no minor unit
    expect(norm(formatMoney(1234, 'KWD', 'en-US'))).toMatch(/1\.234/); // 3-decimal currency
  });

  it('keeps whole amounts compact and zero valid', () => {
    expect(norm(formatMoney(0, 'USD', 'en-US'))).toBe('$0');
    expect(norm(formatMoney(10000, 'USD', 'en-US'))).toBe('$100');
  });
});

describe('dashboard helpers', () => {
  it('shortId is stable and readable', () => {
    expect(shortId('3f2a9c1e-aaaa-4bbb-8ccc-123456789abc')).toBe('SHP-3F2A9C1E');
  });

  it('describePlace prefers the address, then coordinates, then a dash', () => {
    expect(describePlace('  Sundar Industrial Estate ', 31.5, 74.3)).toBe('Sundar Industrial Estate');
    expect(describePlace(null, 31.52049, 74.35871)).toBe('31.5205°, 74.3587°');
    expect(describePlace('   ', 1, 2)).toBe('1.0000°, 2.0000°');
    expect(describePlace(null, null, 74)).toBe('—');
    expect(describePlace(null, null, null)).toBe('—');
  });

  it('formatFare and formatSpend show a dash instead of inventing amounts', () => {
    expect(formatFare(null)).toBe('—');
    expect(norm(formatFare({ amountMinor: 12345, currency: 'USD' }))).toMatch(/123/);
    expect(formatSpend([])).toBe('—');
    expect(norm(formatSpend([{ currency: 'USD', amountMinor: 100 }, { currency: 'AED', amountMinor: 200 }]))).toContain(' + ');
  });

  it('statusBadge maps every server status and degrades gracefully for unknown ones', () => {
    for (const st of ['PENDING', 'ACCEPTED', 'DISPATCHED', 'ARRIVED', 'LOADING', 'IN_TRANSIT', 'DELIVERED', 'CANCELLED', 'FAILED']) {
      expect(statusBadge(st).label).not.toBe(st);
    }
    expect(statusBadge('DELIVERED').className).toContain('badge-success');
    expect(statusBadge('CANCELLED').className).toContain('badge-danger');
    expect(statusBadge('WHATEVER')).toEqual({ label: 'WHATEVER', className: 'badge badge-info' });
  });

  describe('buildKpis', () => {
    const base: ApiDashboard = {
      generatedAt: '2026-12-09T00:00:00Z',
      periodStartUtc: '2026-12-01T00:00:00Z',
      counts: { active: 3, scheduled: 2, deliveredLast30Days: 17 },
      nextScheduledPickup: '2026-12-20T08:00:00Z',
      spendThisMonth: [{ currency: 'USD', amountMinor: 250000 }],
      activeShipments: [],
      recentShipments: [],
    };

    it('reports only server-provided figures', () => {
      const k = buildKpis(base, (iso) => `<${iso}>`);
      expect(k.map((x) => x.label)).toEqual(['Active Shipments', 'Scheduled Jobs', 'Freight Spend This Month', 'Delivered (30 days)']);
      expect(k[0].value).toBe('3');
      expect(k[1]).toMatchObject({ value: '2', note: 'Next: <2026-12-20T08:00:00Z>' });
      expect(norm(k[2].value)).toMatch(/2,500/);
      expect(k[3].value).toBe('17');
    });

    it('does not claim an on-time rate (the server does not track one)', () => {
      expect(buildKpis(base, String).some((x) => /on-time/i.test(x.label))).toBe(false);
    });

    it('handles nothing scheduled and no spend', () => {
      const k = buildKpis({ ...base, nextScheduledPickup: null, spendThisMonth: [] }, String);
      expect(k[1].note).toBe('None scheduled');
      expect(k[2].value).toBe('—');
    });
  });
});
