import { ForbiddenException } from '@nestjs/common';

const tokens = { access_token: 'AT', refresh_token: 'RT', user: { id: 'u1' } };

async function build(cookieAuth: boolean) {
  process.env.COOKIE_AUTH_ENABLED = cookieAuth ? 'true' : 'false';
  vi.resetModules();
  const { AuthController } = await import('./auth.controller.js');
  const svc: any = {
    register: vi.fn().mockResolvedValue({ ...tokens }),
    login: vi.fn().mockResolvedValue({ ...tokens }),
    refreshToken: vi.fn().mockResolvedValue({ ...tokens }),
    logout: vi.fn().mockResolvedValue(undefined),
    verifyMfaLogin: vi.fn().mockResolvedValue({ ...tokens }),
    verifyOAuthIdToken: vi.fn().mockResolvedValue({ subject: 'sub', email: 'e@x.y' }),
    oauthLogin: vi.fn().mockResolvedValue({ ...tokens }),
    listSessions: vi.fn().mockResolvedValue([]),
    getProfile: vi.fn().mockResolvedValue({ id: 'u1' }),
    revokeSession: vi.fn().mockResolvedValue({}),
    requestPasswordReset: vi.fn().mockResolvedValue({}),
    confirmPasswordReset: vi.fn().mockResolvedValue({}),
    requestMobileVerification: vi.fn().mockResolvedValue({}),
    confirmMobileVerification: vi.fn().mockResolvedValue({}),
    enrollMfa: vi.fn().mockResolvedValue({}),
    verifyAndEnableMfa: vi.fn().mockResolvedValue({}),
  };
  return { controller: new AuthController(svc), svc };
}

const res = () => {
  const r: any = { cookie: vi.fn(), clearCookie: vi.fn() };
  r.json = vi.fn().mockReturnValue(r);
  return r;
};
const req = (cookie?: string, headers: any = {}) => ({
  ip: '9.9.9.9',
  headers: { 'user-agent': 'UA', ...(cookie ? { cookie } : {}), ...headers },
});

