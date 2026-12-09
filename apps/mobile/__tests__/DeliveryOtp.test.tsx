import React from 'react';
import { Alert } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';

jest.mock('../services/api.ts', () => ({
  getDriverDashboard: jest.fn(),
  respondToRideRequest: jest.fn(),
  driverAcceptOffer: jest.fn(),
  driverCounterOffer: jest.fn(),
  getLedgerBalance: jest.fn(),
  collectCash: jest.fn(),
  submitProofOfDelivery: jest.fn(),
}));

import { submitProofOfDelivery } from '../services/api.ts';
import driverReducer from '../store/slices/driverSlice.ts';
import DriverBookings from '../components/driver/DriverBookings.tsx';
import { LanguageContext } from '../context/LanguageContext.tsx';
import { ThemeProvider } from '../context/ThemeContext.tsx';
import { themes } from '../theme.ts';
import en from '../locales/en.json';

const t = (key: string) => (en as Record<string, string>)[key] ?? key;
const submit = submitProofOfDelivery as unknown as jest.Mock;

const textOf = (node: any): string =>
  (node.children ?? []).map((c: any) => (typeof c === 'string' ? c : textOf(c))).join('');

async function mount() {
  const store = configureStore({ reducer: { driver: driverReducer } });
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
    await press(t('mark_arrived_pickup'));
    await press(t('start_trip'));
    await press(t('mark_arrived_delivery'));
    await press(t('complete_delivery_otp'));
  };
  return { press, tap, type, input, modalVisible, screenText, toOtpModal };
}

describe('driver delivery verification', () => {
  let alert: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  });
  afterEach(() => alert.mockRestore());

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
    expect(alert).toHaveBeenCalledWith(t('invalid_otp_title'), t('invalid_otp_desc'));
    expect(ui.modalVisible()).toBe(true);
  });

  it('does NOT mark the trip delivered when the server rejects the code, and shows the server message', async () => {
    submit.mockRejectedValue({ response: { data: { message: 'Invalid OTP' } } });
    const ui = await mount();
    await ui.toOtpModal();
    await ui.type('000000');
    await ui.press(t('verify_and_complete'));
    expect(submit).toHaveBeenCalledWith('active-job-1', { otpCode: '000000' });
    expect(alert).toHaveBeenCalledWith(t('delivery_not_verified_title'), 'Invalid OTP');
    expect(alert).not.toHaveBeenCalledWith(t('delivery_verified_title'), expect.anything());
    expect(ui.modalVisible()).toBe(true);
    expect(ui.screenText()).not.toContain(t('delivered_pending_cash'));
  });

  it('surfaces the lockout message when the attempt cap is hit', async () => {
    submit.mockRejectedValue({ response: { data: { message: 'Too many incorrect codes. Contact support to continue this handover.' } } });
    const ui = await mount();
    await ui.toOtpModal();
    await ui.type('123456');
    await ui.press(t('verify_and_complete'));
    expect(alert).toHaveBeenCalledWith(t('delivery_not_verified_title'), expect.stringContaining('Too many incorrect codes'));
    expect(ui.modalVisible()).toBe(true);
  });

  it('marks the trip delivered only after the server accepts the code', async () => {
    submit.mockResolvedValue({ id: 'pod-1' });
    const ui = await mount();
    await ui.toOtpModal();
    await ui.type('123456');
    await ui.press(t('verify_and_complete'));
    expect(alert).toHaveBeenCalledWith(t('delivery_verified_title'), t('delivery_verified_desc'));
    expect(ui.modalVisible()).toBe(false);
    expect(ui.screenText()).toContain(t('delivered_pending_cash'));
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
    expect(alert).toHaveBeenCalledWith(t('delivery_verified_title'), t('delivery_verified_desc'));
  });
});
