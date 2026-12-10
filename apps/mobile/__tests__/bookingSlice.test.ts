import { configureStore } from '@reduxjs/toolkit';

jest.mock('../services/api.ts', () => ({
  createShipment: jest.fn(),
  requestQuote: jest.fn(),
  confirmShipment: jest.fn(),
  getMyShipments: jest.fn(),
  getMyShipment: jest.fn(),
  getShipmentOffers: jest.fn(),
  userAcceptOffer: jest.fn(),
  getHandoverCodes: jest.fn(),
  getLatestLocation: jest.fn(),
  createReview: jest.fn(),
  getVehicleCategories: jest.fn(),
  parseBookingPrompt: jest.fn(),
}));

import * as api from '../services/api.ts';
import reducer, {
  acceptOffer,
  fillFromPrompt,
  loadCategories,
  messageOf,
  refreshJourney,
  resetBooking,
  restoreJourney,
  setDescription,
  setDropoffAddress,
  setPickupAddress,
  setPin,
  setVehicleCategory,
  setWeightKg,
  submitBooking,
  submitReview,
} from '../store/slices/bookingSlice.ts';

const m = api as unknown as Record<string, jest.Mock>;
const makeStore = () => configureStore({ reducer: { booking: reducer } });
const NOW = Date.now();
const iso = (ms: number) => new Date(ms).toISOString();

const shipment = (over: any = {}) => ({
  id: 's1', status: 'PENDING', createdAt: iso(NOW - 1000), updatedAt: iso(NOW),
  pickupAddress: null, dropoffAddress: null, pickupLat: 1, pickupLng: 2, dropoffLat: 3, dropoffLng: 4, pickupTime: null,
  driver: null, chatId: null, fare: null,
  quote: { amountMinor: 900000, currency: 'PKR', expiresAt: iso(NOW + 600000) },
  payment: null, cargo: null,
  ...over,
});

function fillDraft(store: ReturnType<typeof makeStore>) {
  store.dispatch(setPin({ which: 'pickup', pin: { lat: 31.5, lng: 74.3 } }));
  store.dispatch(setPin({ which: 'dropoff', pin: { lat: 24.8, lng: 67 } }));
  store.dispatch(setWeightKg('2400'));
}

beforeEach(() => {
  Object.values(m).forEach((fn) => typeof fn?.mockReset === 'function' && fn.mockReset());
});

describe('messageOf', () => {
  it('prefers the API message, then the first validation message, then the error text, then the fallback', () => {
    expect(messageOf({ response: { data: { message: 'Invalid OTP' } } }, 'fb')).toBe('Invalid OTP');
    expect(messageOf({ response: { data: { message: ['a is required', 'b'] } } }, 'fb')).toBe('a is required');
    expect(messageOf(new Error('Network Error'), 'fb')).toBe('Network Error');
    expect(messageOf({}, 'fb')).toBe('fb');
  });
});

describe('draft editing', () => {
  it('stores addresses, pins, weight and description', () => {
    const s = makeStore();
    s.dispatch(setPickupAddress('Plot 4'));
    s.dispatch(setDropoffAddress('SITE'));
    s.dispatch(setPin({ which: 'pickup', pin: { lat: 1, lng: 2 } }));
    s.dispatch(setPin({ which: 'dropoff', pin: { lat: 3, lng: 4 } }));
    s.dispatch(setWeightKg('50'));
    s.dispatch(setDescription('boxes'));
    expect(s.getState().booking.draft).toEqual({
      pickupAddress: 'Plot 4', dropoffAddress: 'SITE', pickupPin: { lat: 1, lng: 2 }, dropoffPin: { lat: 3, lng: 4 }, weightKg: '50', description: 'boxes', vehicleCategoryId: null,
    });
  });

  it('forgets a half-created shipment as soon as the draft changes, so edits never reuse an outdated shipment', () => {
    const s = makeStore();
    s.dispatch({ type: submitBooking.rejected.type, payload: { message: 'x', shipmentId: 'old' }, meta: { arg: undefined }, error: {} });
    expect(s.getState().booking.pendingShipmentId).toBe('old');
    for (const edit of [setPickupAddress('a'), setDropoffAddress('b'), setPin({ which: 'pickup', pin: { lat: 1, lng: 1 } }), setWeightKg('9'), setDescription('d'), setVehicleCategory('c')]) {
      s.dispatch({ type: submitBooking.rejected.type, payload: { message: 'x', shipmentId: 'old' }, meta: { arg: undefined }, error: {} });
      s.dispatch(edit);
      expect(s.getState().booking.pendingShipmentId).toBeNull();
    }
  });
});

