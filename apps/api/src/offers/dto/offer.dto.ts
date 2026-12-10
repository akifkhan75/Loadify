import { IsInt, IsISO8601, IsOptional, IsPositive, IsString, MaxLength } from 'class-validator';

export class DriverCounterOfferDto {
  /** Minor currency units. */
  @IsInt() @IsPositive() amount!: number;
  @IsOptional() @IsString() @MaxLength(500) terms?: string;
  @IsOptional() @IsISO8601({ strict: true }) proposedSchedule?: string;
}
