import { resolveApiConfig } from '../services/config.ts';
import { formatMoney } from '../services/money.ts';

describe('resolveApiConfig', () => {
  it('serves REST under /api and sockets from the bare origin', () => {
    expect(resolveApiConfig('https://api.loadify.pk', 'ios')).toEqual({ origin: 'https://api.loadify.pk', baseUrl: 'https://api.loadify.pk/api' });
  });

  it.each([
    'https://api.loadify.pk/',
    'https://api.loadify.pk/api',
    'https://api.loadify.pk/api/',
    'https://api.loadify.pk/api?x=1#frag',
  ])('adds exactly one /api prefix however the configured URL is written (%s)', (url) => {
    const c = resolveApiConfig(url, 'ios');
    expect(c.origin).toBe('https://api.loadify.pk');
    expect(c.baseUrl).toBe('https://api.loadify.pk/api');
  });

  it('keeps an explicit port', () => {
    expect(resolveApiConfig('http://192.168.1.20:3100/api', 'android').baseUrl).toBe('http://192.168.1.20:3100/api');
  });

  it('defaults to the emulator host on Android and localhost elsewhere (always with /api)', () => {
    expect(resolveApiConfig(undefined, 'android').baseUrl).toBe('http://10.0.2.2:3000/api');
    expect(resolveApiConfig('', 'ios').baseUrl).toBe('http://localhost:3000/api');
    expect(resolveApiConfig('   ', 'ios').origin).toBe('http://localhost:3000');
  });

  it('rejects values that are not http(s) URLs instead of guessing', () => {
    expect(() => resolveApiConfig('api.loadify.pk', 'ios')).toThrow('Invalid API URL');
    expect(() => resolveApiConfig('ftp://x', 'ios')).toThrow('Invalid API URL');
  });

  it('never uses URL#origin, which React Native does not implement', () => {
    const original = (global as any).URL;
    (global as any).URL = class { constructor() { throw new Error('URL must not be used'); } };
    try {
      expect(resolveApiConfig('https://api.loadify.pk/api', 'ios').origin).toBe('https://api.loadify.pk');
    } finally {
      (global as any).URL = original;
    }
  });
});

describe('formatMoney', () => {
  const norm = (s: string) => s.replace(/ /g, ' ');

  it('uses the currency exponent for minor units', () => {
    expect(norm(formatMoney(12345, 'USD', 'en-US'))).toBe('$123.45');
    expect(norm(formatMoney(500, 'JPY', 'en-US'))).toBe('¥500');
    expect(norm(formatMoney(185000, 'PKR'))).toMatch(/1,850/);
    expect(norm(formatMoney(0, 'USD', 'en-US'))).toBe('$0');
  });

  it('falls back to an honest "CODE amount" for an unknown currency', () => {
    expect(formatMoney(12345, 'NOT_A_CURRENCY')).toBe('NOT_A_CURRENCY 123.45');
  });
});
