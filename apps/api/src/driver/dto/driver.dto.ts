import { IsIn, IsISO8601, IsOptional } from 'class-validator';

export class RespondToRequestDto {
  @IsIn(['ACCEPT', 'DECLINE', 'COUNTER']) response!: string;
  @IsOptional() @IsISO8601({ strict: true }) newTime?: string;
}
