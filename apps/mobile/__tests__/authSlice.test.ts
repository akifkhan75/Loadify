import { configureStore } from '@reduxjs/toolkit';

jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn(), setItem: jest.fn(), removeItem: jest.fn() }));
jest.mock('../services/api.ts', () => ({
  login: jest.fn(),
  signup: jest.fn(),
  persistApiSession: jest.fn(),
  clearApiSession: jest.fn(() => Promise.resolve()),
  initializeApiSession: jest.fn(),
  updateAccount: jest.fn(),
  USER_STORAGE_KEY: '@user',
}));

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as api from '../services/api.ts';
import reducer, { loginUser, logout, restoreSession, signupUser, updateAccountDetails } from '../store/slices/authSlice.ts';
import { AppView } from '../types/types.ts';

const m = api as unknown as Record<string, jest.Mock>;
const storage = AsyncStorage as unknown as Record<string, jest.Mock>;
const makeStore = () => configureStore({ reducer: { auth: reducer } as any });

beforeEach(() => {
  Object.values(m).forEach((fn) => typeof fn?.mockReset === 'function' && fn.mockReset());
  m.clearApiSession.mockResolvedValue(undefined);
  Object.values(storage).forEach((fn) => fn.mockReset());
});

describe('login and signup', () => {
  it('logs a customer in, keeps the refresh token for the session, and routes to the customer home', async () => {
    m.login.mockResolvedValue({ access_token: 'a', refresh_token: 'r', user: { id: 'u1', mobile: '03001234567', role: 'USER', firstName: 'Hira', lastName: 'Ali' } });
    const s = makeStore();
    await s.dispatch(loginUser({ mobile: '03001234567', password: 'pw' }) as any);
    const st = (s.getState() as any).auth;
    expect(st).toMatchObject({ status: 'succeeded', view: AppView.USER_HOME, account: { id: 'u1', name: 'Hira Ali', type: 'user' } });
    expect(m.persistApiSession).toHaveBeenCalledWith('a', expect.objectContaining({ id: 'u1' }), 'r');
  });

  it('routes drivers to the driver home and falls back to the mobile number as a name', async () => {
    m.login.mockResolvedValue({ access_token: 'a', refresh_token: 'r', user: { id: 'd1', mobile: '0300', role: 'DRIVER' } });
    const s = makeStore();
    await s.dispatch(loginUser({ mobile: '0300', password: 'pw' }) as any);
    expect((s.getState() as any).auth).toMatchObject({ view: AppView.DRIVER_HOME, account: { name: '0300', type: 'driver' } });
  });

  it('reports the server message, or a generic one, when login fails', async () => {
    m.login.mockRejectedValueOnce({ response: { data: { message: 'Invalid credentials' } } });
    const s = makeStore();
    await s.dispatch(loginUser({ mobile: '1', password: 'x' }) as any);
    expect((s.getState() as any).auth).toMatchObject({ status: 'failed', error: 'Invalid credentials', account: null });
    m.login.mockRejectedValueOnce({});
    await s.dispatch(loginUser({ mobile: '1', password: 'x' }) as any);
    expect((s.getState() as any).auth.error).toBe('Invalid mobile number or password.');
  });

  it('signs up (persisting the refresh token) and reports failures', async () => {
    m.signup.mockResolvedValue({ access_token: 'a', refresh_token: 'r', user: { id: 'u2', mobile: '0301', role: 'USER', firstName: 'Sara' } });
    const s = makeStore();
    await s.dispatch(signupUser({ mobile: '0301', password: 'pw' }) as any);
    expect((s.getState() as any).auth).toMatchObject({ status: 'succeeded', account: { name: 'Sara' } });
    expect(m.persistApiSession).toHaveBeenCalledWith('a', expect.anything(), 'r');
    m.signup.mockRejectedValueOnce({ message: 'Network Error' });
    await s.dispatch(signupUser({}) as any);
    expect((s.getState() as any).auth).toMatchObject({ status: 'failed', error: 'Network Error' });
    m.signup.mockRejectedValueOnce({});
    await s.dispatch(signupUser({}) as any);
    expect((s.getState() as any).auth.error).toBe('Registration failed.');
  });
});

describe('restoreSession', () => {
  it('restores the cached account when a token exists', async () => {
    m.initializeApiSession.mockResolvedValue('token');
    storage.getItem.mockResolvedValue(JSON.stringify({ id: 'u1', mobile: '0300', role: 'USER', firstName: 'Hira' }));
    const s = makeStore();
    await s.dispatch(restoreSession() as any);
    expect((s.getState() as any).auth).toMatchObject({ status: 'succeeded', view: AppView.USER_HOME, account: { id: 'u1' } });
  });

  it.each([
    ['no token', () => m.initializeApiSession.mockResolvedValue(null)],
    ['no cached profile', () => { m.initializeApiSession.mockResolvedValue('t'); storage.getItem.mockResolvedValue(null); }],
    ['unreadable storage', () => { m.initializeApiSession.mockResolvedValue('t'); storage.getItem.mockResolvedValue('{not json'); }],
  ])('stays signed out with %s', async (_n, arrange) => {
    arrange();
    const s = makeStore();
    await s.dispatch(restoreSession() as any);
    expect((s.getState() as any).auth.account).toBeNull();
    expect((s.getState() as any).auth.view).toBe(AppView.AUTH);
  });
});

describe('logout and account updates', () => {
  it('logout clears the account, the server session and any error', async () => {
    m.login.mockResolvedValue({ access_token: 'a', refresh_token: 'r', user: { id: 'u1', mobile: '0300', role: 'USER' } });
    const s = makeStore();
    await s.dispatch(loginUser({ mobile: '0300', password: 'pw' }) as any);
    s.dispatch(logout());
    expect((s.getState() as any).auth).toMatchObject({ account: null, view: AppView.AUTH, status: 'idle', error: null });
    expect(m.clearApiSession).toHaveBeenCalled();
  });

  it('applies a successful account update and surfaces failures', async () => {
    m.updateAccount.mockResolvedValueOnce({ id: 'u1', name: 'New Name', type: 'user' });
    const s = makeStore();
    await s.dispatch(updateAccountDetails({ accountId: 'u1', updates: { name: 'New Name' } as any }) as any);
    expect((s.getState() as any).auth.account).toMatchObject({ name: 'New Name' });
    m.updateAccount.mockRejectedValueOnce({ response: { data: { message: 'Nope' } } });
    const r: any = await s.dispatch(updateAccountDetails({ accountId: 'u1', updates: {} }) as any);
    expect(r.payload).toBe('Nope');
  });
});