describe('submitBooking', () => {
  it('creates, quotes and confirms in order, then holds the server shipment and clears the draft', async () => {
    m.createShipment.mockResolvedValue({ id: 's1' });
    m.requestQuote.mockResolvedValue({});
    m.confirmShipment.mockResolvedValue({});
    m.getMyShipment.mockResolvedValue(shipment());
    const s = makeStore();
    fillDraft(s);
    s.dispatch(setPickupAddress('  Plot 4 '));
    await s.dispatch(submitBooking());

    expect(m.createShipment).toHaveBeenCalledWith({
      pickupLat: 31.5, pickupLng: 74.3, dropoffLat: 24.8, dropoffLng: 67, pickupAddress: 'Plot 4',
      cargo: { weight: 2400, cargoType: 'GENERAL' },
    });
    const order = [m.createShipment, m.requestQuote, m.confirmShipment, m.getMyShipment].map((f) => f.mock.invocationCallOrder[0]);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(m.requestQuote).toHaveBeenCalledWith('s1');
    expect(m.confirmShipment).toHaveBeenCalledWith('s1');
    const st = s.getState().booking;
    expect(st.shipment!.id).toBe('s1');
    expect(st.submitting).toBe(false);
    expect(st.pendingShipmentId).toBeNull();
    expect(st.draft.weightKg).toBe('');
    expect(st.error).toBeNull();
  });

  it('refuses an invalid draft without touching the network', async () => {
    const s = makeStore();
    await s.dispatch(submitBooking());
    expect(m.createShipment).not.toHaveBeenCalled();
    expect(s.getState().booking.error).toBe('pickup_pin_required');
    expect(s.getState().booking.submitting).toBe(false);
  });

  it('shows the server message when creating fails and remembers nothing', async () => {
    m.createShipment.mockRejectedValue({ response: { data: { message: 'pickupLat must not be greater than 90' } } });
    const s = makeStore();
    fillDraft(s);
    await s.dispatch(submitBooking());
    expect(s.getState().booking.error).toBe('pickupLat must not be greater than 90');
    expect(s.getState().booking.pendingShipmentId).toBeNull();
    expect(m.requestQuote).not.toHaveBeenCalled();
  });

  it('on a failure after creation keeps the shipment id, and the retry resumes at the quote step without creating a second shipment', async () => {
    m.createShipment.mockResolvedValue({ id: 's1' });
    m.requestQuote.mockRejectedValueOnce(new Error('Network Error'));
    const s = makeStore();
    fillDraft(s);
    await s.dispatch(submitBooking());
    expect(s.getState().booking.error).toBe('Network Error');
    expect(s.getState().booking.pendingShipmentId).toBe('s1');
    expect(s.getState().booking.draft.weightKg).toBe('2400'); // the user's input is kept

    m.requestQuote.mockResolvedValue({});
    m.confirmShipment.mockResolvedValue({});
    m.getMyShipment.mockResolvedValue(shipment());
    await s.dispatch(submitBooking());
    expect(m.createShipment).toHaveBeenCalledTimes(1);
    expect(m.requestQuote).toHaveBeenCalledTimes(2);
    expect(m.requestQuote).toHaveBeenLastCalledWith('s1');
    expect(s.getState().booking.shipment!.id).toBe('s1');
    expect(s.getState().booking.pendingShipmentId).toBeNull();
  });

  it('can resume a pending shipment even if the draft is no longer valid', async () => {
    m.requestQuote.mockResolvedValue({});
    m.confirmShipment.mockResolvedValue({});
    m.getMyShipment.mockResolvedValue(shipment());
    const s = makeStore();
    s.dispatch({ type: submitBooking.rejected.type, payload: { message: 'x', shipmentId: 's1' }, meta: { arg: undefined }, error: {} });
    await s.dispatch(submitBooking());
    expect(m.createShipment).not.toHaveBeenCalled();
    expect(s.getState().booking.shipment!.id).toBe('s1');
  });

  it('flags submitting while in flight', async () => {
    let release!: (v: unknown) => void;
    m.createShipment.mockReturnValue(new Promise((r) => (release = r)));
    const s = makeStore();
    fillDraft(s);
    const p = s.dispatch(submitBooking());
    expect(s.getState().booking.submitting).toBe(true);
    release({ id: 's1' });
    m.requestQuote.mockResolvedValue({});
    m.confirmShipment.mockResolvedValue({});
    m.getMyShipment.mockResolvedValue(shipment());
    await p;
    expect(s.getState().booking.submitting).toBe(false);
  });
});

