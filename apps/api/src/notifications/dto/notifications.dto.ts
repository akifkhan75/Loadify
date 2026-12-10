import { IsIn, IsString, Length } from 'class-validator';

export class RegisterDeviceDto {
  /** Opaque push token from the platform (FCM/APNs); never logged. */
  @IsString() @Length(16, 4096) token!: string;
  @IsIn(['ios', 'android', 'web']) platform!: 'ios' | 'android' | 'web';
}

export class UnregisterDeviceDto {
  @IsString() @Length(16, 4096) token!: string;
}
