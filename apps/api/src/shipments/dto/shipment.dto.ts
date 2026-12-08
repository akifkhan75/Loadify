import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsISO8601, IsNotEmpty, IsOptional, IsString, MaxLength, ValidateNested } from 'class-validator';
import { IsLat, IsLng } from '../../common/validation/coordinates.js';
import { CargoProfileDto } from '../../cargo/dto/cargo.dto.js';

export class StopDto {
  @IsLat() lat!: number;
  @IsLng() lng!: number;
  @IsOptional() @IsString() @MaxLength(300) address?: string;
  @IsOptional() @IsString() @MaxLength(100) contact?: string;
}

export class CreateShipmentDto {
  @IsOptional() @IsString() @MaxLength(300) pickupAddress?: string;
  @IsOptional() @IsString() @MaxLength(300) dropoffAddress?: string;

  @IsLat() pickupLat!: number;
  @IsLng() pickupLng!: number;
  @IsLat() dropoffLat!: number;
  @IsLng() dropoffLng!: number;

  @IsOptional() @IsISO8601({ strict: true }) pickupTime?: string;
  /** Alias used by the shared api-client; mapped to pickupTime. */
  @IsOptional() @IsISO8601({ strict: true }) scheduledPickupTime?: string;

  @IsOptional() @ValidateNested() @Type(() => CargoProfileDto) cargo?: CargoProfileDto;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => StopDto)
  stops?: StopDto[];
}

export class SaveLocationDto {
  @IsString() @IsNotEmpty() @MaxLength(100) name!: string;
  @IsLat() lat!: number;
  @IsLng() lng!: number;
  @IsOptional() @IsString() @MaxLength(300) address?: string;
}
