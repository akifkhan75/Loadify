import { PartialType, OmitType } from '@nestjs/mapped-types';
import { IsBoolean, IsEmail, IsIn, IsNotEmpty, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
import { IsIanaTimezone } from '../../common/validation/iana-timezone.js';

export class CreateCountryDto {
  @Matches(/^[A-Z]{2}$/, { message: 'code must be an ISO 3166-1 alpha-2 code (e.g. PK)' }) code!: string;
  @IsString() @IsNotEmpty() @MaxLength(100) name!: string;
  @Matches(/^[A-Z]{3}$/, { message: 'currencyCode must be an ISO 4217 code (e.g. PKR)' }) currencyCode!: string;
  @IsString() @IsNotEmpty() @MaxLength(8) currencySymbol!: string;
  @IsIanaTimezone() timezone!: string;
  @IsString() @IsNotEmpty() @MaxLength(20) locale!: string;
  @IsIn(['km', 'mi']) distanceUnit!: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @IsEmail() supportEmail?: string;
  @IsNumber({ allowNaN: false, allowInfinity: false }) @Min(0) @Max(100) taxRatePercent!: number;
}

// The country code is the public identifier and is immutable.
export class UpdateCountryDto extends PartialType(OmitType(CreateCountryDto, ['code'] as const)) {}
