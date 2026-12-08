import * as nodeCrypto from 'crypto';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';

vi.hoisted(() => {
  process.env.MFA_ENCRYPTION_KEY = 'ab'.repeat(32);
});

vi.mock('argon2', () => ({
  hash: vi.fn(async (v: string) => `hashed:${v}`),
  verify: vi.fn(async (hash: string, v: string) => hash === `hashed:${v}`),
  argon2id: 2,
}));

import { AuthService } from './auth.service.js';

function totp(secretB64url: string, offsetSteps = 0, now = Date.now()): string {
  const secret = Buffer.from(secretB64url, 'base64url');
  const counter = Math.floor(now / 1000 / 30) + offsetSteps;
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const hmac = nodeCrypto.createHmac('sha1', secret).update(buf).digest();
  const o = hmac[hmac.length - 1] & 0xf;
  const code =
    ((hmac[o] & 0x7f) << 24) | ((hmac[o + 1] & 0xff) << 16) | ((hmac[o + 2] & 0xff) << 8) | (hmac[o + 3] & 0xff);
  return String(code % 1_000_000).padStart(6, '0');
}

describe('AuthService security paths', () => {
  let service: AuthService;
  let prisma: any;
  let jwt: { sign: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    prisma = {
      account: {
        findUnique: vi.fn(),
        findUniqueOrThrow: vi.fn(),
        findFirst: vi.fn(),
        create: vi.fn(),
        update: vi.fn().mockResolvedValue({}),
      },
      userProfile: { create: vi.fn() },
      session: {
        create: vi.fn().mockResolvedValue({}),
        update: vi.fn().mockResolvedValue({}),
        updateMany: vi.fn().mockResolvedValue({}),
        findMany: vi.fn(),
        findFirst: vi.fn(),
      },
      auditLog: { create: vi.fn().mockResolvedValue({}) },
      otpChallenge: { create: vi.fn(), findFirst: vi.fn(), update: vi.fn().mockResolvedValue({}) },
      $transaction: vi.fn(async (ops: any) => (Array.isArray(ops) ? Promise.all(ops) : ops(prisma))),
    };
    jwt = { sign: vi.fn().mockReturnValue('jwt') };
    service = new AuthService(prisma, jwt as any);
  });

  afterEach(() => {
    vi.useRealTimers();
    delete process.env.GOOGLE_OAUTH_CLIENT_ID;
    delete process.env.APPLE_OAUTH_CLIENT_ID;
  });

  describe('login lockout', () => {
    const base = { id: 'a1', mobile: '+92300', password: 'hashed:right', failedLoginCount: 0, lockedUntil: null, role: 'USER' };

    it('rejects a locked account before checking the password', async () => {
      prisma.account.findUnique.mockResolvedValue({ ...base, lockedUntil: new Date(Date.now() + 60_000) });
      await expect(service.login({ mobile: base.mobile, password: 'right' } as any)).rejects.toThrow(ForbiddenException);
      expect(prisma.account.update).not.toHaveBeenCalled();
    });

    it('rejects accounts without a password (e.g. OAuth-only)', async () => {
      prisma.account.findUnique.mockResolvedValue({ ...base, password: null });
      await expect(service.login({ mobile: base.mobile, password: 'x' } as any)).rejects.toThrow(UnauthorizedException);
    });

    it('increments the failure counter without locking below the threshold', async () => {
      prisma.account.findUnique.mockResolvedValue({ ...base, failedLoginCount: 2 });
      await expect(service.login({ mobile: base.mobile, password: 'wrong' } as any)).rejects.toThrow(UnauthorizedException);
      expect(prisma.account.update).toHaveBeenCalledWith({
        where: { id: 'a1' },
        data: { failedLoginCount: 3, lockedUntil: null },
      });
    });

    it('locks the account on the fifth consecutive failure', async () => {
      prisma.account.findUnique.mockResolvedValue({ ...base, failedLoginCount: 4 });
      await expect(service.login({ mobile: base.mobile, password: 'wrong' } as any)).rejects.toThrow(UnauthorizedException);
      const data = prisma.account.update.mock.calls[0][0].data;
      expect(data.failedLoginCount).toBe(5);
      expect(data.lockedUntil.getTime()).toBeGreaterThan(Date.now() + 14 * 60_000);
    });

    it('allows login again once the lock has expired and resets the counter', async () => {
      prisma.account.findUnique.mockResolvedValue({
        ...base,
        failedLoginCount: 5,
        lockedUntil: new Date(Date.now() - 1000),
      });
      const res = await service.login({ mobile: base.mobile, password: 'right' } as any);
      expect(res.access_token).toBe('jwt');
      expect(prisma.account.update).toHaveBeenCalledWith({
        where: { id: 'a1' },
        data: { failedLoginCount: 0, lockedUntil: null },
      });
    });

    it('marks the token mfaVerified=false for MFA-enabled accounts', async () => {
      prisma.account.findUnique.mockResolvedValue({ ...base, mfaEnabled: true });
      await service.login({ mobile: base.mobile, password: 'right' } as any);
      expect(jwt.sign).toHaveBeenCalledWith(expect.objectContaining({ mfaVerified: false }));
    });
  });

  describe('getProfile', () => {
    it('returns only safe account fields for the caller', async () => {
      prisma.account.findUnique.mockResolvedValue({ id: 'a1', mobile: '+92', role: 'USER' });
      expect(await service.getProfile('a1')).toEqual({ id: 'a1', mobile: '+92', role: 'USER' });
      const args = prisma.account.findUnique.mock.calls[0][0];
      expect(args.where).toEqual({ id: 'a1' });
      expect(Object.keys(args.select).sort()).toEqual(['firstName', 'id', 'lastName', 'mfaEnabled', 'mobile', 'mobileVerified', 'role']);
      expect(args.select.password).toBeUndefined();
      expect(args.select.mfaSecret).toBeUndefined();
    });

    it('rejects tokens whose account was deleted', async () => {
      prisma.account.findUnique.mockResolvedValue(null);
      await expect(service.getProfile('gone')).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('sessions', () => {
    it('lists only active sessions for the account', async () => {
      prisma.session.findMany.mockResolvedValue([{ id: 's1' }]);
      expect(await service.listSessions('a1')).toEqual([{ id: 's1' }]);
      expect(prisma.session.findMany.mock.calls[0][0].where).toMatchObject({ accountId: 'a1', isRevoked: false });
    });

    it('revokes a session owned by the caller', async () => {
      prisma.session.findFirst.mockResolvedValue({ id: 's1' });
      expect(await service.revokeSession('a1', 's1')).toEqual({ message: 'Session revoked' });
      expect(prisma.session.findFirst).toHaveBeenCalledWith({ where: { id: 's1', accountId: 'a1' } });
    });

    it("refuses to revoke another account's session", async () => {
      prisma.session.findFirst.mockResolvedValue(null);
      await expect(service.revokeSession('a1', 's9')).rejects.toThrow(NotFoundException);
      expect(prisma.session.update).not.toHaveBeenCalled();
    });

    it('logout is a no-op without a token', async () => {
      await service.logout('');
      expect(prisma.session.updateMany).not.toHaveBeenCalled();
    });
  });

  describe('password reset', () => {
    it('does not reveal whether the account exists', async () => {
      prisma.account.findUnique.mockResolvedValue(null);
      const res = await service.requestPasswordReset('+92300');
      expect(res).toEqual({ message: 'If the account exists, an OTP was sent' });
      expect(prisma.otpChallenge.create).not.toHaveBeenCalled();
    });

    it('creates a hashed challenge and exposes the debug code outside production', async () => {
      prisma.account.findUnique.mockResolvedValue({ id: 'a1' });
      const res: any = await service.requestPasswordReset('+92300');
      expect(res.debugCode).toMatch(/^\d{6}$/);
      const data = prisma.otpChallenge.create.mock.calls[0][0].data;
      expect(data.codeHash).toBe(`hashed:${res.debugCode}`);
      expect(data.purpose).toBe('RESET_PASSWORD');
    });

    it('never returns the OTP in production', async () => {
      const prev = process.env.NODE_ENV;
      process.env.NODE_ENV = 'production';
      try {
        prisma.account.findUnique.mockResolvedValue({ id: 'a1' });
        const res: any = await service.requestPasswordReset('+92300');
        expect(res.debugCode).toBeUndefined();
      } finally {
        process.env.NODE_ENV = prev;
      }
    });

    it('rejects when no live challenge exists', async () => {
      prisma.otpChallenge.findFirst.mockResolvedValue(null);
      await expect(service.confirmPasswordReset('+92300', '123456', 'newpass')).rejects.toThrow(BadRequestException);
    });

    it('locks out after 5 attempts', async () => {
      prisma.otpChallenge.findFirst.mockResolvedValue({ id: 'c1', attempts: 5, codeHash: 'hashed:123456' });
      await expect(service.confirmPasswordReset('+92300', '123456', 'newpass')).rejects.toThrow(ForbiddenException);
    });

    it('counts a wrong code as an attempt', async () => {
      prisma.otpChallenge.findFirst.mockResolvedValue({ id: 'c1', attempts: 0, codeHash: 'hashed:123456' });
      await expect(service.confirmPasswordReset('+92300', '000000', 'newpass')).rejects.toThrow(BadRequestException);
      expect(prisma.otpChallenge.update).toHaveBeenCalledWith({
        where: { id: 'c1' },
        data: { attempts: { increment: 1 } },
      });
    });

    it('updates the password, consumes the OTP and revokes all sessions', async () => {
      prisma.otpChallenge.findFirst.mockResolvedValue({ id: 'c1', accountId: 'a1', attempts: 0, codeHash: 'hashed:123456' });
      expect(await service.confirmPasswordReset('+92300', '123456', 'newpass')).toEqual({ message: 'Password updated' });
      expect(prisma.account.update).toHaveBeenCalledWith({
        where: { id: 'a1' },
        data: { password: 'hashed:newpass', failedLoginCount: 0, lockedUntil: null },
      });
      expect(prisma.session.updateMany).toHaveBeenCalledWith({
        where: { accountId: 'a1' },
        data: { isRevoked: true },
      });
    });
  });

  describe('mobile verification', () => {
    it('issues an OTP and hides it in production', async () => {
      const res: any = await service.requestMobileVerification('a1', '+92300');
      expect(res.debugCode).toMatch(/^\d{6}$/);
      const prev = process.env.NODE_ENV;
      process.env.NODE_ENV = 'production';
      try {
        expect(await service.requestMobileVerification('a1', '+92300')).toEqual({ message: 'OTP sent' });
      } finally {
        process.env.NODE_ENV = prev;
      }
    });

    it('rejects missing, exhausted and wrong codes', async () => {
      prisma.account.findUniqueOrThrow.mockResolvedValue({ mobile: '+92300' });
      prisma.otpChallenge.findFirst.mockResolvedValueOnce(null);
      await expect(service.confirmMobileVerification('a1', '1')).rejects.toThrow(BadRequestException);

      prisma.otpChallenge.findFirst.mockResolvedValueOnce({ id: 'c', attempts: 5, codeHash: 'hashed:1' });
      await expect(service.confirmMobileVerification('a1', '1')).rejects.toThrow(ForbiddenException);

      prisma.otpChallenge.findFirst.mockResolvedValueOnce({ id: 'c', attempts: 0, codeHash: 'hashed:1' });
      await expect(service.confirmMobileVerification('a1', '2')).rejects.toThrow(BadRequestException);
      expect(prisma.otpChallenge.update).toHaveBeenCalledWith({ where: { id: 'c' }, data: { attempts: { increment: 1 } } });
    });

    it('marks the mobile verified on a correct code', async () => {
      prisma.account.findUniqueOrThrow.mockResolvedValue({ mobile: '+92300' });
      prisma.otpChallenge.findFirst.mockResolvedValue({ id: 'c', attempts: 0, codeHash: 'hashed:111111' });
      expect(await service.confirmMobileVerification('a1', '111111')).toEqual({ message: 'Mobile verified' });
      expect(prisma.account.update).toHaveBeenCalledWith({ where: { id: 'a1' }, data: { mobileVerified: true } });
    });
  });

  describe('MFA', () => {
    async function enrolled() {
      prisma.account.findUniqueOrThrow.mockResolvedValue({ id: 'adm', role: 'ADMIN', mobile: '+92300' });
      const { secret, otpauthUrl } = await service.enrollMfa('adm');
      const stored = prisma.account.update.mock.calls[0][0].data.mfaSecret as string;
      prisma.account.update.mockClear();
      return { secret, otpauthUrl, stored };
    }

    it('only enrolls ADMIN accounts', async () => {
      prisma.account.findUniqueOrThrow.mockResolvedValue({ id: 'u', role: 'USER' });
      await expect(service.enrollMfa('u')).rejects.toThrow(ForbiddenException);
    });

    it('stores the secret encrypted, never in plaintext', async () => {
      const { secret, otpauthUrl, stored } = await enrolled();
      expect(stored.startsWith('enc:')).toBe(true);
      expect(stored).not.toContain(secret);
      expect(otpauthUrl).toContain(`secret=${secret}`);
    });

    it('enables MFA with a valid current token and rejects replay of the same step', async () => {
      const { secret, stored } = await enrolled();
      prisma.account.findUniqueOrThrow.mockResolvedValue({ id: 'adm', mfaSecret: stored });
      await expect(service.verifyAndEnableMfa('adm', totp(secret))).resolves.toEqual({ message: 'MFA enabled' });
      expect(prisma.account.update).toHaveBeenCalledWith({ where: { id: 'adm' }, data: { mfaEnabled: true } });
      await expect(service.verifyAndEnableMfa('adm', totp(secret))).rejects.toThrow('Invalid MFA token');
    });

    it('accepts tokens within the +/-1 step window but not outside it', async () => {
      const { secret, stored } = await enrolled();
      prisma.account.findUniqueOrThrow.mockResolvedValue({ id: 'adm', mfaSecret: stored });
      await expect(service.verifyAndEnableMfa('adm', totp(secret, -1))).resolves.toBeDefined();
      await expect(service.verifyAndEnableMfa('adm', totp(secret, 3))).rejects.toThrow(UnauthorizedException);
    });

    it('rejects enabling when not enrolled or when the token is wrong', async () => {
      prisma.account.findUniqueOrThrow.mockResolvedValue({ id: 'adm', mfaSecret: null });
      await expect(service.verifyAndEnableMfa('adm', '000000')).rejects.toThrow(BadRequestException);
      const { stored } = await enrolled();
      prisma.account.findUniqueOrThrow.mockResolvedValue({ id: 'adm', mfaSecret: stored });
      await expect(service.verifyAndEnableMfa('adm', 'nope')).rejects.toThrow(UnauthorizedException);
    });

    it('issues an mfaVerified=true token pair on a correct login challenge', async () => {
      const { secret, stored } = await enrolled();
      prisma.account.findUniqueOrThrow.mockResolvedValue({ id: 'adm', role: 'ADMIN', mfaEnabled: true, mfaSecret: stored });
      const res = await service.verifyMfaLogin('adm', totp(secret), { ipAddress: '1.1.1.1' });
      expect(res.access_token).toBe('jwt');
      expect(jwt.sign).toHaveBeenCalledWith(expect.objectContaining({ mfaVerified: true }));
    });

    it('refuses the login challenge when MFA is off or the token is wrong', async () => {
      prisma.account.findUniqueOrThrow.mockResolvedValue({ id: 'adm', mfaEnabled: false, mfaSecret: null });
      await expect(service.verifyMfaLogin('adm', '000000')).rejects.toThrow(BadRequestException);
      const { stored } = await enrolled();
      prisma.account.findUniqueOrThrow.mockResolvedValue({ id: 'adm', mfaEnabled: true, mfaSecret: stored });
      await expect(service.verifyMfaLogin('adm', 'bad')).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('OAuth', () => {
    it('is disabled for every provider until JWKS verification exists', async () => {
      await expect(service.verifyOAuthIdToken('google', 't')).rejects.toThrow('not configured');
      process.env.GOOGLE_OAUTH_CLIENT_ID = 'cid';
      await expect(service.verifyOAuthIdToken('google', 't')).rejects.toThrow('not yet implemented');
      await expect(service.verifyOAuthIdToken('apple', 't')).rejects.toThrow('not configured');
      process.env.APPLE_OAUTH_CLIENT_ID = 'cid';
      await expect(service.verifyOAuthIdToken('apple', 't')).rejects.toThrow('not yet implemented');
      await expect(service.verifyOAuthIdToken('github' as any, 't')).rejects.toThrow('Unsupported');
    });

    it('logs in an already-linked account', async () => {
      prisma.account.findFirst.mockResolvedValue({ id: 'a1', role: 'USER' });
      const res = await service.oauthLogin('google', 'sub1', {});
      expect(res.access_token).toBe('jwt');
      expect(prisma.account.create).not.toHaveBeenCalled();
    });

    it('links an existing non-admin account by email', async () => {
      prisma.account.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'a1', role: 'USER' });
      prisma.account.update.mockResolvedValue({ id: 'a1', role: 'USER' });
      await service.oauthLogin('google', 'sub1', { email: 'a@b.c' });
      expect(prisma.account.update).toHaveBeenCalledWith({
        where: { id: 'a1' },
        data: { oauthProvider: 'google', oauthSubject: 'sub1' },
      });
    });

    it('never auto-links to an ADMIN account', async () => {
      prisma.account.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'adm', role: 'ADMIN' });
      await expect(service.oauthLogin('google', 'sub1', { email: 'admin@x.y' })).rejects.toThrow(ForbiddenException);
      expect(prisma.account.update).not.toHaveBeenCalled();
    });

    it('creates a USER account plus profile for a new identity', async () => {
      prisma.account.findFirst.mockResolvedValue(null);
      prisma.account.create.mockResolvedValue({ id: 'new', role: 'USER' });
      await service.oauthLogin('apple', 'subject-abc', { firstName: 'A' });
      expect(prisma.account.create.mock.calls[0][0].data).toMatchObject({ role: 'USER', oauthProvider: 'apple' });
      expect(prisma.userProfile.create).toHaveBeenCalledWith({ data: { accountId: 'new' } });
    });
  });

  describe('refresh token edge cases', () => {
    it('rejects expired sessions without revoking others', async () => {
      prisma.session = {
        ...prisma.session,
        findUnique: vi.fn().mockResolvedValue({ id: 's', isRevoked: false, expiresAt: new Date(Date.now() - 1000), account: {} }),
      };
      await expect(service.refreshToken('tok')).rejects.toThrow(UnauthorizedException);
      expect(prisma.session.updateMany).not.toHaveBeenCalled();
    });
  });
});
