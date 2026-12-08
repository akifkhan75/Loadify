import { Controller, Get, Post, Body, UseGuards } from '@nestjs/common';
import { CreateServiceAreaDto } from './dto/service-area.dto.js';
import { ServiceAreasService } from './service-areas.service.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { MfaGuard } from '../common/guards/mfa.guard.js';
import { AdminIpAllowlistGuard } from '../common/guards/admin-ip.guard.js';
import { Role } from '@prisma/client';

@Controller('v1/service-areas')
export class ServiceAreasController {
  constructor(private readonly serviceAreasService: ServiceAreasService) {}

  @Get()
  async getActiveServiceAreas() {
    return this.serviceAreasService.getActiveServiceAreas();
  }

  @UseGuards(JwtAuthGuard, RolesGuard, AdminIpAllowlistGuard, MfaGuard)
  @Roles(Role.ADMIN)
  @Post()
  async createServiceArea(@Body() body: CreateServiceAreaDto) {
    return this.serviceAreasService.createServiceArea(body.name, body.polygon);
  }
}
