import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { JwtService } from '@nestjs/jwt';
import { ConflictException, UnauthorizedException } from '@nestjs/common';
import * as argon2 from 'argon2';

vi.mock('argon2', () => ({
  hash: vi.fn(),
  verify: vi.fn(),
  argon2id: 2,
}));

vi.mock('crypto', async () => {
  const actual = await vi.importActual<typeof import('crypto')>('crypto');
  return {
    ...actual,
    default: actual,
    randomBytes: vi.fn(() => ({
      toString: () => 'mocked_refresh_token_hex',
    })),
  };
});

describe('AuthService', () => {
  let service: AuthService;
  let prisma: Record<string, any>;
  let jwtService: { sign: ReturnType<typeof vi.fn> };

  const mockAccount = {
    id: 'acc-1',
    mobile: '+923001234567',
    password: 'hashed_password',
    role: 'USER',
    firstName: 'Ali',
    lastName: 'Khan',
    failedLoginCount: 0,
    lockedUntil: null,
    mfaEnabled: false,
    mobileVerified: false,
  };

  const hashToken = (token: string) =>
    require('crypto').createHash('sha256').update(token).digest('hex');

  beforeEach(async () => {
    prisma = {
      account: {
        findUnique: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
      },
      userProfile: { create: vi.fn() },
      driverProfile: { create: vi.fn() },
      session: {
        create: vi.fn(),
        update: vi.fn(),
        updateMany: vi.fn(),
        findUnique: vi.fn(),
        findMany: vi.fn(),
        findFirst: vi.fn(),
      },
      auditLog: { create: vi.fn().mockResolvedValue({}) },
      otpChallenge: {
        create: vi.fn(),
        findFirst: vi.fn(),
        update: vi.fn(),
      },
      $transaction: vi.fn(async (ops: any) => {
        if (Array.isArray(ops)) return Promise.all(ops);
        return ops(prisma);
      }),
    };

    jwtService = { sign: vi.fn().mockReturnValue('mock_access_token') };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        { provide: JwtService, useValue: jwtService },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // ─── Registration ────────────────────────────────────────────

  describe('register', () => {
    it('should register a USER and create UserProfile', async () => {
      prisma.account.findUnique.mockResolvedValue(null);
      (argon2.hash as ReturnType<typeof vi.fn>).mockResolvedValue('hashed_pw');
      prisma.account.create.mockResolvedValue(mockAccount);
      prisma.userProfile.create.mockResolvedValue({});
      prisma.session.create.mockResolvedValue({});

      const result = await service.register({
        mobile: '+923001234567',
        password: 'StrongPw1',
        role: 'USER' as any,
        firstName: 'Ali',
        lastName: 'Khan',
      });

      expect(prisma.account.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ role: 'USER', mobile: '+923001234567' }),
        }),
      );
      expect(prisma.userProfile.create).toHaveBeenCalledWith({ data: { accountId: 'acc-1' } });
      expect(prisma.driverProfile.create).not.toHaveBeenCalled();
      expect(result).toHaveProperty('access_token');
      expect(result).toHaveProperty('refresh_token');
      expect(result.user.id).toBe('acc-1');
    });

    it('should register a DRIVER and create DriverProfile', async () => {
      const driverAccount = { ...mockAccount, id: 'acc-2', role: 'DRIVER' };
      prisma.account.findUnique.mockResolvedValue(null);
      (argon2.hash as ReturnType<typeof vi.fn>).mockResolvedValue('hashed_pw');
      prisma.account.create.mockResolvedValue(driverAccount);
      prisma.driverProfile.create.mockResolvedValue({});
      prisma.session.create.mockResolvedValue({});

      const result = await service.register({
        mobile: '+923009876543',
        password: 'StrongPw1',
        role: 'DRIVER' as any,
      });

      expect(prisma.driverProfile.create).toHaveBeenCalledWith({ data: { accountId: 'acc-2' } });
      expect(prisma.userProfile.create).not.toHaveBeenCalled();
      expect(result.user.role).toBe('DRIVER');
    });

    it('should reject ADMIN role registration', async () => {
      await expect(
        service.register({
          mobile: '+923001234567',
          password: 'AdminPw1',
          role: 'ADMIN' as any,
        }),
      ).rejects.toThrow(ConflictException);

      expect(prisma.account.create).not.toHaveBeenCalled();
    });

    it('should reject duplicate mobile numbers', async () => {
      prisma.account.findUnique.mockResolvedValue(mockAccount);

      await expect(
        service.register({
          mobile: '+923001234567',
          password: 'StrongPw1',
        }),
      ).rejects.toThrow(ConflictException);

      expect(prisma.account.create).not.toHaveBeenCalled();
    });

    it('should default role to USER when not provided', async () => {
      prisma.account.findUnique.mockResolvedValue(null);
      (argon2.hash as ReturnType<typeof vi.fn>).mockResolvedValue('hashed_pw');
      prisma.account.create.mockResolvedValue(mockAccount);
      prisma.userProfile.create.mockResolvedValue({});
      prisma.session.create.mockResolvedValue({});

      await service.register({ mobile: '+923001234567', password: 'StrongPw1' });

      expect(prisma.account.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ role: 'USER' }),
        }),
      );
    });
  });

  // ─── Login ───────────────────────────────────────────────────

  describe('login', () => {
    it('should return tokens for valid credentials', async () => {
      prisma.account.findUnique.mockResolvedValue(mockAccount);
      (argon2.verify as ReturnType<typeof vi.fn>).mockResolvedValue(true);
      prisma.session.create.mockResolvedValue({});

      const result = await service.login({ mobile: '+923001234567', password: 'StrongPw1' });

      expect(result.access_token).toBe('mock_access_token');
      expect(result.refresh_token).toBeDefined();
      expect(result.user.mobile).toBe('+923001234567');
    });

    it('should throw for unknown mobile number', async () => {
      prisma.account.findUnique.mockResolvedValue(null);

      await expect(
        service.login({ mobile: '+923009999999', password: 'pw' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should throw for wrong password', async () => {
      prisma.account.findUnique.mockResolvedValue(mockAccount);
      (argon2.verify as ReturnType<typeof vi.fn>).mockResolvedValue(false);

      await expect(
        service.login({ mobile: '+923001234567', password: 'wrong' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should not reveal whether mobile exists on invalid credentials', async () => {
      // Both cases should throw the same generic message
      prisma.account.findUnique.mockResolvedValue(null);
      const err1 = await service.login({ mobile: 'x', password: 'y' }).catch((e) => e);

      prisma.account.findUnique.mockResolvedValue(mockAccount);
      (argon2.verify as ReturnType<typeof vi.fn>).mockResolvedValue(false);
      const err2 = await service.login({ mobile: '+923001234567', password: 'z' }).catch((e) => e);

      expect(err1.message).toBe(err2.message);
    });
  });

  // ─── Logout ──────────────────────────────────────────────────

  describe('logout', () => {
    it('should revoke the refresh token session', async () => {
      prisma.session.updateMany.mockResolvedValue({ count: 1 });

      await service.logout('some_refresh_token');

      expect(prisma.session.updateMany).toHaveBeenCalledWith({
        where: { refreshToken: hashToken('some_refresh_token') },
        data: { isRevoked: true },
      });
    });
  });

  // ─── Token Refresh with Rotation (SEC-05) ────────────────────

  describe('refreshToken', () => {
    const validSession = {
      id: 'sess-1',
      accountId: 'acc-1',
      refreshToken: hashToken('valid_rt'),
      isRevoked: false,
      expiresAt: new Date(Date.now() + 86400000), // +1 day
      account: mockAccount,
    };

    it('should rotate tokens for a valid session', async () => {
      prisma.session.findUnique.mockResolvedValue(validSession);
      prisma.session.update.mockResolvedValue({});
      prisma.session.create.mockResolvedValue({});

      const result = await service.refreshToken('valid_rt');

      expect(prisma.session.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { refreshToken: hashToken('valid_rt') },
        }),
      );
      // Old session must be revoked
      expect(prisma.session.update).toHaveBeenCalledWith({
        where: { id: 'sess-1' },
        data: { isRevoked: true },
      });
      // New token pair issued
      expect(result.access_token).toBeDefined();
      expect(result.refresh_token).toBeDefined();
    });

    it('should throw for missing refresh token', async () => {
      await expect(service.refreshToken('')).rejects.toThrow(UnauthorizedException);
    });

    it('should throw for unknown refresh token', async () => {
      prisma.session.findUnique.mockResolvedValue(null);

      await expect(service.refreshToken('unknown')).rejects.toThrow(UnauthorizedException);
    });

    it('should revoke ALL sessions on reuse detection (SEC-05)', async () => {
      const revokedSession = { ...validSession, isRevoked: true };
      prisma.session.findUnique.mockResolvedValue(revokedSession);
      prisma.session.updateMany.mockResolvedValue({ count: 3 });

      await expect(service.refreshToken('valid_rt')).rejects.toThrow(
        /reuse detected.*revoked/i,
      );

      expect(prisma.session.updateMany).toHaveBeenCalledWith({
        where: { accountId: 'acc-1' },
        data: { isRevoked: true },
      });
    });

    it('should reject expired refresh tokens', async () => {
      const expiredSession = {
        ...validSession,
        expiresAt: new Date(Date.now() - 1000), // expired
      };
      prisma.session.findUnique.mockResolvedValue(expiredSession);

      await expect(service.refreshToken('valid_rt')).rejects.toThrow(UnauthorizedException);
    });
  });
});

