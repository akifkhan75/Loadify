import { Controller, Post, Get, Patch, Param, Body, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { CreateReviewDto, CreateSupportCaseDto, ModerateReviewDto, UpdateSupportCaseDto } from './dto/support.dto.js';
import { SupportService } from './support.service.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { MfaGuard } from '../common/guards/mfa.guard.js';
import { AdminIpAllowlistGuard } from '../common/guards/admin-ip.guard.js';

@Controller('v1/support')
@UseGuards(JwtAuthGuard)
export class SupportController {
  constructor(private readonly supportService: SupportService) {}

  @Post('cases')
  async createCase(
    @CurrentUser() user: any,
    @Body() body: CreateSupportCaseDto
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
    @Param('id', new ParseUUIDPipe()) caseId: string,
    @CurrentUser() user: any,
    @Body() body: UpdateSupportCaseDto
  ) {
    return this.supportService.updateCase(user.id, user.role, caseId, body);
  }

  @Post('reviews')
  async createReview(
    @CurrentUser() user: any,
    @Body() body: CreateReviewDto
  ) {
    return this.supportService.createReview(user.id, body);
  }

  @UseGuards(JwtAuthGuard, AdminIpAllowlistGuard, MfaGuard)
  @Patch('reviews/:id/moderate')
  async moderateReview(
    @Param('id', new ParseUUIDPipe()) reviewId: string,
    @CurrentUser() user: any,
    @Body() body: ModerateReviewDto
  ) {
    return this.supportService.moderateReview(user.id, user.role, reviewId, body);
  }
}
