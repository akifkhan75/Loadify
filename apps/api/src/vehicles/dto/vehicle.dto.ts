import { IsEnum, IsInt, IsISO8601, IsNotEmpty, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';
import { DocumentType } from '@prisma/client';

export class CreateVehicleDto {
  @IsString() @IsNotEmpty() categoryId!: string;
  @IsString() @IsNotEmpty() @MaxLength(60) make!: string;
  @IsString() @IsNotEmpty() @MaxLength(60) model!: string;
  @IsInt() @Min(1980) @Max(new Date().getFullYear() + 1) year!: number;
  @IsString() @IsNotEmpty() @MaxLength(20) licensePlate!: string;
  @IsOptional() @IsUUID() organizationId?: string;
}

export class UploadVehicleDocumentDto {
  @IsEnum(DocumentType) type!: DocumentType;
  @IsString() @IsNotEmpty() @MaxLength(2048) fileUrl!: string;
  @IsISO8601({ strict: true }) expiresAt!: string;
}
