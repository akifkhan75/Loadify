import { Controller, Post, Get, Body, Param, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { VerificationsService } from './verifications.service.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { PermissionsGuard } from '../common/guards/permissions.guard.js';
import { AdminIpAllowlistGuard } from '../common/guards/admin-ip.guard.js';
import { MfaGuard } from '../common/guards/mfa.guard.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { RequirePermissions } from '../common/decorators/permissions.decorator.js';
import { Permissions } from '../common/permissions/permissions.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { Role } from '@prisma/client';
import { SubmitDocumentDto, ReviewDocumentDto } from './dto/verification.dto.js';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('v1/verifications')
export class VerificationsController {
  constructor(private readonly verificationsService: VerificationsService) {}

  @Post()
  async submitDocument(@CurrentUser() user: any, @Body() body: SubmitDocumentDto) {
    return this.verificationsService.submitDocument(user.id, body.documentType, body.fileUrl);
  }

  @Get('me')
  async getMyDocuments(@CurrentUser() user: any) {
    return this.verificationsService.getMyDocuments(user.id);
  }

  @Roles(Role.ADMIN)
  @RequirePermissions(Permissions.VERIFICATION_REVIEW)
  @UseGuards(PermissionsGuard, AdminIpAllowlistGuard, MfaGuard)
  @Post(':id/review')
  async reviewDocument(
    @CurrentUser() admin: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: ReviewDocumentDto,
  ) {
    return this.verificationsService.reviewDocument(admin.id, id, body.status, body.reason);
  }
}
