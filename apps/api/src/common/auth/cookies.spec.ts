import { ForbiddenException } from '@nestjs/common';
import { assertCsrf, cookieAuthEnabled, isUnsafeMethod, readCookie } from './cookies.js';

const req = (cookie?: string, headers: Record<string, string> = {}) => ({ headers: { ...(cookie ? { cookie } : {}), ...headers } });

describe('cookie helpers', () => {
  it('reads named cookies and decodes values', () => {
    const r = req('a=1; loadify_csrf=ab%20c; z=9');
    expect(readCookie(r, 'loadify_csrf')).toBe('ab c');
    expect(readCookie(r, 'a')).toBe('1');
    expect(readCookie(r, 'missing')).toBeNull();
  });

  it('does not confuse cookie names that share a suffix or prefix', () => {
    expect(readCookie(req('xloadify_csrf=bad; loadify_csrf_x=bad2'), 'loadify_csrf')).toBeNull();
  });

  it('tolerates missing headers and malformed cookies', () => {
    expect(readCookie({}, 'a')).toBeNull();
    expect(readCookie(req(), 'a')).toBeNull();
    expect(readCookie(req('novalue; a=%E0%A4%A'), 'a')).toBeNull();
  });

  it('classifies unsafe methods', () => {
    for (const m of ['POST', 'put', 'PATCH', 'DELETE']) expect(isUnsafeMethod(m)).toBe(true);
    for (const m of ['GET', 'head', 'OPTIONS', undefined]) expect(isUnsafeMethod(m as any)).toBe(false);
  });

  it('reads the feature flag from the environment at call time', () => {
    const prev = process.env.COOKIE_AUTH_ENABLED;
    process.env.COOKIE_AUTH_ENABLED = 'true';
    expect(cookieAuthEnabled()).toBe(true);
    process.env.COOKIE_AUTH_ENABLED = 'false';
    expect(cookieAuthEnabled()).toBe(false);
    prev === undefined ? delete process.env.COOKIE_AUTH_ENABLED : (process.env.COOKIE_AUTH_ENABLED = prev);
  });

  describe('assertCsrf', () => {
    it('passes when header equals cookie', () => {
      expect(() => assertCsrf(req('loadify_csrf=tok123', { 'x-csrf-token': 'tok123' }))).not.toThrow();
    });

    it.each([
      ['no cookie', req(undefined, { 'x-csrf-token': 'tok' })],
      ['no header', req('loadify_csrf=tok')],
      ['different value', req('loadify_csrf=tok123', { 'x-csrf-token': 'tok124' })],
      ['different length', req('loadify_csrf=tok123', { 'x-csrf-token': 'tok' })],
      ['empty cookie', req('loadify_csrf=', { 'x-csrf-token': '' })],
    ])('rejects: %s', (_n, r) => {
      expect(() => assertCsrf(r)).toThrow(ForbiddenException);
    });
  });
});
