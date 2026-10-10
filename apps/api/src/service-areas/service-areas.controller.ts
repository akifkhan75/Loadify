import { Controller, Get, Post, Body, UseGuards } from '@nestjs/common';
import { ServiceAreasService } from './service-areas.service.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { Role } from '@prisma/client';

@Controller('v1/service-areas')
export class ServiceAreasController {
  constructor(private readonly serviceAreasService: ServiceAreasService) {}

  @Get()
  async getActiveServiceAreas() {
    return this.serviceAreasService.getActiveServiceAreas();
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @Post()
  async createServiceArea(@Body() body: { name: string; polygon?: any }) {
    return this.serviceAreasService.createServiceArea(body.name, body.polygon);
  }
}
