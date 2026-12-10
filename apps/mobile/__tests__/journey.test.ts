import type { ApiCustomerShipment, ApiShipmentOffer } from '@loadify/types';
import {
  LIVE_STATUSES,
  codeToShow,
  draftToInput,
  emptyDraft,
  isFinished,
  journeyPhase,
  liveOffers,
  pickActiveShipment,
  statusKey,
  validateDraft,
} from '../services/journey.ts';

const NOW = new Date('2026-12-09T12:00:00Z').getTime();
const iso = (ms: number) => new Date(ms).toISOString();

const shipment = (over: Partial<ApiCustomerShipment> = {}): ApiCustomerShipment => ({
  id: 's1',
  status: 'PENDING',
  createdAt: iso(NOW - 60_000),
  updatedAt: iso(NOW - 60_000),
  pickupAddress: null, dropoffAddress: null, pickupLat: 1, pickupLng: 2, dropoffLat: 3, dropoffLng: 4, pickupTime: null,
  driver: null, chatId: null, fare: null,
  quote: { amountMinor: 900000, currency: 'PKR', expiresAt: iso(NOW + 600_000) },
  payment: null, cargo: null,
  ...over,
});

const offer = (over: Partial<ApiShipmentOffer> = {}, expiresInMs = 600_000): ApiShipmentOffer => ({
  id: 'o1', status: 'PENDING', createdAt: iso(NOW), driverName: 'Rashid', vehicle: null,
  terms: { amountMinor: 900000, currency: 'PKR', note: null, proposedBy: 'USER', proposedSchedule: null, expiresAt: iso(NOW + expiresInMs), expired: false },
  ...over,
});

describe('liveOffers', () => {
  it('keeps open offers that have not expired, judged against the clock (not the server flag)', () => {
    const stale = offer({ id: 'stale' }, -1000);
    stale.terms!.expired = false; // server flag may be old; the expiry instant decides
    const result = liveOffers([offer({ id: 'a' }), offer({ id: 'b', status: 'COUNTERED' }), stale], NOW);
    expect(result.map((o) => o.id)).toEqual(['a', 'b']);
  });

  it('drops accepted/rejected/expired-status offers and offers without terms', () => {
    const none = offer({ id: 'none' });
    none.terms = null;
    expect(liveOffers([offer({ status: 'ACCEPTED' }), offer({ status: 'REJECTED' }), offer({ status: 'EXPIRED' }), none], NOW)).toEqual([]);
  });
});

describe('journeyPhase', () => {
  it('is INPUT with no shipment', () => expect(journeyPhase(null, [], NOW)).toBe('INPUT'));

  it('asks to finish quoting a pending shipment that has no quote yet', () => {
    expect(journeyPhase(shipment({ quote: null }), [], NOW)).toBe('NEEDS_QUOTE');
  });

  it('waits for offers, then shows them when live ones exist', () => {
    expect(journeyPhase(shipment(), [], NOW)).toBe('AWAITING_OFFERS');
    expect(journeyPhase(shipment(), [offer({}, -1)], NOW)).toBe('AWAITING_OFFERS');
    expect(journeyPhase(shipment(), [offer()], NOW)).toBe('OFFERS');
  });

  it.each([['ACCEPTED'], ['DISPATCHED'], ['ARRIVED'], ['LOADING']])('treats %s as assigned', (s) => {
    expect(journeyPhase(shipment({ status: s }), [], NOW)).toBe('ASSIGNED');
  });

  it('maps in-transit, delivered and ended shipments', () => {
    expect(journeyPhase(shipment({ status: 'IN_TRANSIT' }), [], NOW)).toBe('IN_TRANSIT');
    expect(journeyPhase(shipment({ status: 'DELIVERED' }), [], NOW)).toBe('DELIVERED');
    expect(journeyPhase(shipment({ status: 'CANCELLED' }), [], NOW)).toBe('ENDED');
    expect(journeyPhase(shipment({ status: 'FAILED' }), [], NOW)).toBe('ENDED');
  });
});

describe('pickActiveShipment (resume after restart)', () => {
  it('returns the newest live shipment and ignores finished ones', () => {
    const list = [
      shipment({ id: 'old-delivered', status: 'DELIVERED', createdAt: iso(NOW - 5000) }),
      shipment({ id: 'live-old', status: 'IN_TRANSIT', createdAt: iso(NOW - 90_000) }),
      shipment({ id: 'live-new', status: 'ACCEPTED', createdAt: iso(NOW - 30_000) }),
    ];
    expect(pickActiveShipment(list, NOW)!.id).toBe('live-new');
  });

  it('resumes a recent pending shipment but not one abandoned for over a day', () => {
    expect(pickActiveShipment([shipment({ id: 'recent' })], NOW)!.id).toBe('recent');
    expect(pickActiveShipment([shipment({ id: 'abandoned', createdAt: iso(NOW - 25 * 3600_000) })], NOW)).toBeNull();
  });

  it('returns null when nothing is in progress', () => {
    expect(pickActiveShipment([], NOW)).toBeNull();
    expect(pickActiveShipment([shipment({ status: 'CANCELLED' }), shipment({ status: 'DELIVERED' })], NOW)).toBeNull();
  });

  it('covers every live status', () => {
    for (const status of LIVE_STATUSES) expect(pickActiveShipment([shipment({ status })], NOW)).not.toBeNull();
  });
});

