import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';

jest.mock('../services/api.ts', () => ({
  getDriverDashboard: jest.fn(),
  setDriverOnline: jest.fn(),
  getDriverOpenOffers: jest.fn(),
  getDriverJobs: jest.fn(),
  getLedgerBalance: jest.fn(),
  getMyVerificationDocuments: jest.fn(),
  driverAcceptOffer: jest.fn(),
  driverCounterOffer: jest.fn(),
  transitionBooking: jest.fn(),
  submitProofOfPickup: jest.fn(),
  submitProofOfDelivery: jest.fn(),
  collectCash: jest.fn(),
  getChatMessages: jest.fn(),
  sendChatMessage: jest.fn(),
}));

import * as api from '../services/api.ts';
import driverReducer from '../store/slices/driverSlice.ts';
import authReducer from '../store/slices/authSlice.ts';
import DriverBookings from '../components/driver/DriverBookings.tsx';
import { LanguageContext } from '../context/LanguageContext.tsx';
import { ThemeProvider } from '../context/ThemeContext.tsx';
import { themes } from '../theme.ts';
import en from '../locales/en.json';

const t = (key: string, ...args: (string | number)[]) =>
  args.reduce<string>((acc, a, i) => acc.replace(`{${i}}`, String(a)), (en as Record<string, string>)[key] ?? key);
const m = api as unknown as Record<string, jest.Mock>;
const submit = m.submitProofOfDelivery;

const job = (over: any = {}) => ({
  id: 'job-1', status: 'IN_TRANSIT', updatedAt: '2026-12-09T00:00:00Z', pickupAddress: 'Gulberg', dropoffAddress: 'DHA',
  pickupLat: 1, pickupLng: 2, dropoffLat: 3, dropoffLng: 4, pickupTime: null, customerFirstName: 'Hira', chatId: null,
  fare: { amountMinor: 250000, currency: 'PKR' }, payment: { method: 'CASH', status: 'PENDING' }, cargo: null,
  pickupProofSubmitted: true, deliveryProofSubmitted: false, ...over,
});

const textOf = (node: any): string =>
  (node.children ?? []).map((c: any) => (typeof c === 'string' ? c : textOf(c))).join('');

async function mount() {
  const store = configureStore({ reducer: { driver: driverReducer, auth: authReducer }, preloadedState: { auth: { account: { id: 'drv', type: 'driver', name: 'Tariq', mobile: '0' }, view: 'DRIVER_HOME', status: 'succeeded', error: null } as any } });
  let renderer!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(
      <Provider store={store}>
        <LanguageContext.Provider value={{ language: 'en', setLanguage: jest.fn(), t, dir: 'ltr', isRTL: false, isLanguageLoaded: true } as any}>
          <ThemeProvider theme={themes.light}>
            <DriverBookings />
          </ThemeProvider>
        </LanguageContext.Provider>
      </Provider>,
    );
  });
  const root = () => renderer.root;
  const find = (label: string) => {
    const hit = root().findAll((n) => typeof n.props.onPress === 'function' && textOf(n).includes(label))[0];
    if (!hit) throw new Error(`no pressable with text "${label}"`);
    return hit;
  };
  const press = async (label: string) => {
    const hit = find(label);
    await ReactTestRenderer.act(async () => {
      await hit.props.onPress();
    });
  };
  /** Fires the handler without waiting for it to finish (for in-flight scenarios). */
  const tap = (label: string) => {
    const hit = find(label);
    ReactTestRenderer.act(() => {
      hit.props.onPress();
    });
  };
  const input = () => root().findAll((n) => n.props.placeholder === t('six_digit_code_placeholder') && typeof n.props.onChangeText === 'function')[0];
  const type = async (v: string) => {
    await ReactTestRenderer.act(async () => {
      input().props.onChangeText(v);
    });
  };
  const modalVisible = () => root().findAll((n) => n.props.visible !== undefined && n.props.transparent === true)[0].props.visible as boolean;
  const screenText = () => JSON.stringify(renderer.toJSON());
  const toOtpModal = async () => {
    await press(t('complete_delivery_otp'));
  };
  return { press, tap, type, input, modalVisible, screenText, toOtpModal };
}

