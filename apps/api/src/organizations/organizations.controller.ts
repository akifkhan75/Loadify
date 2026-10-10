import { Controller, Post, Get, Body, Param, UseGuards } from '@nestjs/common';
import { OrganizationsService } from './organizations.service.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { OrgRole } from '@prisma/client';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('v1/organizations')
export class OrganizationsController {
  constructor(private readonly organizationsService: OrganizationsService) {}

  @Post()
  async createOrg(@CurrentUser() user: any, @Body() body: { name: string; taxId?: string }) {
    return this.organizationsService.createOrganization(user.id, body.name, body.taxId);
  }

  @Get(':id')
  async getOrg(@CurrentUser() user: any, @Param('id') id: string) {
    return this.organizationsService.getOrganization(id, user.id);
  }

  @Post(':id/members')
  async addMember(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() body: { accountId: string; role?: OrgRole },
  ) {
    return this.organizationsService.addMember(id, user.id, body.accountId, body.role);
  }
}