describe('AuthController', () => {
  const prev = process.env.COOKIE_AUTH_ENABLED;
  afterAll(() => {
    prev === undefined ? delete process.env.COOKIE_AUTH_ENABLED : (process.env.COOKIE_AUTH_ENABLED = prev);
  });

  describe('bearer mode (COOKIE_AUTH_ENABLED=false)', () => {
    it('returns tokens in the body and sets no cookies', async () => {
      const { controller, svc } = await build(false);
      const r = res();
      await controller.login({ mobile: 'm', password: 'p' } as any, req(), r);
      expect(r.cookie).not.toHaveBeenCalled();
      expect(r.json).toHaveBeenCalledWith(expect.objectContaining({ access_token: 'AT', refresh_token: 'RT' }));
      expect(svc.login).toHaveBeenCalledWith(expect.anything(), { ipAddress: '9.9.9.9', deviceInfo: 'UA' });
    });

    it('uses the body refresh token and never reads cookies', async () => {
      const { controller, svc } = await build(false);
      await controller.refresh({ refreshToken: 'BODY' }, req('loadify_refresh_token=COOKIE'), res());
      expect(svc.refreshToken).toHaveBeenCalledWith('BODY', expect.anything());
      const r = res();
      await controller.logout({}, req('loadify_refresh_token=COOKIE'), r);
      expect(svc.logout).toHaveBeenCalledWith(undefined);
      expect(r.clearCookie).not.toHaveBeenCalled();
    });
  });

  describe('cookie mode (COOKIE_AUTH_ENABLED=true)', () => {
    it.each(['register', 'login'] as const)('%s sets httpOnly cookies and keeps tokens out of the body', async (fn) => {
      const { controller } = await build(true);
      const r = res();
      await (controller as any)[fn]({ mobile: 'm', password: 'p' }, req(), r);
      const calls = Object.fromEntries(r.cookie.mock.calls.map((c: any) => [c[0], c]));
      expect(calls.loadify_access_token[2]).toMatchObject({ httpOnly: true, sameSite: 'strict', path: '/api', maxAge: 900000 });
      expect(calls.loadify_refresh_token[2]).toMatchObject({ httpOnly: true, sameSite: 'strict', path: '/api/v1/auth' });
      expect(calls.loadify_csrf[2]).toMatchObject({ httpOnly: false, sameSite: 'strict', path: '/' });
      expect(calls.loadify_csrf[1]).toMatch(/^[0-9a-f]{64}$/);
      const body = r.json.mock.calls[0][0];
      expect(body.access_token).toBeUndefined();
      expect(body.refresh_token).toBeUndefined();
      expect(body.user).toEqual({ id: 'u1' });
    });

    it('scopes cookies so a browser sends them to every endpoint that needs them', async () => {
      const { controller } = await build(true);
      const r = res();
      await controller.login({ mobile: 'm', password: 'p' } as any, req(), r);
      const opts = Object.fromEntries(r.cookie.mock.calls.map((c: any) => [c[0], c[2]]));
      const covers = (cookiePath: string, url: string) => url === cookiePath || url.startsWith(cookiePath.endsWith('/') ? cookiePath : cookiePath + '/');

      // Browsers only send a cookie when its Path is a prefix of the request path.
      expect(covers(opts.loadify_refresh_token.path, '/api/v1/auth/refresh')).toBe(true);
      expect(covers(opts.loadify_refresh_token.path, '/api/v1/auth/logout')).toBe(true);
      expect(covers(opts.loadify_refresh_token.path, '/api/v1/shipments')).toBe(false);
      expect(covers(opts.loadify_access_token.path, '/api/v1/shipments')).toBe(true);
      expect(covers(opts.loadify_csrf.path, '/api/v1/auth/refresh')).toBe(true);

      // Refresh is CSRF-checked and happens after the access cookie expires, so the CSRF cookie must outlive it.
      expect(opts.loadify_csrf.maxAge).toBeGreaterThanOrEqual(opts.loadify_refresh_token.maxAge);
      expect(opts.loadify_csrf.maxAge).toBeGreaterThan(opts.loadify_access_token.maxAge);
    });

    it('refreshes from the cookie when the CSRF token matches', async () => {
      const { controller, svc } = await build(true);
      await controller.refresh({}, req('loadify_refresh_token=RT0; loadify_csrf=c1', { 'x-csrf-token': 'c1' }), res());
      expect(svc.refreshToken).toHaveBeenCalledWith('RT0', expect.anything());
    });

    it('rejects cookie refresh without a valid CSRF token', async () => {
      const { controller, svc } = await build(true);
      await expect(controller.refresh({}, req('loadify_refresh_token=RT0; loadify_csrf=c1'), res())).rejects.toThrow(ForbiddenException);
      expect(svc.refreshToken).not.toHaveBeenCalled();
    });

    it('prefers an explicit body token over the cookie', async () => {
      const { controller, svc } = await build(true);
      await controller.refresh({ refreshToken: 'BODY' }, req('loadify_refresh_token=RT0'), res());
      expect(svc.refreshToken).toHaveBeenCalledWith('BODY', expect.anything());
    });

    it('passes no token when neither body nor cookie has one', async () => {
      const { controller, svc } = await build(true);
      await controller.refresh({}, req(), res());
      expect(svc.refreshToken).toHaveBeenCalledWith(undefined, expect.anything());
    });

    it('logout revokes the cookie session and clears all three cookies', async () => {
      const { controller, svc } = await build(true);
      const r = res();
      await controller.logout({}, req('loadify_refresh_token=RT0; loadify_csrf=c1', { 'x-csrf-token': 'c1' }), r);
      expect(svc.logout).toHaveBeenCalledWith('RT0');
      expect(r.clearCookie.mock.calls.map((c: any) => c[0]).sort()).toEqual(
        ['loadify_access_token', 'loadify_csrf', 'loadify_refresh_token'],
      );
      // clearCookie only works when Path matches the one used at set-time.
      const login = res();
      await controller.login({ mobile: 'm', password: 'p' } as any, req(), login);
      const setPaths = Object.fromEntries(login.cookie.mock.calls.map((c: any) => [c[0], c[2].path]));
      const clearPaths = Object.fromEntries(r.clearCookie.mock.calls.map((c: any) => [c[0], c[1].path]));
      expect(clearPaths).toEqual(setPaths);
    });
  });

  describe('other endpoints delegate with the authenticated identity', () => {
    it('mfa verify / oauth issue tokens through the same response path', async () => {
      const { controller, svc } = await build(false);
      const r = res();
      await controller.verifyMfa({ id: 'adm' }, { token: '123456' } as any, req(), r);
      expect(svc.verifyMfaLogin).toHaveBeenCalledWith('adm', '123456', expect.anything());
      const r2 = res();
      await controller.oauth({ provider: 'google', idToken: 't', firstName: 'A', lastName: 'B' } as any, req(), r2);
      expect(svc.oauthLogin).toHaveBeenCalledWith('google', 'sub', { email: 'e@x.y', firstName: 'A', lastName: 'B' }, expect.anything());
    });

    it('scopes sessions, OTP and MFA calls to the caller', async () => {
      const { controller, svc } = await build(false);
      const user = { id: 'u1', mobile: '+92' };
      await controller.me(user);
      expect(svc.getProfile).toHaveBeenCalledWith('u1');
      await controller.listSessions(user);
      expect(svc.listSessions).toHaveBeenCalledWith('u1');
      await controller.revokeSession(user, 's1');
      expect(svc.revokeSession).toHaveBeenCalledWith('u1', 's1');
      await controller.requestReset({ mobile: '+92' } as any);
      expect(svc.requestPasswordReset).toHaveBeenCalledWith('+92');
      await controller.confirmReset({ mobile: '+92', code: '1', newPassword: 'n' } as any);
      expect(svc.confirmPasswordReset).toHaveBeenCalledWith('+92', '1', 'n');
      await controller.requestMobileVerify(user);
      expect(svc.requestMobileVerification).toHaveBeenCalledWith('u1', '+92');
      await controller.confirmMobileVerify(user, { code: '9' } as any);
      expect(svc.confirmMobileVerification).toHaveBeenCalledWith('u1', '9');
      await controller.enrollMfa(user);
      expect(svc.enrollMfa).toHaveBeenCalledWith('u1');
      await controller.enableMfa(user, { token: 't' } as any);
      expect(svc.verifyAndEnableMfa).toHaveBeenCalledWith('u1', 't');
    });
  });
});
