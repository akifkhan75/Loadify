import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { Role } from '@prisma/client';
import { PricingService } from './pricing.service.js';
import { CreateRateCardDto, UpdateRateCardDto } from './dto/rate-card.dto.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { PermissionsGuard } from '../common/guards/permissions.guard.js';
import { AdminIpAllowlistGuard } from '../common/guards/admin-ip.guard.js';
import { MfaGuard } from '../common/guards/mfa.guard.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { RequirePermissions } from '../common/decorators/permissions.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { Permissions } from '../common/permissions/permissions.js';

@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard, AdminIpAllowlistGuard, MfaGuard)
@Roles(Role.ADMIN)
@RequirePermissions(Permissions.PRICING_MANAGE)
@Controller('v1/admin/rate-cards')
export class PricingController {
  constructor(private readonly pricing: PricingService) {}

  @Get()
  list() {
    return this.pricing.listRateCards();
  }

  @Post()
  create(@CurrentUser() admin: any, @Body() body: CreateRateCardDto) {
    return this.pricing.createRateCard(admin.id, body);
  }

  @Patch(':id')
  update(@CurrentUser() admin: any, @Param('id', new ParseUUIDPipe()) id: string, @Body() body: UpdateRateCardDto) {
    return this.pricing.updateRateCard(admin.id, id, body as Record<string, number | boolean>);
  }
}
