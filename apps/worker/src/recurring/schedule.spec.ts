import { MIN_INTERVAL_MINUTES, isValidTimeZone, nextRunAfter, validateSchedule } from './schedule.js';
import { RowError, parseLeadHours, parseShipmentRow } from './shipment-row.js';

describe('schedule (local time semantics across DST)', () => {
  it('fires at the same local hour on both sides of a US spring-forward change', () => {
    // New York springs forward on 2027-03-14: 09:00 local is UTC-5 before and UTC-4 after.
    const before = nextRunAfter('0 9 * * *', 'America/New_York', new Date('2027-03-13T00:00:00Z'));
    const after = nextRunAfter('0 9 * * *', 'America/New_York', new Date('2027-03-14T00:00:00Z'));
    expect(before.toISOString()).toBe('2027-03-13T14:00:00.000Z');
    expect(after.toISOString()).toBe('2027-03-14T13:00:00.000Z');
  });

  it('evaluates in the given zone, not UTC (Karachi has no DST, UTC+5)', () => {
    expect(nextRunAfter('0 9 * * *', 'Asia/Karachi', new Date('2026-12-10T00:00:00Z')).toISOString()).toBe('2026-12-10T04:00:00.000Z');
  });

  it('never fires twice for a time repeated by a fall-back change', () => {
    const first = nextRunAfter('30 1 * * *', 'America/New_York', new Date('2026-11-01T00:00:00Z'));
    const second = nextRunAfter('30 1 * * *', 'America/New_York', first);
    expect(second.getTime() - first.getTime()).toBeGreaterThanOrEqual(20 * 3_600_000);
  });

  it('accepts sensible schedules and returns the first occurrence', () => {
    expect(validateSchedule('0 9 * * 1', 'Asia/Karachi', new Date('2026-12-10T00:00:00Z')).getUTCDay()).toBe(1);
  });

  it.each([
    ['too frequent', '*/5 * * * *', 'Asia/Karachi', 'more often than'],
    ['six fields', '0 0 9 * * 1', 'Asia/Karachi', '5-field'],
    ['garbage', 'hello there you all folks', 'Asia/Karachi', 'Invalid cron'],
    ['bad zone', '0 9 * * 1', 'Mars/Base', 'time zone'],
  ])('rejects %s', (_n, cron, tz, msg) => {
    expect(() => validateSchedule(cron, tz)).toThrow(msg);
  });

  it('knows real time zones', () => {
    expect(isValidTimeZone('Asia/Karachi')).toBe(true);
    expect(isValidTimeZone('')).toBe(false);
    expect(isValidTimeZone(5)).toBe(false);
    expect(MIN_INTERVAL_MINUTES).toBe(60);
  });
});

describe('payload (untrusted at run time)', () => {
  const ok = { pickupLat: 31.5, pickupLng: 74.3, dropoffLat: 24.8, dropoffLng: 67, cargoWeightKg: 500 };
  it('accepts a valid payload and reads leadHours with a default', () => {
    expect(parseShipmentRow(ok).cargoProfile?.create.weight).toBe(500);
    expect(parseLeadHours({})).toBe(24);
    expect(parseLeadHours({ leadHours: 2 })).toBe(2);
  });
  it.each([null, 'x', { ...ok, pickupLat: 'abc' }, { ...ok, pickupLat: 95 }, { ...ok, dropoffLng: undefined }, { ...ok, cargoWeightKg: 99999 }])('rejects %j', (bad) => {
    expect(() => parseShipmentRow(bad)).toThrow(RowError);
  });
  it('rejects absurd lead times', () => {
    expect(() => parseLeadHours({ leadHours: -1 })).toThrow(RowError);
    expect(() => parseLeadHours({ leadHours: 100000 })).toThrow(RowError);
  });
});
