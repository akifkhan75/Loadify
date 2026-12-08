import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { StorageService } from './storage.service.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { IsIn, IsInt, IsPositive, IsString, Max } from 'class-validator';

class PresignDto {
  @IsString()
  filename!: string;

  @IsString()
  mimeType!: string;

  @IsInt()
  @IsPositive()
  @Max(10 * 1024 * 1024)
  sizeBytes!: number;

  @IsIn(['upload', 'download'])
  operation!: 'upload' | 'download';

  @IsString()
  prefix!: string;
}

@Controller('v1/storage')
@UseGuards(JwtAuthGuard)
export class StorageController {
  constructor(private readonly storage: StorageService) {}

  @Post('presign')
  presign(@Body() dto: PresignDto) {
    this.storage.validateUploadMeta(dto.mimeType, dto.sizeBytes);
    const objectKey = this.storage.newObjectKey(dto.prefix || 'uploads', dto.filename);
    return this.storage.createSignedUrl(objectKey, dto.operation);
  }

  @Get('verify')
  verify(
    @Query('objectKey') objectKey: string,
    @Query('op') op: string,
    @Query('exp') exp: string,
    @Query('sig') sig: string,
  ) {
    return { valid: this.storage.verifySignedUrl(objectKey, op, exp, sig) };
  }
}
