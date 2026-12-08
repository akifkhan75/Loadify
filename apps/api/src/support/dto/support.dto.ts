import { IsBoolean, IsEnum, IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { SupportCaseStatus, SupportCaseType } from '@prisma/client';

export class CreateSupportCaseDto {
  @IsOptional() @IsString() shipmentId?: string;
  @IsEnum(SupportCaseType) type!: SupportCaseType;
  @IsString() @IsNotEmpty() @MaxLength(200) subject!: string;
  @IsString() @IsNotEmpty() @MaxLength(5000) description!: string;
  @IsOptional() @IsString() @MaxLength(2048) evidenceUrl?: string;
}

export class UpdateSupportCaseDto {
  @IsOptional() @IsEnum(SupportCaseStatus) status?: SupportCaseStatus;
  @IsOptional() @IsString() @MaxLength(5000) resolution?: string;
}

export class CreateReviewDto {
  @IsString() @IsNotEmpty() shipmentId!: string;
  @IsString() @IsNotEmpty() revieweeId!: string;
  @IsInt() @Min(1) @Max(5) rating!: number;
  @IsOptional() @IsString() @MaxLength(2000) comment?: string;
}

export class ModerateReviewDto {
  @IsBoolean() isModerated!: boolean;
  @IsString() @MaxLength(500) moderationReason!: string;
}
