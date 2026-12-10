import { ArrayMaxSize, ArrayMinSize, IsArray, IsObject, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

export class UploadShipmentsCsvDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(1000) @IsObject({ each: true }) rows!: Record<string, unknown>[];
}

export class CreateRecurringTemplateDto {
  @IsString()
  @MaxLength(100)
  @Matches(/^\s*\S+(\s+\S+){4,5}\s*$/, { message: 'cronExpression must have 5 or 6 space-separated fields' })
  cronExpression!: string;

  @IsObject() payloadTemplate!: Record<string, unknown>;

  /** IANA zone the cron is evaluated in (e.g. Asia/Karachi). Defaults to the active country's zone. */
  @IsOptional() @IsString() @MaxLength(64) timezone?: string;
}
