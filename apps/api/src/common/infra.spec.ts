import { ArgumentsHost, BadRequestException, ConflictException, ForbiddenException, Logger } from '@nestjs/common';
import { lastValueFrom, of, throwError } from 'rxjs';
import { createHash } from 'node:crypto';
import { IdempotencyInterceptor } from './interceptors/idempotency.interceptor.js';
import { RequestIdMiddleware, resolveRequestId } from './middleware/request-id.middleware.js';
import { HttpExceptionFilter } from './filters/http-exception.filter.js';
import { validateEnv, getEnv } from './config/env.js';
import { assertSafeExternalUrl, assertStoredFileUrl, storageAllowedHostsFromEnv } from './security/url-safety.js';
import { initObservability } from './observability/telemetry.js';
import { CurrentUser } from './decorators/current-user.decorator.js';

describe('IdempotencyInterceptor', () => {
  let prisma: any;
  let interceptor: IdempotencyInterceptor;
  const ctx = (req: any) => ({ switchToHttp: () => ({ getRequest: () => req }) }) as any;
  const handler = (value: any = { ok: 1 }) => ({ handle: vi.fn(() => of(value)) });
  const req = (over: any = {}) => ({ method: 'POST', headers: { 'idempotency-key': 'k1' }, user: { id: 'u1' }, body: { a: 1 }, path: '/api/v1/x', ...over });

  beforeEach(() => {
    prisma = { idempotencyRecord: { findFirst: vi.fn().mockResolvedValue(null), create: vi.fn().mockResolvedValue({}) } };
    interceptor = new IdempotencyInterceptor(prisma);
  });

  it.each([
    ['no key', { headers: {} }],
    ['safe method', { method: 'GET' }],
    ['unauthenticated caller', { user: undefined }],
  ])('passes through (%s) without touching the store', async (_n, over) => {
    const next = handler();
    expect(await lastValueFrom(interceptor.intercept(ctx(req(over)), next))).toEqual({ ok: 1 });
    expect(prisma.idempotencyRecord.findFirst).not.toHaveBeenCalled();
    expect(next.handle).toHaveBeenCalled();
  });

  it('looks up and stores records scoped to the authenticated account', async () => {
    const next = handler({ id: 'new' });
    await lastValueFrom(interceptor.intercept(ctx(req()), next));
    expect(prisma.idempotencyRecord.findFirst.mock.calls[0][0].where).toEqual({ key: 'k1', method: 'POST', path: '/api/v1/x', accountId: 'u1' });
    await new Promise((r) => setImmediate(r));
    const data = prisma.idempotencyRecord.create.mock.calls[0][0].data;
    expect(data).toMatchObject({ key: 'k1', accountId: 'u1', responseBody: { id: 'new' } });
    expect(data.requestHash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('replays the stored response without running the handler', async () => {
    const hash = createHash('sha256').update(JSON.stringify({ a: 1 })).digest('hex');
    prisma.idempotencyRecord.findFirst.mockResolvedValue({ requestHash: hash, responseBody: { cached: true } });
    const next = handler();
    expect(await lastValueFrom(interceptor.intercept(ctx(req()), next))).toEqual({ cached: true });
    expect(next.handle).not.toHaveBeenCalled();
  });

  it('rejects reuse of a key with a different payload', async () => {
    prisma.idempotencyRecord.findFirst.mockResolvedValue({ requestHash: 'different', responseBody: {} });
    await expect(lastValueFrom(interceptor.intercept(ctx(req()), handler()))).rejects.toThrow(ConflictException);
  });

  it('replays records that have no stored hash', async () => {
    prisma.idempotencyRecord.findFirst.mockResolvedValue({ requestHash: null, responseBody: { legacy: 1 } });
    expect(await lastValueFrom(interceptor.intercept(ctx(req()), handler()))).toEqual({ legacy: 1 });
  });

  it('ignores a unique-race failure when storing, and does not store failed requests', async () => {
    prisma.idempotencyRecord.create.mockRejectedValue(new Error('unique'));
    await expect(lastValueFrom(interceptor.intercept(ctx(req()), handler()))).resolves.toEqual({ ok: 1 });
    prisma.idempotencyRecord.create.mockClear();
    const failing = { handle: () => throwError(() => new Error('handler failed')) };
    await expect(lastValueFrom(interceptor.intercept(ctx(req()), failing as any))).rejects.toThrow('handler failed');
    await new Promise((r) => setImmediate(r));
    expect(prisma.idempotencyRecord.create).not.toHaveBeenCalled();
  });

  it('derives the path from the matched route when available', async () => {
    await lastValueFrom(interceptor.intercept(ctx(req({ route: { path: '/x/:id' }, baseUrl: '/api' })), handler()));
    expect(prisma.idempotencyRecord.findFirst.mock.calls[0][0].where.path).toBe('/api/x/:id');
  });
});

describe('RequestIdMiddleware', () => {
  const run = (header?: string) => {
    const req: any = { header: () => header };
    const res: any = { setHeader: vi.fn() };
    const next = vi.fn();
    new RequestIdMiddleware().use(req, res, next);
    return { req, res, next };
  };

  it('reuses a safe client-supplied id', () => {
    const { req, res, next } = run('  abc-123_X.y  ');
    expect(req.requestId).toBe('abc-123_X.y');
    expect(res.setHeader).toHaveBeenCalledWith('x-request-id', 'abc-123_X.y');
    expect(next).toHaveBeenCalled();
  });

  it.each([undefined, '', '   ', 'has space', 'bad\r\nSet-Cookie: x=1', 'a'.repeat(129), '<script>'])('generates a UUID instead of echoing %j', (h) => {
    expect(run(h as any).req.requestId).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe('resolveRequestId', () => {
  it('keeps safe values and replaces anything else, including non-strings', () => {
    expect(resolveRequestId(' ok-1 ')).toBe('ok-1');
    for (const v of [undefined, null, 42, ['a'], 'a b', 'x'.repeat(129)]) expect(resolveRequestId(v)).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe('HttpExceptionFilter', () => {
  const host = (request: any) => {
    const response: any = { status: vi.fn().mockReturnThis(), json: vi.fn() };
    return { response, host: { switchToHttp: () => ({ getResponse: () => response, getRequest: () => request }) } as ArgumentsHost };
  };
  const request = { url: '/api/x', method: 'GET', headers: {}, requestId: 'rid-1' };
  let logSpy: any;
  beforeEach(() => { logSpy = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined); });
  afterEach(() => logSpy.mockRestore());

  it('formats HttpExceptions with their status, name and request id', () => {
    const { response, host: h } = host(request);
    new HttpExceptionFilter().catch(new ForbiddenException('nope'), h);
    expect(response.status).toHaveBeenCalledWith(403);
    expect(response.json.mock.calls[0][0]).toMatchObject({ success: false, message: 'nope', code: 'ForbiddenException', errors: [], path: '/api/x', requestId: 'rid-1' });
    expect(logSpy).not.toHaveBeenCalled();
  });

  it('exposes validation messages as errors and the first as message', () => {
    const { response, host: h } = host(request);
    new HttpExceptionFilter().catch(new BadRequestException(['a is required', 'b must be int']), h);
    expect(response.json.mock.calls[0][0]).toMatchObject({ message: 'a is required', errors: ['a is required', 'b must be int'] });
  });

  it('handles plain-string responses and falls back to the x-request-id header', () => {
    const { response, host: h } = host({ ...request, requestId: undefined, headers: { 'x-request-id': 'hdr' } });
    new HttpExceptionFilter().catch({ getStatus: () => 400 } as any, h);
    expect(response.status).toHaveBeenCalledWith(500); // not an HttpException instance
    expect(response.json.mock.calls[0][0].requestId).toBe('hdr');
  });

  it('reports the full original path without the query string', () => {
    const { response, host: h } = host({ ...request, url: '/v1/x', originalUrl: '/api/v1/x?sig=secret&exp=1' });
    new HttpExceptionFilter().catch(new ForbiddenException('no'), h);
    expect(response.json.mock.calls[0][0].path).toBe('/api/v1/x');
  });

  it('hides internals of unexpected errors from the client but logs them with the request id', () => {
    const { response, host: h } = host(request);
    new HttpExceptionFilter().catch(new Error('connection string postgres://secret'), h);
    const body = response.json.mock.calls[0][0];
    expect(response.status).toHaveBeenCalledWith(500);
    expect(body).toMatchObject({ message: 'Internal server error', code: 'INTERNAL_SERVER_ERROR' });
    expect(JSON.stringify(body)).not.toContain('secret');
    expect(logSpy.mock.calls[0][0]).toContain('rid-1');
    expect(logSpy.mock.calls[0][0]).toContain('connection string');
  });

  it('logs non-Error throwables and uses a null request id when none exists', () => {
    const { response, host: h } = host({ url: '/x', method: 'POST', headers: {} });
    new HttpExceptionFilter().catch('string thrown', h);
    expect(response.json.mock.calls[0][0].requestId).toBeNull();
    expect(logSpy).toHaveBeenCalled();
  });
});

describe('validateEnv', () => {
  const base = { DATABASE_URL: 'postgres://x', JWT_SECRET: 'a-sufficiently-long-secret' };
  const prod = { ...base, NODE_ENV: 'production', WEBHOOK_SECRET: 'strong-webhook-secret-value', MFA_ENCRYPTION_KEY: 'ab'.repeat(32) };

  it('applies defaults and caches the result for getEnv', () => {
    const env = validateEnv(base as any);
    expect(env).toMatchObject({ NODE_ENV: 'development', PORT: 3000, AI_PROVIDER: 'mock', PAYMENT_PROVIDER: 'mock' });
    expect(getEnv()).toBe(env);
  });

  it('rejects missing or too-short required values', () => {
    expect(() => validateEnv({ JWT_SECRET: 'a-sufficiently-long-secret' } as any)).toThrow(/DATABASE_URL/);
    expect(() => validateEnv({ ...base, JWT_SECRET: 'short' } as any)).toThrow(/JWT_SECRET/);
    expect(() => validateEnv({ ...base, PAYMENT_PROVIDER: 'paypal' } as any)).toThrow(/PAYMENT_PROVIDER/);
  });

  it('accepts a complete production config', () => {
    expect(validateEnv(prod as any).NODE_ENV).toBe('production');
    expect(validateEnv({ ...prod, WEBHOOK_SECRET: undefined, STRIPE_WEBHOOK_SECRET: 'strong-stripe-secret' } as any).NODE_ENV).toBe('production');
  });

  it.each([
    ['weak JWT secret', { JWT_SECRET: 'change-me-change-me' }, null],
    ['known default JWT secret', { JWT_SECRET: 'super-secret-loadify-jwt-key-pakistan-2026' }, /weak\/default/],
    ['missing webhook secret', { WEBHOOK_SECRET: undefined }, /WEBHOOK_SECRET/],
    ['weak webhook secret', { WEBHOOK_SECRET: 'change-me' }, /WEBHOOK_SECRET/],
    ['missing MFA key', { MFA_ENCRYPTION_KEY: undefined }, /MFA_ENCRYPTION_KEY/],
    ['malformed MFA key', { MFA_ENCRYPTION_KEY: 'not-hex' }, /MFA_ENCRYPTION_KEY/],
    ['short MFA key', { MFA_ENCRYPTION_KEY: 'ab'.repeat(16) }, /MFA_ENCRYPTION_KEY/],
  ])('rejects production config with %s', (_n, over, re) => {
    const cfg = { ...prod, ...over } as any;
    if (re === null) { expect(() => validateEnv(cfg)).not.toThrow(); return; }
    expect(() => validateEnv(cfg)).toThrow(re);
  });

  it('does not require MFA/webhook secrets outside production', () => {
    expect(() => validateEnv({ ...base, NODE_ENV: 'test' } as any)).not.toThrow();
  });
});

describe('assertSafeExternalUrl', () => {
  it('rejects empty and malformed URLs and non-http(s) schemes', () => {
    expect(() => assertSafeExternalUrl('  ')).toThrow('URL is required');
    expect(() => assertSafeExternalUrl('not a url')).toThrow('Invalid URL');
    expect(() => assertSafeExternalUrl('ftp://example.com/x')).toThrow('Only http(s)');
    expect(() => assertSafeExternalUrl('file:///etc/passwd')).toThrow('Only http(s)');
  });

  it.each([
    'http://localhost/x', 'http://127.0.0.1/x', 'http://127.1/x', 'http://2130706433/x', 'http://10.0.0.5/x', 'http://192.168.1.1/x',
    'http://169.254.169.254/latest/meta-data', 'http://172.16.0.1/x', 'http://172.31.255.255/x', 'http://0.0.0.0/x',
    'http://[::1]/x', 'http://[::]/x', 'http://[::ffff:127.0.0.1]/x', 'http://[::ffff:7f00:1]/x', 'http://[fd00::1]/x', 'http://[fe80::1]/x',
    'http://100.64.0.1/x', 'http://100.127.255.255/x', 'http://metadata.google.internal/x',
  ])('blocks private/internal target %s', (u) => {
    expect(() => assertSafeExternalUrl(u)).toThrow(BadRequestException);
  });

  it.each(['http://172.15.0.1/x', 'http://172.32.0.1/x', 'http://100.63.0.1/x', 'http://100.128.0.1/x'])('does not over-block public address %s', (u) => {
    expect(assertSafeExternalUrl(u)).toBe(u);
  });

  it('allows public https URLs, inline images and local storage paths', () => {
    expect(assertSafeExternalUrl(' https://cdn.example.com/a.png ')).toBe('https://cdn.example.com/a.png');
    expect(assertSafeExternalUrl('data:image/png;base64,AAAA')).toBe('data:image/png;base64,AAAA');
    expect(assertSafeExternalUrl('/uploads/a/b-c.pdf')).toBe('/uploads/a/b-c.pdf');
  });

  it('rejects other data URLs and path-traversal-looking storage paths', () => {
    expect(() => assertSafeExternalUrl('data:text/html;base64,AAAA')).toThrow(BadRequestException);
    expect(() => assertSafeExternalUrl('/uploads/../../etc/passwd')).toThrow(BadRequestException);
  });

  it('enforces the host allowlist, including subdomains but not look-alikes', () => {
    const allow = ['cdn.example.com'];
    expect(() => assertSafeExternalUrl('https://cdn.example.com/x', allow)).not.toThrow();
    expect(() => assertSafeExternalUrl('https://a.cdn.example.com/x', allow)).not.toThrow();
    expect(() => assertSafeExternalUrl('https://evilcdn.example.com/x', allow)).toThrow('allowlist');
    expect(() => assertSafeExternalUrl('https://cdn.example.com.evil.io/x', allow)).toThrow('allowlist');
    expect(() => assertSafeExternalUrl('https://other.io/x', [])).not.toThrow();
  });
});

describe('initObservability', () => {
  const saved = { s: process.env.SENTRY_DSN, o: process.env.OTEL_EXPORTER_OTLP_ENDPOINT };
  afterEach(() => {
    saved.s === undefined ? delete process.env.SENTRY_DSN : (process.env.SENTRY_DSN = saved.s);
    saved.o === undefined ? delete process.env.OTEL_EXPORTER_OTLP_ENDPOINT : (process.env.OTEL_EXPORTER_OTLP_ENDPOINT = saved.o);
  });

  it('is a no-op without configuration', async () => {
    delete process.env.SENTRY_DSN;
    delete process.env.OTEL_EXPORTER_OTLP_ENDPOINT;
    await expect(initObservability('api')).resolves.toBeUndefined();
  });

  it('survives a missing Sentry package and announces the OTEL endpoint', async () => {
    process.env.SENTRY_DSN = 'https://k@o.ingest.sentry.io/1';
    process.env.OTEL_EXPORTER_OTLP_ENDPOINT = 'http://otel:4318';
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    await expect(initObservability('api')).resolves.toBeUndefined();
    expect(info).toHaveBeenCalledWith(expect.stringContaining('http://otel:4318'));
    info.mockRestore();
  });
});

describe('CurrentUser decorator', () => {
  it('returns request.user', () => {
    class T { handler(@CurrentUser() _u: any) {} }
    const meta = Reflect.getMetadata('__routeArguments__', T, 'handler');
    const factory = (Object.values(meta)[0] as any).factory;
    expect(factory(undefined, { switchToHttp: () => ({ getRequest: () => ({ user: { id: 'u1' } }) }) })).toEqual({ id: 'u1' });
  });
});

describe('storage URL helpers', () => {
  const saved = { h: process.env.STORAGE_PUBLIC_HOST, e: process.env.STORAGE_ENDPOINT };
  afterEach(() => {
    saved.h === undefined ? delete process.env.STORAGE_PUBLIC_HOST : (process.env.STORAGE_PUBLIC_HOST = saved.h);
    saved.e === undefined ? delete process.env.STORAGE_ENDPOINT : (process.env.STORAGE_ENDPOINT = saved.e);
  });

  it('derives allowed hosts from the public host and endpoint, ignoring a malformed endpoint', () => {
    expect(storageAllowedHostsFromEnv({})).toEqual([]);
    expect(storageAllowedHostsFromEnv({ STORAGE_PUBLIC_HOST: 'cdn.x.com', STORAGE_ENDPOINT: 'https://s3.x.com:9000' })).toEqual(['cdn.x.com', 's3.x.com']);
    expect(storageAllowedHostsFromEnv({ STORAGE_ENDPOINT: 'nope' })).toEqual([]);
  });

  it('assertStoredFileUrl rejects non-strings and unsafe URLs, and accepts public URLs when storage is unconfigured', () => {
    delete process.env.STORAGE_PUBLIC_HOST;
    delete process.env.STORAGE_ENDPOINT;
    expect(() => assertStoredFileUrl(42)).toThrow('file URL string');
    expect(() => assertStoredFileUrl('javascript:alert(1)')).toThrow(BadRequestException);
    expect(assertStoredFileUrl(' https://anywhere.example/a.png ')).toBe('https://anywhere.example/a.png');
  });

  it('restricts URLs to the storage hosts once object storage is configured', () => {
    process.env.STORAGE_PUBLIC_HOST = 'cdn.loadify.pk';
    expect(assertStoredFileUrl('https://cdn.loadify.pk/a.png')).toBe('https://cdn.loadify.pk/a.png');
    expect(assertStoredFileUrl('/uploads/a.png')).toBe('/uploads/a.png');
    expect(() => assertStoredFileUrl('https://attacker.example/a.png')).toThrow('allowlist');
  });
});
