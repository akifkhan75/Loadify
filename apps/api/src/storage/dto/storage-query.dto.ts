import { IsString, MaxLength } from 'class-validator';

export class VerifySignedUrlQueryDto {
  @IsString() @MaxLength(512) objectKey!: string;
  @IsString() @MaxLength(16) op!: string;
  @IsString() @MaxLength(16) exp!: string;
  @IsString() @MaxLength(128) sig!: string;
}