describe('refreshJourney', () => {
  it('while awaiting offers: fetches the shipment and its offers only', async () => {
    m.getMyShipment.mockResolvedValue(shipment());
    m.getShipmentOffers.mockResolvedValue([{ id: 'o1' }]);
    const s = makeStore();
    await s.dispatch(refreshJourney('s1'));
    expect(m.getShipmentOffers).toHaveBeenCalledWith('s1');
    expect(m.getHandoverCodes).not.toHaveBeenCalled();
    expect(m.getLatestLocation).not.toHaveBeenCalled();
    expect(s.getState().booking.offers).toEqual([{ id: 'o1' }]);
  });

  it('does not ask for offers before the shipment has a quote', async () => {
    m.getMyShipment.mockResolvedValue(shipment({ quote: null }));
    await makeStore().dispatch(refreshJourney('s1'));
    expect(m.getShipmentOffers).not.toHaveBeenCalled();
  });

  it('once assigned: fetches codes and the driver location, not offers', async () => {
    m.getMyShipment.mockResolvedValue(shipment({ status: 'ACCEPTED', driver: { accountId: 'd1', name: 'Rashid' } }));
    m.getHandoverCodes.mockResolvedValue({ pickupCode: '111111', deliveryCode: '222222' });
    m.getLatestLocation.mockResolvedValue({ shipmentId: 's1', lat: 31.5, lng: 74.3 });
    const s = makeStore();
    await s.dispatch(refreshJourney('s1'));
    expect(m.getShipmentOffers).not.toHaveBeenCalled();
    const st = s.getState().booking;
    expect(st.handoverCodes).toEqual({ pickupCode: '111111', deliveryCode: '222222' });
    expect(st.driverLocation).toMatchObject({ lat: 31.5, lng: 74.3 });
    expect(st.offers).toEqual([]);
  });

  it('keeps the shipment when the codes or the location cannot be loaded', async () => {
    m.getMyShipment.mockResolvedValue(shipment({ status: 'IN_TRANSIT' }));
    m.getHandoverCodes.mockRejectedValue(new Error('403'));
    m.getLatestLocation.mockRejectedValue(new Error('500'));
    const s = makeStore();
    await s.dispatch(refreshJourney('s1'));
    const st = s.getState().booking;
    expect(st.shipment!.status).toBe('IN_TRANSIT');
    expect(st.handoverCodes).toBeNull();
    expect(st.driverLocation).toBeNull();
    expect(st.error).toBeNull();
  });

  it('does not look up codes or location for a finished shipment', async () => {
    m.getMyShipment.mockResolvedValue(shipment({ status: 'DELIVERED' }));
    const s = makeStore();
    await s.dispatch(refreshJourney('s1'));
    expect(m.getHandoverCodes).not.toHaveBeenCalled();
    expect(s.getState().booking.shipment!.status).toBe('DELIVERED');
  });

  it('surfaces a failed refresh without discarding what is already shown', async () => {
    m.getMyShipment.mockResolvedValueOnce(shipment({ status: 'ACCEPTED' }));
    m.getHandoverCodes.mockResolvedValue(null);
    m.getLatestLocation.mockResolvedValue(null);
    const s = makeStore();
    await s.dispatch(refreshJourney('s1'));
    m.getMyShipment.mockRejectedValueOnce({ response: { data: { message: 'offline' } } });
    await s.dispatch(refreshJourney('s1'));
    expect(s.getState().booking.error).toBe('offline');
    expect(s.getState().booking.shipment!.id).toBe('s1');
  });
});

describe('acceptOffer', () => {
  it('accepts the offer, then refreshes the journey', async () => {
    m.getMyShipment.mockResolvedValueOnce(shipment()).mockResolvedValue(shipment({ status: 'ACCEPTED', driver: { accountId: 'd1', name: 'Rashid' } }));
    m.getShipmentOffers.mockResolvedValue([]);
    m.userAcceptOffer.mockResolvedValue({ id: 's1', status: 'ACCEPTED' });
    m.getHandoverCodes.mockResolvedValue({ pickupCode: '1', deliveryCode: '2' });
    m.getLatestLocation.mockResolvedValue(null);
    const s = makeStore();
    await s.dispatch(refreshJourney('s1'));
    await s.dispatch(acceptOffer('o1'));
    expect(m.userAcceptOffer).toHaveBeenCalledWith('o1');
    expect(s.getState().booking.shipment!.status).toBe('ACCEPTED');
    expect(s.getState().booking.accepting).toBeNull();
  });

  it('reports a lost race / expiry from the server and clears the busy flag', async () => {
    m.userAcceptOffer.mockRejectedValue({ response: { data: { message: 'This offer version has expired' } } });
    const s = makeStore();
    await s.dispatch(acceptOffer('o1'));
    expect(s.getState().booking.error).toBe('This offer version has expired');
    expect(s.getState().booking.accepting).toBeNull();
  });

  it('marks the offer being accepted while in flight', async () => {
    let release!: (v: unknown) => void;
    m.userAcceptOffer.mockReturnValue(new Promise((r) => (release = r)));
    const s = makeStore();
    const p = s.dispatch(acceptOffer('o9'));
    expect(s.getState().booking.accepting).toBe('o9');
    release({});
    await p;
  });
});

