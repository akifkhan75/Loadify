import { ArrayMaxSize, IsArray, IsOptional, IsString, MaxLength } from 'class-validator';

export class ProofOfPickupDto {
  @IsOptional() @IsString() @MaxLength(12) otpProvided?: string;
  /** Alias sent by the mobile app / api-client; mapped to otpProvided. */
  @IsOptional() @IsString() @MaxLength(12) otpCode?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(10) @IsString({ each: true }) @MaxLength(2048, { each: true }) photos?: string[];
  @IsOptional() @IsString() @MaxLength(1000) notes?: string;
}

export class ProofOfDeliveryDto extends ProofOfPickupDto {
  @IsOptional() @IsString() @MaxLength(2048) signatureUrl?: string;
}
