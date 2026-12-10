import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';

jest.mock('react-native-maps', () => {
  const React = require('react');
  const { View } = require('react-native');
  const MapView = (props: any) => React.createElement(View, { testID: 'map', onPress: props.onPress }, props.children);
  return { __esModule: true, default: MapView, Marker: (p: any) => React.createElement(View, { testID: 'marker' }, p.children), PROVIDER_GOOGLE: 'google' };
});
jest.mock('../services/api.ts', () => new Proxy({ __esModule: true }, { get: (t: any, k: string) => (k in t ? t[k] : (t[k] = jest.fn(() => Promise.resolve(k === 'getDriverJobs' ? { active: [], recent: [] } : [])))) }));

import * as api from '../services/api.ts';
import bookingReducer from '../store/slices/bookingSlice.ts';
import driverReducer from '../store/slices/driverSlice.ts';
import authReducer from '../store/slices/authSlice.ts';
import UserHome from '../components/user/UserHome.tsx';
import DriverDashboard from '../components/driver/DriverDashboard.tsx';
import DriverEarnings from '../components/driver/DriverEarnings.tsx';
import { LanguageContext } from '../context/LanguageContext.tsx';
import { ThemeProvider } from '../context/ThemeContext.tsx';
import { themes } from '../theme.ts';
import en from '../locales/en.json';

const t = (key: string, ...args: (string | number)[]) =>
  args.reduce<string>((acc, a, i) => acc.replace(`{${i}}`, String(a)), (en as Record<string, string>)[key] ?? key);
const walk = (n: any): string => (Array.isArray(n) ? n.map(walk).join(' ') : n && typeof n === 'object' ? (n.children ?? []).map(walk).join(' ') : typeof n === 'string' ? n : '');
const m = api as unknown as Record<string, jest.Mock>;
const NOW = Date.now();

const shipment = (over: any = {}) => ({
  id: 's1', status: 'PENDING', createdAt: new Date(NOW).toISOString(), updatedAt: new Date(NOW).toISOString(),
  pickupAddress: null, dropoffAddress: null, pickupLat: 1, pickupLng: 2, dropoffLat: 3, dropoffLng: 4, pickupTime: null,
  driver: null, chatId: null, fare: null, quote: null, payment: null, cargo: null, ...over,
});
const offer = (over: any = {}) => ({
  id: 'o1', status: 'PENDING', createdAt: new Date(NOW).toISOString(), driverName: 'Rashid', vehicle: { make: 'Suzuki', model: 'Bolan', year: 2020, category: null },
  terms: { amountMinor: 900000, currency: 'PKR', note: null, proposedBy: 'USER', proposedSchedule: null, expiresAt: new Date(NOW + 600000).toISOString(), expired: false }, ...over,
});

async function mount(ui: React.ReactElement, preloaded: any) {
  const store = configureStore({
    reducer: { auth: authReducer, booking: bookingReducer, driver: driverReducer },
    preloadedState: { auth: { account: { id: 'u1', mobile: '0', name: 'Hira', type: 'user' }, view: 'USER_HOME', status: 'succeeded', error: null }, ...preloaded } as any,
  });
  let renderer!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(
      <Provider store={store}>
        <LanguageContext.Provider value={{ language: 'en', setLanguage: jest.fn(), t, dir: 'ltr', isRTL: false, isLanguageLoaded: true } as any}>
          <ThemeProvider theme={themes.light}>{ui}</ThemeProvider>
        </LanguageContext.Provider>
      </Provider>,
    );
  });
  return { renderer, store, text: () => walk(renderer.toJSON()) };
}

const booking = (over: any = {}) => ({
  draft: { pickupAddress: '', dropoffAddress: '', pickupPin: null, dropoffPin: null, weightKg: '', description: '', vehicleCategoryId: null },
  pendingShipmentId: null, shipment: null, offers: [], handoverCodes: null, driverLocation: null, submitting: false, accepting: null,
  restoring: false, reviewSubmitted: false, categories: [], parsing: false, error: null, ...over,
});

