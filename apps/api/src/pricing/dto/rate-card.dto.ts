import { IsBoolean, IsInt, IsNumber, IsOptional, IsString, IsUUID, Length, Max, Min } from 'class-validator';

const MAX_MINOR = 1_000_000_000; // generous ceiling that still fits a 32-bit column and rejects typos

export class CreateRateCardDto {
  @IsOptional() @IsUUID() countryId?: string;
  @IsOptional() @IsUUID() vehicleCategoryId?: string;
  /** ISO 4217 currency code, e.g. PKR. */
  @IsString() @Length(3, 3) currency!: string;
  @IsInt() @Min(0) @Max(MAX_MINOR) baseFareMinor!: number;
  @IsInt() @Min(0) @Max(MAX_MINOR) perKmMinor!: number;
  @IsInt() @Min(0) @Max(MAX_MINOR) perExtraKgMinor!: number;
  @IsOptional() @IsNumber() @Min(0) @Max(1_000_000) freeWeightKg?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MINOR) minimumFareMinor?: number;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class UpdateRateCardDto {
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MINOR) baseFareMinor?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MINOR) perKmMinor?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MINOR) perExtraKgMinor?: number;
  @IsOptional() @IsNumber() @Min(0) @Max(1_000_000) freeWeightKg?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MINOR) minimumFareMinor?: number;
  @IsOptional() @IsBoolean() isActive?: boolean;
}