describe('driver delivery verification', () => {
  beforeEach(() => {
    Object.values(m).forEach((fn) => typeof fn?.mockReset === 'function' && fn.mockReset());
    m.getDriverDashboard.mockResolvedValue({ isOnline: true, verificationStatus: 'APPROVED' });
    m.getDriverOpenOffers.mockResolvedValue([]);
    m.getLedgerBalance.mockResolvedValue({ balance: 0 });
    m.getDriverJobs.mockResolvedValue({ active: [job()], recent: [] });
    m.transitionBooking.mockResolvedValue({});
  });

  it('opens the code dialog only at the delivery step, with a 6-digit numeric field', async () => {
    const ui = await mount();
    expect(ui.modalVisible()).toBe(false);
    await ui.toOtpModal();
    expect(ui.modalVisible()).toBe(true);
    expect(ui.input().props.maxLength).toBe(6);
    expect(ui.input().props.keyboardType).toBe('number-pad');
  });

  it('strips non-digits from what the driver types or pastes', async () => {
    const ui = await mount();
    await ui.toOtpModal();
    await ui.type('12 34-5x6789');
    expect(ui.input().props.value).toBe('123456');
  });

  it('rejects an incomplete code locally without calling the server', async () => {
    const ui = await mount();
    await ui.toOtpModal();
    await ui.type('12345');
    await ui.press(t('verify_and_complete'));
    expect(submit).not.toHaveBeenCalled();
    expect(ui.screenText()).toContain(t('invalid_otp_desc'));
    expect(ui.modalVisible()).toBe(true);
  });

  it('does NOT mark the trip delivered when the server rejects the code, and shows the server message', async () => {
    submit.mockRejectedValue({ response: { data: { message: 'Invalid OTP' } } });
    const ui = await mount();
    await ui.toOtpModal();
    await ui.type('000000');
    await ui.press(t('verify_and_complete'));
    expect(submit).toHaveBeenCalledWith('job-1', { otpCode: '000000' });
    expect(ui.screenText()).toContain('Invalid OTP');
    expect(m.transitionBooking).not.toHaveBeenCalled();
    expect(ui.modalVisible()).toBe(true);
    expect(ui.screenText()).not.toContain(t('shipment_status_delivered'));
  });

  it('surfaces the lockout message when the attempt cap is hit', async () => {
    submit.mockRejectedValue({ response: { data: { message: 'Too many incorrect codes. Contact support to continue this handover.' } } });
    const ui = await mount();
    await ui.toOtpModal();
    await ui.type('123456');
    await ui.press(t('verify_and_complete'));
    expect(ui.screenText()).toContain('Too many incorrect codes');
    expect(m.transitionBooking).not.toHaveBeenCalled();
    expect(ui.modalVisible()).toBe(true);
  });

  it('marks the trip delivered only after the server accepts the code', async () => {
    submit.mockResolvedValue({ id: 'pod-1' });
    const ui = await mount();
    await ui.toOtpModal();
    await ui.type('123456');
    await ui.press(t('verify_and_complete'));
    expect(submit).toHaveBeenCalledWith('job-1', { otpCode: '123456' });
    expect(m.transitionBooking).toHaveBeenCalledWith('job-1', 'DELIVERED');
    expect(ui.modalVisible()).toBe(false);
  });

  it('ignores a second tap while verification is in flight', async () => {
    let resolve!: (v: unknown) => void;
    submit.mockReturnValue(new Promise((r) => (resolve = r)));
    const ui = await mount();
    await ui.toOtpModal();
    await ui.type('123456');
    ui.tap(t('verify_and_complete'));
    ui.tap(t('verify_and_complete'));
    await ReactTestRenderer.act(async () => {
      resolve({ id: 'pod-1' });
    });
    expect(submit).toHaveBeenCalledTimes(1);
  });
});