beforeEach(() => {
  Object.values(m).forEach((fn) => typeof fn?.mockReset === 'function' && fn.mockReset());
  m.getMyShipments.mockResolvedValue([]);
  m.getVehicleCategories.mockResolvedValue([]);
  m.getDriverDashboard.mockResolvedValue({ isOnline: false, verificationStatus: 'APPROVED' });
  m.getDriverOpenOffers.mockResolvedValue([]);
  m.getDriverJobs.mockResolvedValue({ active: [], recent: [] });
  m.getLedgerBalance.mockResolvedValue({ balance: 0 });
  m.getMyShipment.mockResolvedValue(shipment());
  m.getShipmentOffers.mockResolvedValue([]);
  m.getHandoverCodes.mockResolvedValue(null);
  m.getLatestLocation.mockResolvedValue(null);
});

describe('UserHome across the journey', () => {
  const nav = { navigate: jest.fn() };

  it('starts on the booking form, with vehicle types when the server offers them', async () => {
    m.getVehicleCategories.mockResolvedValue([{ id: 'c1', name: 'Shehzore', minPayloadCapacity: 0, maxPayloadCapacity: 3000 }]);
    const ui = await mount(<UserHome navigation={nav} />, { booking: booking() });
    expect(ui.text()).toContain(t('request_offers'));
    expect(ui.text()).toContain('Shehzore');
    expect(ui.text()).toContain(t('any_vehicle'));
  });

  it('shows a draft error only once the customer has started filling the form, and offers to finish a half-created booking', async () => {
    const ui = await mount(<UserHome navigation={nav} />, { booking: booking({ pendingShipmentId: 's9', error: 'weight_required' }) });
    expect(ui.text()).toContain(t('finish_booking'));
    expect(ui.text()).toContain(t('weight_required'));
  });

  it('waits for offers, then lists live offers with the accept action', async () => {
    m.getMyShipment.mockResolvedValue(shipment({ quote: { amountMinor: 900000, currency: 'PKR', expiresAt: new Date(NOW + 600000).toISOString() } }));
    const waiting = await mount(<UserHome navigation={nav} />, { booking: booking({ shipment: shipment({ quote: { amountMinor: 900000, currency: 'PKR', expiresAt: 'x' } }) }) });
    expect(waiting.text()).toContain(t('waiting_for_offers'));
    m.getShipmentOffers.mockResolvedValue([offer()]);
    const offers = await mount(<UserHome navigation={nav} />, {
      booking: booking({ shipment: shipment({ quote: { amountMinor: 900000, currency: 'PKR', expiresAt: 'x' } }), offers: [offer()] }),
    });
    expect(offers.text()).toContain(t('choose_an_offer'));
    expect(offers.text()).toContain('Rashid');
    expect(offers.text()).toContain(t('accept_offer'));
  });

  it('shows the assigned driver, status and the pickup code while loading, plus chat when a chat exists', async () => {
    const s = shipment({ status: 'LOADING', driver: { accountId: 'd1', name: 'Rashid' }, chatId: 'c1', fare: { amountMinor: 900000, currency: 'PKR' } });
    m.getMyShipment.mockResolvedValue(s);
    m.getHandoverCodes.mockResolvedValue({ pickupCode: '123456', deliveryCode: '654321' });
    const ui = await mount(<UserHome navigation={nav} />, { booking: booking({ shipment: s, handoverCodes: { pickupCode: '123456', deliveryCode: '654321' } }) });
    expect(ui.text()).toContain(t('shipment_status_loading'));
    expect(ui.text()).toContain('123456');
    expect(ui.text()).toContain(t('chat'));
    expect(ui.text()).not.toContain('654321'); // only the code relevant right now is shown
  });

  it('shows the delivery code (with a share action) once in transit', async () => {
    const s = shipment({ status: 'IN_TRANSIT', driver: { accountId: 'd1', name: 'Rashid' } });
    m.getMyShipment.mockResolvedValue(s);
    m.getHandoverCodes.mockResolvedValue({ pickupCode: null, deliveryCode: '654321' });
    const ui = await mount(<UserHome navigation={nav} />, { booking: booking({ shipment: s, handoverCodes: { pickupCode: null, deliveryCode: '654321' } }) });
    expect(ui.text()).toContain('654321');
    expect(ui.text()).toContain(t('share_delivery_code'));
  });

  it('asks for a rating after delivery, and lets the customer start over after a failure', async () => {
    const delivered = shipment({ status: 'DELIVERED', driver: { accountId: 'd1', name: 'Rashid' } });
    m.getMyShipment.mockResolvedValue(delivered);
    const ui = await mount(<UserHome navigation={nav} />, { booking: booking({ shipment: delivered }) });
    expect(ui.text()).toContain(t('rate_your_trip'));
    const failed = shipment({ status: 'FAILED' });
    m.getMyShipment.mockResolvedValue(failed);
    const ui2 = await mount(<UserHome navigation={nav} />, { booking: booking({ shipment: failed }) });
    expect(ui2.text()).toContain(t('start_over'));
    expect(ui2.text()).toContain(t('shipment_status_failed'));
  });
});

