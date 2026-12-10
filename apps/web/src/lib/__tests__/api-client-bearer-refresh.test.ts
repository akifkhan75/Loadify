import { describe, it, expect, vi } from 'vitest';
import { LoadifyApiClient } from '@loadify/api-client';

function setup(handlers: Record<string, (config: any) => { status: number; data?: any }>) {
  const client = new LoadifyApiClient('http://localhost/api');
  const calls: { key: string; auth?: string; body?: any }[] = [];
  const inner = (client as any).client;
  inner.defaults.adapter = async (config: any) => {
    const key = `${config.method?.toUpperCase()} ${config.url}`;
    calls.push({ key, auth: config.headers.get?.('Authorization'), body: config.data ? JSON.parse(config.data) : undefined });
    const h = handlers[key]?.(config) ?? { status: 200, data: {} };
    const response = { data: h.data ?? {}, status: h.status, statusText: '', headers: {}, config };
    if (h.status >= 400) throw Object.assign(new Error(`status ${h.status}`), { config, response, isAxiosError: true });
    return response;
  };
  return { client, inner, calls };
}

describe('bearer-token refresh (mobile)', () => {
  const opts = () => {
    let refresh = 'r1';
    return {
      store: { get access() { return ''; } },
      getRefreshToken: vi.fn(async () => refresh),
      onTokens: vi.fn(async (t: { refresh_token: string }) => { refresh = t.refresh_token; }),
      onSessionExpired: vi.fn(),
    };
  };

  it('exchanges the stored refresh token once, persists the rotated pair, and retries with the new access token', async () => {
    let n = 0;
    const { client, inner, calls } = setup({
      'GET /v1/data': () => (n++ === 0 ? { status: 401 } : { status: 200, data: { ok: true } }),
      'POST /v1/auth/refresh': () => ({ status: 201, data: { access_token: 'new-access', refresh_token: 'r2' } }),
    });
    const o = opts();
    client.setAuthToken('old-access');
    client.enableBearerRefresh(o);
    expect((await inner.get('/v1/data')).data).toEqual({ ok: true });
    expect(calls.map((c) => c.key)).toEqual(['GET /v1/data', 'POST /v1/auth/refresh', 'GET /v1/data']);
    expect(calls[1].body).toEqual({ refreshToken: 'r1' });
    expect(o.onTokens).toHaveBeenCalledWith({ access_token: 'new-access', refresh_token: 'r2' });
    expect(calls[2].auth).toBe('Bearer new-access');
    expect(client.getAuthToken()).toBe('new-access');
  });

  it('shares one refresh between concurrent 401s (a second use of a rotated token would revoke every session)', async () => {
    const seen: Record<string, number> = {};
    const { client, inner, calls } = setup({
      'GET /v1/a': () => (seen.a++ ? { status: 200 } : ((seen.a = 1), { status: 401 })),
      'GET /v1/b': () => (seen.b++ ? { status: 200 } : ((seen.b = 1), { status: 401 })),
      'POST /v1/auth/refresh': () => ({ status: 201, data: { access_token: 'a2', refresh_token: 'r2' } }),
    });
    client.enableBearerRefresh(opts());
    await Promise.all([inner.get('/v1/a'), inner.get('/v1/b')]);
    expect(calls.filter((c) => c.key === 'POST /v1/auth/refresh')).toHaveLength(1);
  });

  it('signals session expiry and surfaces the 401 when there is no refresh token or the refresh is rejected', async () => {
    const { client, inner } = setup({ 'GET /v1/data': () => ({ status: 401 }), 'POST /v1/auth/refresh': () => ({ status: 401 }) });
    const o = opts();
    client.enableBearerRefresh(o);
    await expect(inner.get('/v1/data')).rejects.toMatchObject({ response: { status: 401 } });
    expect(o.onSessionExpired).toHaveBeenCalledTimes(1);

    const none = opts();
    none.getRefreshToken.mockResolvedValue(null as any);
    const second = setup({ 'GET /v1/data': () => ({ status: 401 }) });
    second.client.enableBearerRefresh(none);
    await expect(second.inner.get('/v1/data')).rejects.toMatchObject({ response: { status: 401 } });
    expect(none.onSessionExpired).toHaveBeenCalledTimes(1);
    expect(second.calls.some((c) => c.key === 'POST /v1/auth/refresh')).toBe(false);
  });

  it('does not loop and never refreshes auth endpoints', async () => {
    const { client, inner, calls } = setup({
      'GET /v1/data': () => ({ status: 401 }),
      'POST /v1/auth/login': () => ({ status: 401 }),
      'POST /v1/auth/refresh': () => ({ status: 201, data: { access_token: 'a', refresh_token: 'r' } }),
    });
    client.enableBearerRefresh(opts());
    await expect(inner.get('/v1/data')).rejects.toMatchObject({ response: { status: 401 } });
    expect(calls.filter((c) => c.key === 'GET /v1/data')).toHaveLength(2);
    await expect(inner.post('/v1/auth/login', {})).rejects.toMatchObject({ response: { status: 401 } });
    expect(calls.filter((c) => c.key === 'POST /v1/auth/refresh')).toHaveLength(1);
  });
});
