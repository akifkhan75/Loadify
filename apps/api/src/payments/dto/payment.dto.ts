import { IsEnum, IsInt, IsNotEmpty, IsOptional, IsPositive, IsString } from 'class-validator';
import { PaymentMethod } from '@prisma/client';

export class CreatePaymentIntentDto {
  @IsString() @IsNotEmpty() shipmentId!: string;
  @IsEnum(PaymentMethod) method!: PaymentMethod;
  /** Minor units; only compared against the server-side fare, never trusted. */
  @IsOptional() @IsInt() @IsPositive() amount?: number;
}

export class CashCollectDto {
  @IsString() @IsNotEmpty() shipmentId!: string;
}
