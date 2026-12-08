import { Controller, Post, Get, Patch, Param, Body, UseGuards } from '@nestjs/common';
import { SupportService } from './support.service.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { MfaGuard } from '../common/guards/mfa.guard.js';
import { AdminIpAllowlistGuard } from '../common/guards/admin-ip.guard.js';
import { SupportCaseType, SupportCaseStatus } from '@prisma/client';

@Controller('v1/support')
@UseGuards(JwtAuthGuard)
export class SupportController {
  constructor(private readonly supportService: SupportService) {}

  @Post('cases')
  async createCase(
    @CurrentUser() user: any,
    @Body() body: { shipmentId?: string; type: SupportCaseType; subject: string; description: string; evidenceUrl?: string }
  ) {
    return this.supportService.createCase(user.id, body);
  }

  @Get('cases')
  async getCases(@CurrentUser() user: any) {
    return this.supportService.getCases(user.id, user.role);
  }

  @UseGuards(AdminIpAllowlistGuard, MfaGuard)
  @Patch('cases/:id')
  async updateCase(
    @Param('id') caseId: string,
    @CurrentUser() user: any,
    @Body() body: { status?: SupportCaseStatus; resolution?: string }
  ) {
    return this.supportService.updateCase(user.id, user.role, caseId, body);
  }

  @Post('reviews')
  async createReview(
    @CurrentUser() user: any,
    @Body() body: { shipmentId: string; revieweeId: string; rating: number; comment?: string }
  ) {
    return this.supportService.createReview(user.id, body);
  }

  @UseGuards(JwtAuthGuard, AdminIpAllowlistGuard, MfaGuard)
  @Patch('reviews/:id/moderate')
  async moderateReview(
    @Param('id') reviewId: string,
    @CurrentUser() user: any,
    @Body() body: { isModerated: boolean; moderationReason: string }
  ) {
    return this.supportService.moderateReview(user.id, user.role, reviewId, body);
  }
}
