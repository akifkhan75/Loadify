import { Controller, Post, Body, Param, UseGuards, Get, ParseUUIDPipe } from '@nestjs/common';
import { CreateShipmentDto, SaveLocationDto } from './dto/shipment.dto.js';
import { ShipmentsService } from './shipments.service.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';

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

  @Get(':id/handover-codes')
  async getHandoverCodes(@CurrentUser() user: any, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.shipmentsService.getHandoverCodes(user.id, id);
  }

  @Post('locations')
  async saveLocation(@CurrentUser() user: any, @Body() body: SaveLocationDto) {
    return this.shipmentsService.saveLocation(user.id, body);
  }
}