describe('status helpers', () => {
  it('builds translation keys and knows finished statuses', () => {
    expect(statusKey('IN_TRANSIT')).toBe('shipment_status_in_transit');
    expect(isFinished('DELIVERED')).toBe(true);
    expect(isFinished('FAILED')).toBe(true);
    expect(isFinished('IN_TRANSIT')).toBe(false);
  });
});

describe('booking draft', () => {
  const valid = () => ({
    ...emptyDraft(),
    pickupPin: { lat: 31.52, lng: 74.35 },
    dropoffPin: { lat: 24.86, lng: 67.0 },
    weightKg: '2400',
  });

  it('requires both pins and a positive weight; addresses and description are optional', () => {
    expect(validateDraft(valid())).toEqual({ ok: true, errors: {} });
    const res = validateDraft(emptyDraft());
    expect(res.ok).toBe(false);
    expect(res.errors).toEqual({ pickup: 'pickup_pin_required', dropoff: 'dropoff_pin_required', weight: 'weight_required' });
  });

  it.each([['0'], ['-5'], ['abc'], ['   '], ['']])('rejects weight %j', (w) => {
    expect(validateDraft({ ...valid(), weightKg: w }).errors.weight).toBe('weight_required');
  });

  it('rejects absurd weights', () => {
    expect(validateDraft({ ...valid(), weightKg: '50001' }).errors.weight).toBe('weight_too_large');
    expect(validateDraft({ ...valid(), weightKg: '50000' }).ok).toBe(true);
  });

  it('builds the API request from the draft, trimming text and omitting blanks', () => {
    expect(draftToInput({ ...valid(), pickupAddress: '  Plot 4, SITE ', dropoffAddress: '   ', description: ' Textile ' })).toEqual({
      pickupLat: 31.52, pickupLng: 74.35, dropoffLat: 24.86, dropoffLng: 67.0,
      pickupAddress: 'Plot 4, SITE',
      cargo: { weight: 2400, cargoType: 'GENERAL', description: 'Textile' },
    });
    const bare = draftToInput(valid());
    expect(bare).not.toHaveProperty('pickupAddress');
    expect(bare).not.toHaveProperty('dropoffAddress');
    expect(bare.cargo).toEqual({ weight: 2400, cargoType: 'GENERAL' });
  });

  it('refuses to build a request from an invalid draft', () => {
    expect(() => draftToInput(emptyDraft())).toThrow('not valid');
  });
});

describe('codeToShow', () => {
  const s = shipment({ status: 'ACCEPTED' });
  it('shows the pickup code first, then the delivery code, and nothing without codes', () => {
    expect(codeToShow(s, { pickupCode: '111111', deliveryCode: '222222' })).toEqual({ kind: 'pickup', code: '111111' });
    expect(codeToShow(s, { pickupCode: null, deliveryCode: '222222' })).toEqual({ kind: 'delivery', code: '222222' });
    expect(codeToShow(s, { pickupCode: null, deliveryCode: null })).toBeNull();
    expect(codeToShow(s, null)).toBeNull();
  });
});

describe('pinsFromParsed (AI output is untrusted)', () => {
  const { pinsFromParsed } = require('../services/journey.ts');
  it('accepts plausible coordinate pairs only', () => {
    expect(pinsFromParsed({ pickupLat: 1, pickupLng: 2, dropoffLat: 3, dropoffLng: 4 })).toEqual({ pickup: { lat: 1, lng: 2 }, dropoff: { lat: 3, lng: 4 } });
    expect(pinsFromParsed(null)).toBeNull();
    expect(pinsFromParsed({ pickupLat: 1, pickupLng: 2 })).toBeNull();
    expect(pinsFromParsed({ pickupLat: 0, pickupLng: 181, dropoffLat: 3, dropoffLng: 4 })).toBeNull();
    expect(pinsFromParsed({ pickupLat: Infinity, pickupLng: 2, dropoffLat: 3, dropoffLng: 4 })).toBeNull();
  });

  it('carries the chosen vehicle type into the create request', () => {
    const d = { ...emptyDraft(), pickupPin: { lat: 1, lng: 2 }, dropoffPin: { lat: 3, lng: 4 }, weightKg: '10', vehicleCategoryId: 'c1' };
    expect(draftToInput(d).vehicleCategoryId).toBe('c1');
    expect(draftToInput({ ...d, vehicleCategoryId: null })).not.toHaveProperty('vehicleCategoryId');
  });
});
