import { IsEnum, IsNumber, IsOptional, IsPositive, IsString, MaxLength } from 'class-validator';
import { CargoType } from '@prisma/client';

export class CargoProfileDto {
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @IsPositive()
  weight!: number;

  @IsOptional() @IsNumber() @IsPositive() length?: number;
  @IsOptional() @IsNumber() @IsPositive() width?: number;
  @IsOptional() @IsNumber() @IsPositive() height?: number;

  @IsOptional() @IsEnum(CargoType) cargoType?: CargoType;
  @IsOptional() @IsString() @MaxLength(500) description?: string;
}
