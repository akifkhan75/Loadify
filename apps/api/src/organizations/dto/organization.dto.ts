import { IsEnum, IsOptional, IsString, IsNotEmpty, IsUUID } from 'class-validator';
import { OrgRole } from '@prisma/client';

export class CreateOrganizationDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsOptional()
  @IsString()
  taxId?: string;
}

export class AddMemberDto {
  @IsUUID()
  accountId!: string;

  @IsOptional()
  @IsEnum(OrgRole)
  role?: OrgRole;
}
