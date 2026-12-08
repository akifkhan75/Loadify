import {
  Controller,
  Post,
  Get,
  Delete,
  Body,
  Param,
  HttpCode,
  HttpStatus,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service.js';
import { RegisterDto } from './dto/register.dto.js';
import { LoginDto } from './dto/login.dto.js';
import {
  RefreshTokenDto,
  PasswordResetRequestDto,
  PasswordResetConfirmDto,
  MobileVerifyConfirmDto,
  MfaTokenDto,
  OAuthLoginDto,
} from './dto/auth-extra.dto.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';

@Controller('v1/auth')
@Throttle({ auth: { limit: 20, ttl: 60000 } })
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  private meta(req: any) {
    return {
      ipAddress:
        (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() || req.ip,
      deviceInfo: (req.headers['user-agent'] as string | undefined)?.slice(0, 255),
    };
  }

  @Post('register')
  async register(@Body() dto: RegisterDto, @Req() req: any) {
    return this.authService.register(dto, this.meta(req));
  }

  @HttpCode(HttpStatus.OK)
  @Post('login')
  async login(@Body() dto: LoginDto, @Req() req: any) {
    return this.authService.login(dto, this.meta(req));
  }

  @HttpCode(HttpStatus.OK)
  @Post('logout')
  async logout(@Body() dto: RefreshTokenDto) {
    await this.authService.logout(dto.refreshToken);
    return { message: 'Logged out successfully' };
  }

  @HttpCode(HttpStatus.OK)
  @Post('refresh')
  async refresh(@Body() dto: RefreshTokenDto, @Req() req: any) {
    return this.authService.refreshToken(dto.refreshToken, this.meta(req));
  }

  @UseGuards(JwtAuthGuard)
  @Get('sessions')
  async listSessions(@CurrentUser() user: any) {
    return this.authService.listSessions(user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Delete('sessions/:id')
  async revokeSession(@CurrentUser() user: any, @Param('id') id: string) {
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
  async verifyMfa(@CurrentUser() user: any, @Body() dto: MfaTokenDto, @Req() req: any) {
    return this.authService.verifyMfaLogin(user.id, dto.token, this.meta(req));
  }

  @Post('oauth')
  async oauth(@Body() dto: OAuthLoginDto, @Req() req: any) {
    // Verify the idToken cryptographically before trusting any claims.
    // This prevents account takeover via forged subject/email.
    const verified = await this.authService.verifyOAuthIdToken(dto.provider, dto.idToken);
    return this.authService.oauthLogin(
      dto.provider,
      verified.subject,
      { email: verified.email, firstName: dto.firstName, lastName: dto.lastName },
      this.meta(req),
    );
  }
}