describe('restoreJourney', () => {
  it('resumes the newest in-progress shipment from the server', async () => {
    m.getMyShipments.mockResolvedValue([shipment({ id: 'done', status: 'DELIVERED' }), shipment({ id: 'live', status: 'IN_TRANSIT', createdAt: iso(NOW - 5000) })]);
    m.getMyShipment.mockResolvedValue(shipment({ id: 'live', status: 'IN_TRANSIT' }));
    m.getHandoverCodes.mockResolvedValue(null);
    m.getLatestLocation.mockResolvedValue(null);
    const s = makeStore();
    await s.dispatch(restoreJourney());
    expect(m.getMyShipment).toHaveBeenCalledWith('live');
    expect(s.getState().booking.shipment!.id).toBe('live');
    expect(s.getState().booking.restoring).toBe(false);
  });

  it('starts fresh when nothing is in progress', async () => {
    m.getMyShipments.mockResolvedValue([shipment({ status: 'DELIVERED' })]);
    const s = makeStore();
    await s.dispatch(restoreJourney());
    expect(m.getMyShipment).not.toHaveBeenCalled();
    expect(s.getState().booking.shipment).toBeNull();
  });

  it('reports a failed lookup', async () => {
    m.getMyShipments.mockRejectedValue(new Error('Network Error'));
    const s = makeStore();
    await s.dispatch(restoreJourney());
    expect(s.getState().booking.error).toBe('Network Error');
    expect(s.getState().booking.restoring).toBe(false);
  });
});

describe('submitReview', () => {
  async function withDriver() {
    m.getMyShipment.mockResolvedValue(shipment({ status: 'DELIVERED', driver: { accountId: 'driver-acct', name: 'Rashid' } }));
    const s = makeStore();
    await s.dispatch(refreshJourney('s1'));
    return s;
  }

  it('reviews the real shipment and the driver\'s account (not the driver id twice)', async () => {
    m.createReview.mockResolvedValue({});
    const s = await withDriver();
    await s.dispatch(submitReview({ rating: 5, comment: 'Great' }));
    expect(m.createReview).toHaveBeenCalledWith({ shipmentId: 's1', revieweeId: 'driver-acct', rating: 5, comment: 'Great' });
    expect(s.getState().booking.reviewSubmitted).toBe(true);
  });

  it('shows the server error and does not claim success', async () => {
    m.createReview.mockRejectedValue({ response: { data: { message: 'Can only review completed/delivered shipments' } } });
    const s = await withDriver();
    await s.dispatch(submitReview({ rating: 4 }));
    expect(s.getState().booking.reviewSubmitted).toBe(false);
    expect(s.getState().booking.error).toBe('Can only review completed/delivered shipments');
  });

  it('refuses when there is no driver to review', async () => {
    const s = makeStore();
    await s.dispatch(submitReview({ rating: 5 }));
    expect(m.createReview).not.toHaveBeenCalled();
    expect(s.getState().booking.error).toMatch(/no driver/);
  });
});

describe('resetBooking', () => {
  it('returns to a clean state', async () => {
    m.getMyShipment.mockResolvedValue(shipment({ status: 'DELIVERED' }));
    const s = makeStore();
    fillDraft(s);
    await s.dispatch(refreshJourney('s1'));
    s.dispatch(resetBooking());
    const st = s.getState().booking;
    expect(st.shipment).toBeNull();
    expect(st.draft.weightKg).toBe('');
    expect(st.error).toBeNull();
  });
});

