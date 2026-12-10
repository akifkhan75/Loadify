import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { JwtService } from '@nestjs/jwt';
import { RegisterDto } from './dto/register.dto.js';
import { LoginDto } from './dto/login.dto.js';
import * as argon2 from 'argon2';
import * as crypto from 'crypto';
import { Role } from '@prisma/client';

const ARGON2_OPTS = {
  type: argon2.argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
} as const;

const LOCKOUT_THRESHOLD = 5;
const LOCKOUT_MINUTES = 15;

// AES-256-GCM encryption for MFA secrets at rest.
// Set MFA_ENCRYPTION_KEY (hex-encoded 32-byte key) in env to enable.
// Without it, secrets are stored as plaintext (dev-only).
const MFA_KEY_HEX = process.env.MFA_ENCRYPTION_KEY;
const MFA_ENC_PREFIX = 'enc:';

function encryptMfaSecret(plainSecret: string): string {
  if (!MFA_KEY_HEX) return plainSecret;
  const key = Buffer.from(MFA_KEY_HEX, 'hex');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plainSecret, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return MFA_ENC_PREFIX + Buffer.concat([iv, tag, encrypted]).toString('base64');
}

function decryptMfaSecret(stored: string): string {
  if (!stored.startsWith(MFA_ENC_PREFIX)) return stored;
  if (!MFA_KEY_HEX) throw new Error('MFA_ENCRYPTION_KEY required to decrypt MFA secrets');
  const key = Buffer.from(MFA_KEY_HEX, 'hex');
  const data = Buffer.from(stored.slice(MFA_ENC_PREFIX.length), 'base64');
  const iv = data.subarray(0, 12);
  const tag = data.subarray(12, 28);
  const encrypted = data.subarray(28);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return decipher.update(encrypted) + decipher.final('utf8');
}

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
  ) {}

  private hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  async register(dto: RegisterDto, meta?: { ipAddress?: string; deviceInfo?: string }) {
    if (dto.role === 'ADMIN') {
      throw new ConflictException('Cannot register as ADMIN');
    }

    const existingUser = await this.prisma.account.findUnique({
      where: { mobile: dto.mobile },
    });
    if (existingUser) throw new ConflictException('Mobile number already in use');

    const hashedPassword = String(await argon2.hash(dto.password, { ...ARGON2_OPTS }));

    const user = await this.prisma.account.create({
      data: {
        mobile: dto.mobile,
        password: hashedPassword,
        role: dto.role || 'USER',
        firstName: dto.firstName,
        lastName: dto.lastName,
      },
    });

    if (user.role === 'USER') {
      await this.prisma.userProfile.create({ data: { accountId: user.id } });
    } else if (user.role === 'DRIVER') {
      await this.prisma.driverProfile.create({ data: { accountId: user.id } });
    }

    await this.prisma.auditLog.create({
      data: {
        actorId: user.id,
        action: 'AUTH_REGISTER',
        entityId: user.id,
        entityType: 'Account',
        ipAddress: meta?.ipAddress,
      },
    });

    return this.generateToken(user, meta);
  }

  async login(dto: LoginDto, meta?: { ipAddress?: string; deviceInfo?: string }) {
    const user = await this.prisma.account.findUnique({
      where: { mobile: dto.mobile },
    });
    if (!user || !user.password) {
      throw new UnauthorizedException('Invalid credentials');
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new ForbiddenException('Account temporarily locked due to failed login attempts');
    }

    const isPasswordValid = await argon2.verify(user.password, dto.password);
    if (!isPasswordValid) {
      const failedLoginCount = user.failedLoginCount + 1;
      const lockedUntil =
        failedLoginCount >= LOCKOUT_THRESHOLD
          ? new Date(Date.now() + LOCKOUT_MINUTES * 60 * 1000)
          : null;
      await this.prisma.account.update({
        where: { id: user.id },
        data: { failedLoginCount, lockedUntil },
      });
      throw new UnauthorizedException('Invalid credentials');
    }

    await this.prisma.account.update({
      where: { id: user.id },
      data: { failedLoginCount: 0, lockedUntil: null },
    });

    await this.prisma.auditLog.create({
      data: {
        actorId: user.id,
        action: 'AUTH_LOGIN',
        entityId: user.id,
        entityType: 'Account',
        ipAddress: meta?.ipAddress,
      },
    });

    return this.generateToken(user, meta);
  }

  async logout(refreshToken: string) {
    if (!refreshToken) return;
    const refreshTokenHash = this.hashToken(refreshToken);
    await this.prisma.session.updateMany({
      where: { refreshToken: refreshTokenHash },
      data: { isRevoked: true },
    });
  }

  async refreshToken(refreshToken: string, meta?: { ipAddress?: string; deviceInfo?: string }) {
    if (!refreshToken) {
      throw new UnauthorizedException('Refresh token is required');
    }

    const refreshTokenHash = this.hashToken(refreshToken);
    const session = await this.prisma.session.findUnique({
      where: { refreshToken: refreshTokenHash },
      include: { account: true },
    });

    if (!session) {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    if (session.isRevoked) {
      await this.prisma.session.updateMany({
        where: { accountId: session.accountId },
        data: { isRevoked: true },
      });
      throw new UnauthorizedException('Refresh token reuse detected; all sessions revoked');
    }

    if (session.expiresAt < new Date()) {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    await this.prisma.session.update({
      where: { id: session.id },
      data: { isRevoked: true },
    });

    return this.generateToken(session.account, meta);
  }

  async getProfile(accountId: string) {
    const account = await this.prisma.account.findUnique({
      where: { id: accountId },
      select: {
        id: true,
        mobile: true,
        role: true,
        firstName: true,
        lastName: true,
        mobileVerified: true,
        mfaEnabled: true,
      },
    });
    if (!account) throw new UnauthorizedException('Account no longer exists');
    return account;
  }

  async listSessions(accountId: string) {
    return this.prisma.session.findMany({
      where: { accountId, isRevoked: false, expiresAt: { gt: new Date() } },
      select: {
        id: true,
        deviceInfo: true,
        ipAddress: true,
        createdAt: true,
        expiresAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async revokeSession(accountId: string, sessionId: string) {
    const session = await this.prisma.session.findFirst({
      where: { id: sessionId, accountId },
    });
    if (!session) throw new NotFoundException('Session not found');
    await this.prisma.session.update({
      where: { id: sessionId },
      data: { isRevoked: true },
    });
    return { message: 'Session revoked' };
  }

  async requestPasswordReset(mobile: string) {
    const account = await this.prisma.account.findUnique({ where: { mobile } });
    // Always return success to avoid account enumeration
    if (!account) return { message: 'If the account exists, an OTP was sent' };

    const code = String(crypto.randomInt(100000, 999999));
    const codeHash = String(await argon2.hash(code, { ...ARGON2_OPTS }));
    await this.prisma.otpChallenge.create({
      data: {
        accountId: account.id,
        mobile,
        purpose: 'RESET_PASSWORD',
        codeHash,
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      },
    });

    // In production, dispatch via worker/SMS. Dev returns code for tests only when not production.
    if (process.env.NODE_ENV === 'production') {
      return { message: 'If the account exists, an OTP was sent' };
    }
    return { message: 'If the account exists, an OTP was sent', debugCode: code };
  }

  async confirmPasswordReset(mobile: string, code: string, newPassword: string) {
    const challenge = await this.prisma.otpChallenge.findFirst({
      where: {
        mobile,
        purpose: 'RESET_PASSWORD',
        consumedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });
    if (!challenge) throw new BadRequestException('Invalid or expired OTP');
    if (challenge.attempts >= 5) throw new ForbiddenException('OTP attempts exceeded');

    const ok = await argon2.verify(challenge.codeHash, code);
    if (!ok) {
      await this.prisma.otpChallenge.update({
        where: { id: challenge.id },
        data: { attempts: { increment: 1 } },
      });
      throw new BadRequestException('Invalid or expired OTP');
    }

    const password = String(await argon2.hash(newPassword, { ...ARGON2_OPTS }));
    await this.prisma.$transaction([
      this.prisma.account.update({
        where: { id: challenge.accountId! },
        data: { password, failedLoginCount: 0, lockedUntil: null },
      }),
      this.prisma.otpChallenge.update({
        where: { id: challenge.id },
        data: { consumedAt: new Date() },
      }),
      this.prisma.session.updateMany({
        where: { accountId: challenge.accountId! },
        data: { isRevoked: true },
      }),
    ]);

    return { message: 'Password updated' };
  }

  async requestMobileVerification(accountId: string, mobile: string) {
    const code = String(crypto.randomInt(100000, 999999));
    const codeHash = String(await argon2.hash(code, { ...ARGON2_OPTS }));
    await this.prisma.otpChallenge.create({
      data: {
        accountId,
        mobile,
        purpose: 'VERIFY_MOBILE',
        codeHash,
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      },
    });
    if (process.env.NODE_ENV === 'production') {
      return { message: 'OTP sent' };
    }
    return { message: 'OTP sent', debugCode: code };
  }

  async confirmMobileVerification(accountId: string, code: string) {
    const account = await this.prisma.account.findUniqueOrThrow({ where: { id: accountId } });
    const challenge = await this.prisma.otpChallenge.findFirst({
      where: {
        accountId,
        mobile: account.mobile,
        purpose: 'VERIFY_MOBILE',
        consumedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });
    if (!challenge) throw new BadRequestException('Invalid or expired OTP');
    if (challenge.attempts >= 5) throw new ForbiddenException('OTP attempts exceeded');

    const ok = await argon2.verify(challenge.codeHash, code);
    if (!ok) {
      await this.prisma.otpChallenge.update({
        where: { id: challenge.id },
        data: { attempts: { increment: 1 } },
      });
      throw new BadRequestException('Invalid or expired OTP');
    }

    await this.prisma.$transaction([
      this.prisma.account.update({
        where: { id: accountId },
        data: { mobileVerified: true },
      }),
      this.prisma.otpChallenge.update({
        where: { id: challenge.id },
        data: { consumedAt: new Date() },
      }),
    ]);
    return { message: 'Mobile verified' };
  }

  /** TOTP using HMAC-SHA1 per RFC 6238 (30s step, 6 digits). */
  async enrollMfa(accountId: string) {
    const account = await this.prisma.account.findUniqueOrThrow({ where: { id: accountId } });
    if (account.role !== Role.ADMIN) {
      throw new ForbiddenException('MFA enrollment is required for ADMIN accounts');
    }
    const secret = crypto.randomBytes(20).toString('base64url');
    const encryptedSecret = encryptMfaSecret(secret);
    await this.prisma.account.update({
      where: { id: accountId },
      data: { mfaSecret: encryptedSecret, mfaEnabled: false },
    });
    return {
      secret,
      otpauthUrl: `otpauth://totp/Loadify:${account.mobile}?secret=${secret}&issuer=Loadify&algorithm=SHA1&digits=6&period=30`,
    };
  }

  async verifyAndEnableMfa(accountId: string, token: string) {
    const account = await this.prisma.account.findUniqueOrThrow({ where: { id: accountId } });
    if (!account.mfaSecret) throw new BadRequestException('MFA not enrolled');
    if (!this.verifyTotp(account.mfaSecret, token, accountId)) {
      throw new UnauthorizedException('Invalid MFA token');
    }
    await this.prisma.account.update({
      where: { id: accountId },
      data: { mfaEnabled: true },
    });
    return { message: 'MFA enabled' };
  }

  /**
   * Post-login MFA verification: validates the TOTP token and returns
   * a new access token with mfaVerified=true. This is the only way for
   * an MFA-enabled admin to get the mfaVerified claim.
   */
  async verifyMfaLogin(accountId: string, token: string, meta?: { ipAddress?: string; deviceInfo?: string }) {
    const account = await this.prisma.account.findUniqueOrThrow({ where: { id: accountId } });
    if (!account.mfaEnabled || !account.mfaSecret) {
      throw new BadRequestException('MFA is not enabled on this account');
    }
    if (!this.verifyTotp(account.mfaSecret, token, accountId)) {
      throw new UnauthorizedException('Invalid MFA token');
    }
    // Issue a fresh token pair with mfaVerified=true
    return this.generateToken(account, { ...meta, mfaVerified: true });
  }

  /**
   * Verify an OAuth idToken cryptographically via the provider's JWKS.
   * Returns the verified subject and email — NEVER trust client-supplied claims.
   *
   * Currently rejects all requests until real JWKS verification is wired:
   * set GOOGLE_OAUTH_CLIENT_ID / APPLE_OAUTH_CLIENT_ID and implement
   * the actual verification library calls (e.g. google-auth-library).
   */
  async verifyOAuthIdToken(
    provider: 'google' | 'apple',
    idToken: string,
  ): Promise<{ subject: string; email?: string }> {
    if (provider === 'google') {
      const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID;
      if (!clientId) {
        throw new BadRequestException('Google OAuth is not configured on this server');
      }
      // TODO: Wire google-auth-library OAuth2Client.verifyIdToken({ idToken, audience: clientId })
      // For now, reject until real JWKS verification is implemented.
      throw new BadRequestException(
        'Google OAuth idToken verification is not yet implemented — endpoint disabled',
      );
    }

    if (provider === 'apple') {
      const clientId = process.env.APPLE_OAUTH_CLIENT_ID;
      if (!clientId) {
        throw new BadRequestException('Apple OAuth is not configured on this server');
      }
      // TODO: Wire apple-signin-auth or manual JWKS verification
      throw new BadRequestException(
        'Apple OAuth idToken verification is not yet implemented — endpoint disabled',
      );
    }

    throw new BadRequestException(`Unsupported OAuth provider: ${provider}`);
  }

  async oauthLogin(
    provider: 'google' | 'apple',
    subject: string,
    profile: { email?: string; firstName?: string; lastName?: string },
    meta?: { ipAddress?: string; deviceInfo?: string },
  ) {
    let user = await this.prisma.account.findFirst({
      where: { oauthProvider: provider, oauthSubject: subject },
    });

    if (!user && profile.email) {
      user = await this.prisma.account.findFirst({ where: { email: profile.email } });
      if (user) {
        // Never auto-link OAuth to ADMIN accounts — admin must link explicitly
        if (user.role === Role.ADMIN) {
          throw new ForbiddenException('Cannot link OAuth to admin accounts automatically');
        }
        user = await this.prisma.account.update({
          where: { id: user.id },
          data: { oauthProvider: provider, oauthSubject: subject },
        });
      }
    }

    if (!user) {
      const mobilePlaceholder = `oauth_${provider}_${subject.slice(0, 24)}`;
      user = await this.prisma.account.create({
        data: {
          mobile: mobilePlaceholder,
          email: profile.email,
          firstName: profile.firstName,
          lastName: profile.lastName,
          role: Role.USER,
          oauthProvider: provider,
          oauthSubject: subject,
          mobileVerified: false,
        },
      });
      await this.prisma.userProfile.create({ data: { accountId: user.id } });
    }

    return this.generateToken(user, meta);
  }

  // Tracks the last TOTP counter used per account to prevent replay attacks.
  // For multi-instance deployments, move this to Redis.
  private lastTotpCounter = new Map<string, number>();

  private verifyTotp(storedSecret: string, token: string, accountId?: string, window = 1): boolean {
    const plainSecret = decryptMfaSecret(storedSecret);
    const secret = Buffer.from(plainSecret, 'base64url');
    const counter = Math.floor(Date.now() / 1000 / 30);
    for (let w = -window; w <= window; w++) {
      const c = counter + w;
      if (this.hotp(secret, c) === token) {
        if (accountId) {
          const lastUsed = this.lastTotpCounter.get(accountId);
          if (lastUsed !== undefined && c <= lastUsed) return false;
          this.lastTotpCounter.set(accountId, c);
        }
        return true;
      }
    }
    return false;
  }

  private hotp(secret: Buffer, counter: number): string {
    const buf = Buffer.alloc(8);
    buf.writeBigUInt64BE(BigInt(counter));
    const hmac = crypto.createHmac('sha1', secret).update(buf).digest();
    const offset = hmac[hmac.length - 1] & 0xf;
    const code =
      ((hmac[offset] & 0x7f) << 24) |
      ((hmac[offset + 1] & 0xff) << 16) |
      ((hmac[offset + 2] & 0xff) << 8) |
      (hmac[offset + 3] & 0xff);
    return String(code % 1_000_000).padStart(6, '0');
  }

  private async generateToken(
    user: any,
    meta?: { ipAddress?: string; deviceInfo?: string; mfaVerified?: boolean },
  ) {
    const refreshToken = crypto.randomBytes(40).toString('hex');
    const refreshTokenHash = this.hashToken(refreshToken);
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    const session = await this.prisma.session.create({
      data: {
        accountId: user.id,
        refreshToken: refreshTokenHash,
        expiresAt,
        ipAddress: meta?.ipAddress,
        deviceInfo: meta?.deviceInfo,
      },
    });

    // `sid` ties the access token to this session so revoking the session revokes the token.
    const accessToken = this.jwtService.sign({
      sub: user.id,
      mobile: user.mobile,
      role: user.role,
      mfaVerified: meta?.mfaVerified ?? !user.mfaEnabled,
      sid: session.id,
    });

    return {
      access_token: accessToken,
      refresh_token: refreshToken,
      user: {
        id: user.id,
        mobile: user.mobile,
        role: user.role,
        firstName: user.firstName,
        lastName: user.lastName,
        mobileVerified: user.mobileVerified,
        mfaEnabled: user.mfaEnabled,
      },
    };
  }
}