describe('Driver screens', () => {
  const driverState = (over: any = {}) => ({
    isOnline: true, verificationStatus: 'APPROVED', documents: [], offers: [], jobs: { active: [], recent: [] },
    ledgerBalanceMinor: 0, loaded: true, loading: false, busy: null, error: null, ...over,
  });
  const authDriver = { account: { id: 'd1', mobile: '0', name: 'Tariq Mehmood', type: 'driver' }, view: 'DRIVER_HOME', status: 'succeeded', error: null };

  it('greets the driver and explains how to start when offline or when nothing has come in', async () => {
    m.getDriverDashboard.mockResolvedValue({ isOnline: false, verificationStatus: 'APPROVED' });
    const off = await mount(<DriverDashboard />, { auth: authDriver, driver: driverState({ isOnline: false }) });
    expect(off.text()).toContain('Tariq');
    expect(off.text()).toContain(t('go_online_to_receive_requests'));
    m.getDriverDashboard.mockResolvedValue({ isOnline: true, verificationStatus: 'APPROVED' });
    const on = await mount(<DriverDashboard />, { auth: authDriver, driver: driverState() });
    expect(on.text()).toContain(t('no_new_requests'));
  });

  it('lists real open offers with accept and propose actions', async () => {
    const o = { id: 'o1', status: 'PENDING', createdAt: 'x', pickupAddress: 'Gulberg', dropoffAddress: 'DHA', pickupLat: 1, pickupLng: 2, dropoffLat: 3, dropoffLng: 4, pickupTime: null,
      cargo: { type: 'GENERAL', weightKg: 800 }, terms: { amountMinor: 250000, currency: 'PKR', proposedBy: 'USER', proposedSchedule: null, expiresAt: new Date(NOW + 600000).toISOString() } };
    m.getDriverOpenOffers.mockResolvedValue([o]);
    const ui = await mount(<DriverDashboard />, { auth: authDriver, driver: driverState({ offers: [o] }) });
    expect(ui.text()).toContain('Gulberg');
    expect(ui.text()).toContain(t('accept'));
    expect(ui.text()).toContain(t('propose'));
    expect(ui.text()).toContain('800');
  });

  it('shows a pending-approval message instead of offers for an unapproved driver, and surfaces errors', async () => {
    m.getDriverDashboard.mockResolvedValue({ isOnline: false, verificationStatus: 'PENDING' });
    const ui = await mount(<DriverDashboard />, { auth: authDriver, driver: driverState({ verificationStatus: 'PENDING', isOnline: false, error: 'Could not load your dashboard' }) });
    expect(ui.text()).toContain(t('approval_pending_desc'));
    expect(ui.text()).toContain('Could not load your dashboard');
  });

  it('earnings shows the ledger balance in the driver\'s own currency and only delivered jobs', async () => {
    const job = (id: string, status: string) => ({ id, status, updatedAt: '2026-12-09T00:00:00Z', pickupAddress: 'Gulberg', fare: { amountMinor: 250000, currency: 'PKR' } });
    m.getDriverJobs.mockResolvedValue({ active: [], recent: [job('d1', 'DELIVERED'), job('c1', 'CANCELLED')] });
    m.getLedgerBalance.mockResolvedValue({ balance: 785000 });
    const ui = await mount(<DriverEarnings />, { auth: authDriver, driver: driverState({ ledgerBalanceMinor: 785000, jobs: { active: [], recent: [job('d1', 'DELIVERED'), job('c1', 'CANCELLED')] } }) });
    expect(ui.text()).toMatch(/7,850/);
    expect(ui.text()).toContain(t('trips_count', 1));
    m.getDriverJobs.mockResolvedValue({ active: [], recent: [] });
    m.getLedgerBalance.mockResolvedValue({ balance: 0 });
    const empty = await mount(<DriverEarnings />, { auth: authDriver, driver: driverState() });
    expect(empty.text()).toContain(t('no_recent_deliveries'));
  });
});
