import { Controller, Post, Body, Param, UseGuards, Get, Delete, ParseUUIDPipe } from '@nestjs/common';
import { Role } from '@prisma/client';
import { CreateShipmentDto, ResetHandoverDto, SaveLocationDto } from './dto/shipment.dto.js';
import { ShipmentsService } from './shipments.service.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { PermissionsGuard } from '../common/guards/permissions.guard.js';
import { AdminIpAllowlistGuard } from '../common/guards/admin-ip.guard.js';
import { MfaGuard } from '../common/guards/mfa.guard.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { RequirePermissions } from '../common/decorators/permissions.decorator.js';
import { Permissions } from '../common/permissions/permissions.js';

@UseGuards(JwtAuthGuard)
@Controller('v1/shipments')
export class ShipmentsController {
  constructor(private readonly shipmentsService: ShipmentsService) {}

  @Post()
  async createShipment(@CurrentUser() user: any, @Body() body: CreateShipmentDto) {
    const { scheduledPickupTime, ...rest } = body;
    return this.shipmentsService.createShipment(user.id, { ...rest, pickupTime: rest.pickupTime ?? scheduledPickupTime });
  }

  @Post(':id/quote')
  async requestQuote(@CurrentUser() user: any, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.shipmentsService.requestQuote(user.id, id);
  }

  @Post(':id/confirm')
  async confirmShipment(@CurrentUser() user: any, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.shipmentsService.confirmShipment(user.id, id);
  }

  @Get('locations')
  async listLocations(@CurrentUser() user: any) {
    return this.shipmentsService.listSavedLocations(user.id);
  }

  @Delete('locations/:id')
  async deleteLocation(@CurrentUser() user: any, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.shipmentsService.deleteSavedLocation(user.id, id);
  }

  @Get('vehicle-categories')
  async vehicleCategories() {
    return this.shipmentsService.listVehicleCategories();
  }

  @Get()
  async listMine(@CurrentUser() user: any) {
    return this.shipmentsService.listMyShipments(user.id);
  }

  @Get(':id')
  async getMine(@CurrentUser() user: any, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.shipmentsService.getMyShipment(user.id, id);
  }

  @Get(':id/offers')
  async offers(@CurrentUser() user: any, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.shipmentsService.listOffersForMyShipment(user.id, id);
  }

  @Get(':id/handover-codes')
  async getHandoverCodes(@CurrentUser() user: any, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.shipmentsService.getHandoverCodes(user.id, id);
  }

  @UseGuards(RolesGuard, PermissionsGuard, AdminIpAllowlistGuard, MfaGuard)
  @Roles(Role.ADMIN)
  @RequirePermissions(Permissions.SUPPORT_RESOLVE)
  @Post(':id/handover/reset')
  async resetHandover(
    @CurrentUser() admin: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: ResetHandoverDto,
  ) {
    return this.shipmentsService.resetHandover(admin.id, id, body.reason, body.regenerate ?? false);
  }

  @Post('locations')
  async saveLocation(@CurrentUser() user: any, @Body() body: SaveLocationDto) {
    return this.shipmentsService.saveLocation(user.id, body);
  }
}
