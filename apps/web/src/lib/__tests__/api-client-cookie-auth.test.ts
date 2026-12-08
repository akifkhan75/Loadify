import { describe, it, expect, vi } from 'vitest';
import { LoadifyApiClient } from '@loadify/api-client';

function clientWithCapture() {
  const client = new LoadifyApiClient('http://localhost/api');
  const seen: { method?: string; headers: Record<string, any>; withCredentials?: boolean }[] = [];
  const inner = (client as any).client;
  inner.defaults.adapter = async (config: any) => {
    seen.push({ method: config.method, headers: config.headers.toJSON(), withCredentials: config.withCredentials });
    return { data: {}, status: 200, statusText: 'OK', headers: {}, config };
  };
  return { client, inner, seen };
}

describe('LoadifyApiClient cookie-auth support', () => {
  it('adds provider headers (CSRF) to mutating requests only', async () => {
    const { client, inner, seen } = clientWithCapture();
    client.setRequestHeaderProvider(() => ({ 'x-csrf-token': 'tok' }));
    await inner.get('/x');
    await inner.post('/x', {});
    await inner.delete('/x');
    expect(seen[0].headers['x-csrf-token']).toBeUndefined();
    expect(seen[1].headers['x-csrf-token']).toBe('tok');
    expect(seen[2].headers['x-csrf-token']).toBe('tok');
  });

  it('stops adding headers once the provider is cleared', async () => {
    const { client, inner, seen } = clientWithCapture();
    client.setRequestHeaderProvider(() => ({ 'x-csrf-token': 'tok' }));
    client.setRequestHeaderProvider(null);
    await inner.post('/x', {});
    expect(seen[0].headers['x-csrf-token']).toBeUndefined();
  });

  it('toggles credentialed requests', async () => {
    const { client, inner, seen } = clientWithCapture();
    client.setCredentialsMode('include');
    await inner.get('/x');
    client.setCredentialsMode('omit');
    await inner.get('/x');
    expect(seen[0].withCredentials).toBe(true);
    expect(seen[1].withCredentials).toBe(false);
  });

  it('still sends the bearer token when one is set', async () => {
    const { client, inner, seen } = clientWithCapture();
    client.setAuthToken('abc');
    await inner.get('/x');
    expect(seen[0].headers['Authorization']).toBe('Bearer abc');
  });

  describe('cookie-session refresh on 401', () => {
    // Adapter that answers by URL; records every call.
    function setup(handlers: Record<string, () => { status: number; data?: any }>) {
      const client = new LoadifyApiClient('http://localhost/api');
      const calls: string[] = [];
      const inner = (client as any).client;
      inner.defaults.adapter = async (config: any) => {
        const key = `${config.method?.toUpperCase()} ${config.url}`;
        calls.push(key);
        const h = handlers[key]?.() ?? { status: 200, data: {} };
        const response = { data: h.data ?? {}, status: h.status, statusText: '', headers: {}, config };
        if (h.status >= 400) throw Object.assign(new Error(`status ${h.status}`), { config, response, isAxiosError: true });
        return response;
      };
      return { client, inner, calls };
    }

    it('refreshes once with the cookie and retries the original request', async () => {
      let n = 0;
      const { client, inner, calls } = setup({
        'GET /v1/data': () => (n++ === 0 ? { status: 401 } : { status: 200, data: { ok: true } }),
      });
      client.enableCookieRefresh();
      const res = await inner.get('/v1/data');
      expect(res.data).toEqual({ ok: true });
      expect(calls).toEqual(['GET /v1/data', 'POST /v1/auth/refresh', 'GET /v1/data']);
    });

    it('shares one refresh between concurrent 401s', async () => {
      const seen: Record<string, number> = {};
      const { client, inner, calls } = setup({
        'GET /v1/a': () => (seen.a++ ? { status: 200 } : (seen.a = 1, { status: 401 })),
        'GET /v1/b': () => (seen.b++ ? { status: 200 } : (seen.b = 1, { status: 401 })),
      });
      client.enableCookieRefresh();
      await Promise.all([inner.get('/v1/a'), inner.get('/v1/b')]);
      expect(calls.filter((c) => c === 'POST /v1/auth/refresh')).toHaveLength(1);
    });

    it('gives up and signals expiry when the refresh itself fails, surfacing the original 401', async () => {
      const { client, inner } = setup({ 'GET /v1/data': () => ({ status: 401 }), 'POST /v1/auth/refresh': () => ({ status: 401 }) });
      const expired = vi.fn();
      client.enableCookieRefresh(expired);
      await expect(inner.get('/v1/data')).rejects.toMatchObject({ response: { status: 401 } });
      expect(expired).toHaveBeenCalledTimes(1);
    });

    it('does not loop: a second 401 after the retry is returned to the caller', async () => {
      const { client, inner, calls } = setup({ 'GET /v1/data': () => ({ status: 401 }) });
      client.enableCookieRefresh();
      await expect(inner.get('/v1/data')).rejects.toMatchObject({ response: { status: 401 } });
      expect(calls.filter((c) => c === 'GET /v1/data')).toHaveLength(2);
      expect(calls.filter((c) => c === 'POST /v1/auth/refresh')).toHaveLength(1);
    });

    it('never tries to refresh auth endpoints (e.g. a wrong password on login)', async () => {
      const { client, inner, calls } = setup({ 'POST /v1/auth/login': () => ({ status: 401 }) });
      client.enableCookieRefresh();
      await expect(inner.post('/v1/auth/login', {})).rejects.toMatchObject({ response: { status: 401 } });
      expect(calls).toEqual(['POST /v1/auth/login']);
    });

    it('passes non-401 errors straight through', async () => {
      const { client, inner, calls } = setup({ 'GET /v1/data': () => ({ status: 500 }) });
      client.enableCookieRefresh();
      await expect(inner.get('/v1/data')).rejects.toMatchObject({ response: { status: 500 } });
      expect(calls).toEqual(['GET /v1/data']);
    });
  });

  it('exposes the new profile and organization endpoints', async () => {
    const { client, inner, seen } = clientWithCapture();
    inner.defaults.adapter = async (config: any) => ({ data: [{ url: config.url }], status: 200, statusText: 'OK', headers: {}, config });
    expect(await client.getMe()).toEqual([{ url: '/v1/auth/me' }]);
    expect(await client.listOrganizations()).toEqual([{ url: '/v1/organizations' }]);
    void seen;
  });
});
