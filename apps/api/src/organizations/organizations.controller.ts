import { Controller, Post, Get, Body, Param, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { OrganizationsService } from './organizations.service.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { CreateOrganizationDto, AddMemberDto } from './dto/organization.dto.js';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('v1/organizations')
export class OrganizationsController {
  constructor(private readonly organizationsService: OrganizationsService) {}

  @Post()
  async createOrg(@CurrentUser() user: any, @Body() body: CreateOrganizationDto) {
    return this.organizationsService.createOrganization(user.id, body.name, body.taxId);
  }

  @Get()
  async listMine(@CurrentUser() user: any) {
    return this.organizationsService.listMyOrganizations(user.id);
  }

  @Get(':id')
  async getOrg(@CurrentUser() user: any, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.organizationsService.getOrganization(id, user.id);
  }

  @Post(':id/members')
  async addMember(
    @CurrentUser() user: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: AddMemberDto,
  ) {
    return this.organizationsService.addMember(id, user.id, body.accountId, body.role);
  }
}
