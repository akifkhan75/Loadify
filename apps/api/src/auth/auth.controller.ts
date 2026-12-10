import { Controller, Post, Get, Delete, Body, Param, HttpCode, HttpStatus, Req, Res, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import * as crypto from 'crypto';
import { AuthService } from './auth.service.js';
import { RegisterDto } from './dto/register.dto.js';
import { LoginDto } from './dto/login.dto.js';
import {
  OptionalRefreshTokenDto,
  PasswordResetRequestDto,
  PasswordResetConfirmDto,
  MobileVerifyConfirmDto,
  MfaTokenDto,
  OAuthLoginDto,
} from './dto/auth-extra.dto.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import {
  ACCESS_COOKIE,
  ACCESS_COOKIE_PATH,
  ACCESS_MAX_AGE_MS,
  CSRF_COOKIE,
  CSRF_COOKIE_PATH,
  CSRF_MAX_AGE_MS,
  REFRESH_COOKIE,
  REFRESH_COOKIE_PATH,
  REFRESH_MAX_AGE_MS,
  assertCsrf,
  readCookie,
} from '../common/auth/cookies.js';

const COOKIE_AUTH_ENABLED = process.env.COOKIE_AUTH_ENABLED === 'true';
const COOKIE_DOMAIN = process.env.COOKIE_DOMAIN;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

@Controller('v1/auth')
@Throttle({ auth: { limit: 20, ttl: 60000 } })
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  private meta(req: any) {
    return {
      ipAddress: req.ip,
      deviceInfo: (req.headers['user-agent'] as string | undefined)?.slice(0, 255),
    };
  }

  private setTokenCookies(res: any, result: { access_token: string; refresh_token: string }) {
    if (!COOKIE_AUTH_ENABLED) return;

    const cookieOpts = {
      httpOnly: true,
      secure: IS_PRODUCTION,
      sameSite: 'strict' as const,
      path: ACCESS_COOKIE_PATH,
      ...(COOKIE_DOMAIN ? { domain: COOKIE_DOMAIN } : {}),
    };

    res.cookie(ACCESS_COOKIE, result.access_token, {
      ...cookieOpts,
      maxAge: ACCESS_MAX_AGE_MS,
    });
    res.cookie(REFRESH_COOKIE, result.refresh_token, {
      ...cookieOpts,
      path: REFRESH_COOKIE_PATH,
      maxAge: REFRESH_MAX_AGE_MS,
    });

    // Double-submit CSRF token (not httpOnly so JS can read it)
    const csrf = crypto.randomBytes(32).toString('hex');
    res.cookie(CSRF_COOKIE, csrf, {
      httpOnly: false,
      secure: IS_PRODUCTION,
      sameSite: 'strict',
      path: CSRF_COOKIE_PATH,
      maxAge: CSRF_MAX_AGE_MS,
    });
  }

  private sendAuthResponse(res: any, result: any) {
    if (COOKIE_AUTH_ENABLED) {
      this.setTokenCookies(res, result);
      const { access_token: _a, refresh_token: _r, ...safe } = result;
      return res.json(safe);
    }
    return res.json(result);
  }

  @Post('register')
  async register(@Body() dto: RegisterDto, @Req() req: any, @Res() res: any) {
    const result = await this.authService.register(dto, this.meta(req));
    return this.sendAuthResponse(res, result);
  }

  @HttpCode(HttpStatus.OK)
  @Post('login')
  async login(@Body() dto: LoginDto, @Req() req: any, @Res() res: any) {
    const result = await this.authService.login(dto, this.meta(req));
    return this.sendAuthResponse(res, result);
  }

  private refreshTokenFrom(dto: OptionalRefreshTokenDto, req: any): string | undefined {
    if (dto?.refreshToken) return dto.refreshToken;
    if (!COOKIE_AUTH_ENABLED) return undefined;
    const fromCookie = readCookie(req, REFRESH_COOKIE);
    if (fromCookie) assertCsrf(req);
    return fromCookie ?? undefined;
  }

  @HttpCode(HttpStatus.OK)
  @Post('logout')
  async logout(@Body() dto: OptionalRefreshTokenDto, @Req() req: any, @Res() res: any) {
    await this.authService.logout(this.refreshTokenFrom(dto, req) as string);
    if (COOKIE_AUTH_ENABLED) {
      res.clearCookie(ACCESS_COOKIE, { path: ACCESS_COOKIE_PATH });
      res.clearCookie(REFRESH_COOKIE, { path: REFRESH_COOKIE_PATH });
      res.clearCookie(CSRF_COOKIE, { path: CSRF_COOKIE_PATH });
    }
    return res.json({ message: 'Logged out successfully' });
  }

  @HttpCode(HttpStatus.OK)
  @Post('refresh')
  async refresh(@Body() dto: OptionalRefreshTokenDto, @Req() req: any, @Res() res: any) {
    const result = await this.authService.refreshToken(this.refreshTokenFrom(dto, req) as string, this.meta(req));
    return this.sendAuthResponse(res, result);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  async me(@CurrentUser() user: any) {
    return this.authService.getProfile(user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Get('sessions')
  async listSessions(@CurrentUser() user: any) {
    return this.authService.listSessions(user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Delete('sessions/:id')
  async revokeSession(@CurrentUser() user: any, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.authService.revokeSession(user.id, id);
  }

  @Post('password-reset/request')
  async requestReset(@Body() dto: PasswordResetRequestDto) {
    return this.authService.requestPasswordReset(dto.mobile);
  }

  @Post('password-reset/confirm')
  async confirmReset(@Body() dto: PasswordResetConfirmDto) {
    return this.authService.confirmPasswordReset(dto.mobile, dto.code, dto.newPassword);
  }

  @UseGuards(JwtAuthGuard)
  @Post('mobile/verify/request')
  async requestMobileVerify(@CurrentUser() user: any) {
    return this.authService.requestMobileVerification(user.id, user.mobile);
  }

  @UseGuards(JwtAuthGuard)
  @Post('mobile/verify/confirm')
  async confirmMobileVerify(@CurrentUser() user: any, @Body() dto: MobileVerifyConfirmDto) {
    return this.authService.confirmMobileVerification(user.id, dto.code);
  }

  @UseGuards(JwtAuthGuard)
  @Post('mfa/enroll')
  async enrollMfa(@CurrentUser() user: any) {
    return this.authService.enrollMfa(user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Post('mfa/enable')
  async enableMfa(@CurrentUser() user: any, @Body() dto: MfaTokenDto) {
    return this.authService.verifyAndEnableMfa(user.id, dto.token);
  }

  /**
   * Post-login MFA challenge: after login returns mfaVerified=false,
   * the client calls this with the TOTP token to get a new JWT pair
   * with mfaVerified=true. Required for MFA-gated admin routes.
   */
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  @Post('mfa/verify')
  async verifyMfa(@CurrentUser() user: any, @Body() dto: MfaTokenDto, @Req() req: any, @Res() res: any) {
    const result = await this.authService.verifyMfaLogin(user.id, dto.token, this.meta(req));
    return this.sendAuthResponse(res, result);
  }

  @Post('oauth')
  async oauth(@Body() dto: OAuthLoginDto, @Req() req: any, @Res() res: any) {
    const verified = await this.authService.verifyOAuthIdToken(dto.provider, dto.idToken);
    const result = await this.authService.oauthLogin(
      dto.provider,
      verified.subject,
      { email: verified.email, firstName: dto.firstName, lastName: dto.lastName },
      this.meta(req),
    );
    return this.sendAuthResponse(res, result);
  }
}