describe('vehicle type and AI prompt', () => {
  beforeEach(() => Object.values(m).forEach((fn) => typeof fn?.mockReset === 'function' && fn.mockReset()));

  it('loads categories, and an outage just means "any vehicle" rather than an error', async () => {
    m.getVehicleCategories.mockResolvedValue([{ id: 'c1', name: 'Shehzore', minPayloadCapacity: 0, maxPayloadCapacity: 3000 }]);
    const s = makeStore();
    await s.dispatch(loadCategories());
    expect(s.getState().booking.categories).toHaveLength(1);
    m.getVehicleCategories.mockRejectedValue(new Error('down'));
    await s.dispatch(loadCategories());
    expect(s.getState().booking.categories).toEqual([]);
    expect(s.getState().booking.error).toBeNull();
  });

  it('sends the chosen category when creating the shipment, and nothing when none is chosen', async () => {
    m.createShipment.mockResolvedValue({ id: 's1' });
    m.requestQuote.mockResolvedValue({});
    m.confirmShipment.mockResolvedValue({});
    m.getMyShipment.mockResolvedValue(shipment());
    const fill = (s: ReturnType<typeof makeStore>) => {
      s.dispatch(setPin({ which: 'pickup', pin: { lat: 1, lng: 2 } }));
      s.dispatch(setPin({ which: 'dropoff', pin: { lat: 3, lng: 4 } }));
      s.dispatch(setWeightKg('500'));
    };
    const a = makeStore(); fill(a); a.dispatch(setVehicleCategory('c1'));
    await a.dispatch(submitBooking());
    expect(m.createShipment.mock.calls[0][0]).toMatchObject({ vehicleCategoryId: 'c1' });
    const b = makeStore(); fill(b);
    await b.dispatch(submitBooking());
    expect(m.createShipment.mock.calls[1][0]).not.toHaveProperty('vehicleCategoryId');
  });

  it('changing the category after a failed attempt starts a fresh shipment rather than resuming a stale one', async () => {
    const s = makeStore();
    s.dispatch(setPin({ which: 'pickup', pin: { lat: 1, lng: 2 } }));
    s.dispatch(setPin({ which: 'dropoff', pin: { lat: 3, lng: 4 } }));
    s.dispatch(setWeightKg('500'));
    m.createShipment.mockResolvedValue({ id: 'stale' });
    m.requestQuote.mockRejectedValue(new Error('x'));
    await s.dispatch(submitBooking());
    expect(s.getState().booking.pendingShipmentId).toBe('stale');
    s.dispatch(setVehicleCategory('c2'));
    expect(s.getState().booking.pendingShipmentId).toBeNull();
  });

  it('fills only the pins from a valid parse; never books, prices or touches the other fields', async () => {
    m.parseBookingPrompt.mockResolvedValue({ pickupLat: 31.5, pickupLng: 74.3, dropoffLat: 24.8, dropoffLng: 67, cargoType: 'GENERAL', serviceLevel: 'STANDARD' });
    const s = makeStore();
    s.dispatch(setWeightKg('250'));
    await s.dispatch(fillFromPrompt('  Move furniture from Lahore to Karachi '));
    expect(m.parseBookingPrompt).toHaveBeenCalledWith('Move furniture from Lahore to Karachi');
    const b = s.getState().booking;
    expect(b.draft.pickupPin).toEqual({ lat: 31.5, lng: 74.3 });
    expect(b.draft.dropoffPin).toEqual({ lat: 24.8, lng: 67 });
    expect(b.draft.weightKg).toBe('250');
    expect(b.parsing).toBe(false);
    expect(m.createShipment).not.toHaveBeenCalled();
  });

  it.each([
    ['not an object', 'nope'],
    ['missing drop-off', { pickupLat: 1, pickupLng: 2 }],
    ['string coordinates', { pickupLat: '1', pickupLng: '2', dropoffLat: '3', dropoffLng: '4' }],
    ['out of range', { pickupLat: 95, pickupLng: 2, dropoffLat: 3, dropoffLng: 4 }],
    ['NaN', { pickupLat: NaN, pickupLng: 2, dropoffLat: 3, dropoffLng: 4 }],
  ])('rejects untrusted AI output (%s) and leaves the pins alone', async (_n, payload) => {
    m.parseBookingPrompt.mockResolvedValue(payload);
    const s = makeStore();
    await s.dispatch(fillFromPrompt('Lahore to Karachi please'));
    expect(s.getState().booking.draft.pickupPin).toBeNull();
    expect(s.getState().booking.error).toBe('ai_parse_failed');
  });

  it('shows the server\'s reason when parsing is refused', async () => {
    m.parseBookingPrompt.mockRejectedValue({ response: { data: { message: 'Ambiguous locations.' } } });
    const s = makeStore();
    await s.dispatch(fillFromPrompt('somewhere to elsewhere'));
    expect(s.getState().booking.error).toBe('Ambiguous locations.');
    expect(s.getState().booking.parsing).toBe(false);
  });
});
