import { IsEnum, IsOptional, IsString, IsNotEmpty, IsUrl } from 'class-validator';
import { DocumentType, VerificationStatus } from '@prisma/client';

export class SubmitDocumentDto {
  @IsEnum(DocumentType)
  documentType!: DocumentType;

  @IsString()
  @IsNotEmpty()
  fileUrl!: string;
}

export class ReviewDocumentDto {
  @IsEnum(VerificationStatus)
  status!: VerificationStatus;

  @IsOptional()
  @IsString()
  reason?: string;
}
