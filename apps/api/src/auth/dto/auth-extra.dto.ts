import { IsString, IsNotEmpty, MinLength, IsIn, IsOptional } from 'class-validator';

export class RefreshTokenDto {
  @IsString()
  @IsNotEmpty()
  refreshToken!: string;
}

/** Refresh token may be omitted when it travels in the httpOnly cookie. */
export class OptionalRefreshTokenDto {
  @IsOptional()
  @IsString()
  refreshToken?: string;
}

export class PasswordResetRequestDto {
  @IsString()
  @IsNotEmpty()
  mobile!: string;
}

export class PasswordResetConfirmDto {
  @IsString()
  @IsNotEmpty()
  mobile!: string;

  @IsString()
  @IsNotEmpty()
  code!: string;

  @IsString()
  @MinLength(8)
  newPassword!: string;
}

export class MobileVerifyConfirmDto {
  @IsString()
  @IsNotEmpty()
  code!: string;
}

export class MfaTokenDto {
  @IsString()
  @IsNotEmpty()
  token!: string;
}

export class OAuthLoginDto {
  @IsIn(['google', 'apple'])
  provider!: 'google' | 'apple';

  @IsString()
  @IsNotEmpty()
  idToken!: string;

  @IsOptional()
  @IsString()
  email?: string;

  @IsOptional()
  @IsString()
  firstName?: string;

  @IsOptional()
  @IsString()
  lastName?: string;

  /** Verified subject from provider token (server should verify idToken in production). */
  @IsString()
  @IsNotEmpty()
  subject!: string;
}
