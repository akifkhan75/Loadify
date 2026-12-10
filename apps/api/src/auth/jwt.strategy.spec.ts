import { ForbiddenException } from '@nestjs/common';

async function load(cookieAuth: boolean) {
  process.env.JWT_SECRET = 'secret';
  process.env.COOKIE_AUTH_ENABLED = cookieAuth ? 'true' : 'false';
  const mod = await import('./jwt.strategy.js');
  return new mod.JwtStrategy(prismaMock as any);
}

const prismaMock = { session: { findFirst: vi.fn() } };

const payload = { sub: 'u1', mobile: '+92', role: 'USER', sid: 's1' };

describe('JwtStrategy', () => {
  const original = { s: process.env.JWT_SECRET, c: process.env.COOKIE_AUTH_ENABLED };
  beforeEach(() => {
    prismaMock.session.findFirst.mockReset();
    prismaMock.session.findFirst.mockResolvedValue({ id: 's1' });
  });
  afterEach(() => {
    original.s === undefined ? delete process.env.JWT_SECRET : (process.env.JWT_SECRET = original.s);
    original.c === undefined ? delete process.env.COOKIE_AUTH_ENABLED : (process.env.COOKIE_AUTH_ENABLED = original.c);
  });

  it('refuses to start without JWT_SECRET', async () => {
    const { JwtStrategy } = await import('./jwt.strategy.js');
    delete process.env.JWT_SECRET;
    expect(() => new JwtStrategy({} as any)).toThrow('JWT_SECRET is required');
  });

  it('maps the payload and defaults mfaVerified to true unless explicitly false', async () => {
    const s = await load(false);
    const bearer = { method: 'POST', headers: { authorization: 'Bearer x' } };
    expect(await s.validate(bearer, payload)).toEqual({ id: 'u1', mobile: '+92', role: 'USER', mfaVerified: true });
    expect((await s.validate(bearer, { ...payload, mfaVerified: false })).mfaVerified).toBe(false);
  });

  it('does not require CSRF for bearer-token requests, even unsafe ones', async () => {
    const s = await load(true);
    await expect(s.validate({ method: 'DELETE', headers: { authorization: 'Bearer x' } }, payload)).resolves.toBeDefined();
  });

  it('allows safe cookie-authenticated requests without CSRF', async () => {
    const s = await load(true);
    await expect(s.validate({ method: 'GET', headers: { cookie: 'loadify_access_token=t' } }, payload)).resolves.toBeDefined();
  });

  it('requires a matching CSRF token on unsafe cookie-authenticated requests', async () => {
    const s = await load(true);
    const base = { method: 'POST', headers: { cookie: 'loadify_access_token=t; loadify_csrf=c1' } };
    await expect(s.validate(base, payload)).rejects.toThrow(ForbiddenException);
    await expect(
      s.validate({ method: 'POST', headers: { ...base.headers, 'x-csrf-token': 'wrong' } }, payload),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      s.validate({ method: 'POST', headers: { ...base.headers, 'x-csrf-token': 'c1' } }, payload),
    ).resolves.toMatchObject({ id: 'u1' });
  });

  it('ties the token to its session: revoked, expired, foreign or missing sessions are refused immediately', async () => {
    const s = await load(false);
    const bearer = { method: 'GET', headers: { authorization: 'Bearer x' } };
    prismaMock.session.findFirst.mockResolvedValue(null);
    await expect(s.validate(bearer, payload)).rejects.toThrow('Session is no longer valid');
    const where = prismaMock.session.findFirst.mock.calls[0][0].where;
    expect(where).toMatchObject({ id: 's1', accountId: 'u1', isRevoked: false });
    expect(where.expiresAt.gt).toBeInstanceOf(Date);
  });

  it('refuses tokens that carry no session id (issued before sessions were bound)', async () => {
    const s = await load(false);
    const bearer = { method: 'GET', headers: { authorization: 'Bearer x' } };
    await expect(s.validate(bearer, { sub: 'u1', mobile: '+92', role: 'USER' })).rejects.toThrow('Session is no longer valid');
    await expect(s.validate(bearer, { ...payload, sid: 5 })).rejects.toThrow();
    expect(prismaMock.session.findFirst).not.toHaveBeenCalled();
  });
});
