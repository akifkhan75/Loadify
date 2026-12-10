// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

async function loadApi(cookieMode: boolean) {
  vi.resetModules();
  vi.stubEnv('NEXT_PUBLIC_USE_COOKIE_AUTH', cookieMode ? 'true' : 'false');
  return import('../api');
}

describe('web api session helpers', () => {
  beforeEach(() => {
    localStorage.clear();
    document.cookie = 'loadify_csrf=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  describe('bearer mode', () => {
    it('persists the token, applies it to the client, and restores it later', async () => {
      const api = await loadApi(false);
      expect(api.initAuthToken()).toBeNull();
      api.saveAuthToken('tok-1');
      expect(localStorage.getItem('loadify_auth_token')).toBe('tok-1');
      expect(api.apiClient.getAuthToken()).toBe('tok-1');

      const fresh = await loadApi(false);
      expect(fresh.initAuthToken()).toBe('tok-1');
      expect(fresh.apiClient.getAuthToken()).toBe('tok-1');
    });

    it('clears the token and the active organization', async () => {
      const api = await loadApi(false);
      api.saveAuthToken('tok-1');
      api.setActiveOrgId('org-1');
      api.clearAuthToken();
      expect(localStorage.getItem('loadify_auth_token')).toBeNull();
      expect(api.getActiveOrgId()).toBeNull();
      expect(api.apiClient.getAuthToken()).toBeNull();
    });

    it('does not send CSRF headers and does not enable credentialed requests', async () => {
      const api = await loadApi(false);
      expect(api.getCsrfHeaders()).toEqual({});
      expect((api.apiClient as any).client.defaults.withCredentials).toBeFalsy();
    });
  });

  describe('active organization', () => {
    it('round-trips through storage', async () => {
      const api = await loadApi(false);
      expect(api.getActiveOrgId()).toBeNull();
      api.setActiveOrgId('org-7');
      expect(api.getActiveOrgId()).toBe('org-7');
    });
  });

  describe('cookie mode', () => {
    it('never reads or writes a bearer token (nothing XSS-reachable)', async () => {
      localStorage.setItem('loadify_auth_token', 'stale-token');
      const api = await loadApi(true);
      expect(api.initAuthToken()).toBeNull();
      api.saveAuthToken('should-not-persist');
      expect(localStorage.getItem('loadify_auth_token')).toBe('stale-token');
      expect(api.apiClient.getAuthToken()).toBeNull();
    });

    it('sends credentials and the CSRF header from the readable csrf cookie', async () => {
      const api = await loadApi(true);
      expect((api.apiClient as any).client.defaults.withCredentials).toBe(true);
      expect(api.getCsrfHeaders()).toEqual({});
      document.cookie = 'loadify_csrf=abc%20123; path=/';
      expect(api.getCsrfHeaders()).toEqual({ 'x-csrf-token': 'abc 123' });
    });

    it('sends users to /login when the session cannot be refreshed, but not when already there', async () => {
      let onExpired: (() => void) | undefined;
      vi.resetModules();
      vi.stubEnv('NEXT_PUBLIC_USE_COOKIE_AUTH', 'true');
      // spy on the same class instance that ../api will import after the reset
      const { LoadifyApiClient: FreshClient } = await import('@loadify/api-client');
      vi.spyOn(FreshClient.prototype, 'enableCookieRefresh').mockImplementation(function (cb?: () => void) {
        onExpired = cb;
      });
      const assign = vi.fn();
      vi.spyOn(window, 'location', 'get').mockReturnValue({ pathname: '/shipments', assign } as any);
      await import('../api');
      onExpired!();
      expect(assign).toHaveBeenCalledWith('/login');

      assign.mockClear();
      vi.spyOn(window, 'location', 'get').mockReturnValue({ pathname: '/login', assign } as any);
      onExpired!();
      expect(assign).not.toHaveBeenCalled();
    });
  });

  describe('auth-cookies', () => {
    it('reads the flag from the environment and ignores a missing csrf cookie', async () => {
      vi.resetModules();
      vi.stubEnv('NEXT_PUBLIC_USE_COOKIE_AUTH', 'true');
      const cookies = await import('../auth-cookies');
      expect(cookies.cookieAuthEnabled()).toBe(true);
      expect(cookies.readCsrfToken()).toBeNull();
      document.cookie = 'other=1; path=/';
      expect(cookies.readCsrfToken()).toBeNull();
      document.cookie = 'loadify_csrf=zzz; path=/';
      expect(cookies.readCsrfToken()).toBe('zzz');
      vi.stubEnv('NEXT_PUBLIC_USE_COOKIE_AUTH', 'false');
      expect(cookies.cookieAuthEnabled()).toBe(false);
    });
  });

  describe('SSR safety', () => {
    it('does not touch browser globals when there is no window/document', async () => {
      const api = await loadApi(false);
      const win = globalThis.window;
      const doc = globalThis.document;
      // @ts-expect-error simulate server rendering
      delete globalThis.window;
      // @ts-expect-error simulate server rendering
      delete globalThis.document;
      try {
        expect(api.initAuthToken()).toBeNull();
        expect(api.getActiveOrgId()).toBeNull();
        expect(() => api.saveAuthToken('x')).not.toThrow();
        expect(() => api.setActiveOrgId('x')).not.toThrow();
        expect(() => api.clearAuthToken()).not.toThrow();
        vi.stubEnv('NEXT_PUBLIC_USE_COOKIE_AUTH', 'true');
        const cookies = await import('../auth-cookies');
        expect(cookies.readCsrfToken()).toBeNull();
      } finally {
        globalThis.window = win;
        globalThis.document = doc;
      }
    });
  });
});
