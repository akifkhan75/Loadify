import { Controller, Post, Get, Body, Param, UseGuards } from '@nestjs/common';
import { VerificationsService } from './verifications.service.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { Role, DocumentType, VerificationStatus } from '@prisma/client';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('v1/verifications')
export class VerificationsController {
  constructor(private readonly verificationsService: VerificationsService) {}

  @Post()
  async submitDocument(
    @CurrentUser() user: any,
    @Body() body: { documentType: DocumentType; fileUrl: string },
  ) {
    return this.verificationsService.submitDocument(user.id, body.documentType, body.fileUrl);
  }

  @Get('me')
  async getMyDocuments(@CurrentUser() user: any) {
    return this.verificationsService.getMyDocuments(user.id);
  }

  @Roles(Role.ADMIN)
  @Post(':id/review')
  async reviewDocument(
    @CurrentUser() admin: any,
    @Param('id') id: string,
    @Body() body: { status: VerificationStatus; reason?: string },
  ) {
    return this.verificationsService.reviewDocument(admin.id, id, body.status, body.reason);
  }
}
