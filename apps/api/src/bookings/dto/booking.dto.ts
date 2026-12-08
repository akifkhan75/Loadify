import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { ShipmentStatus } from '@prisma/client';

export class TransitionBookingDto {
  @IsEnum(ShipmentStatus) status!: ShipmentStatus;
  @IsOptional() @IsString() @MaxLength(500) reason?: string;
}
