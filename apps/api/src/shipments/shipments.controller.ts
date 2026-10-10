import { Controller, Post, Body, Param, UseGuards, Get } from '@nestjs/common';
import { ShipmentsService } from './shipments.service.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';

@UseGuards(JwtAuthGuard)
@Controller('v1/shipments')
export class ShipmentsController {
  constructor(private readonly shipmentsService: ShipmentsService) {}

  @Post()
  async createShipment(@CurrentUser() user: any, @Body() body: any) {
    return this.shipmentsService.createShipment(user.id, body);
  }

  @Post(':id/quote')
  async requestQuote(@CurrentUser() user: any, @Param('id') id: string) {
    return this.shipmentsService.requestQuote(user.id, id);
  }

  @Post(':id/confirm')
  async confirmShipment(@CurrentUser() user: any, @Param('id') id: string) {
    return this.shipmentsService.confirmShipment(user.id, id);
  }

  @Post('locations')
  async saveLocation(@CurrentUser() user: any, @Body() body: any) {
    return this.shipmentsService.saveLocation(user.id, body);
  }
}
