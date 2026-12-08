import { describe, it, expect } from 'vitest';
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
});
