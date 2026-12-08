import { Controller, Post, Get, Body, Param, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { CreateVehicleDto, UploadVehicleDocumentDto } from './dto/vehicle.dto.js';
import { VehiclesService } from './vehicles.service.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { MfaGuard } from '../common/guards/mfa.guard.js';
import { AdminIpAllowlistGuard } from '../common/guards/admin-ip.guard.js';
import { Role } from '@prisma/client';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('v1/vehicles')
export class VehiclesController {
  constructor(private readonly vehiclesService: VehiclesService) {}

  @Post()
  async createVehicle(@CurrentUser() user: any, @Body() body: CreateVehicleDto) {
    return this.vehiclesService.createVehicle(user.id, body);
  }

  @Get('me')
  async getMyVehicles(@CurrentUser() user: any) {
    return this.vehiclesService.getMyVehicles(user.id);
  }

  @Post(':id/documents')
  async uploadDocument(
    @CurrentUser() user: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: UploadVehicleDocumentDto,
  ) {
    return this.vehiclesService.uploadDocument(user.id, id, body.type, body.fileUrl, new Date(body.expiresAt));
  }

  @UseGuards(JwtAuthGuard, RolesGuard, AdminIpAllowlistGuard, MfaGuard)
  @Roles(Role.ADMIN)
  @Post(':id/approve')
  async approveVehicle(@CurrentUser() admin: any, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.vehiclesService.approveVehicle(admin.id, id);
  }
}
