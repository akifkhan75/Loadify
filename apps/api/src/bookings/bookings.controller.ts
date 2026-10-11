import { Controller, Post, Get, Param, Body, UseGuards } from '@nestjs/common';
import { BookingsService } from './bookings.service.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { ShipmentStatus } from '@prisma/client';

@UseGuards(JwtAuthGuard)
@Controller('v1/bookings')
export class BookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

  @Post(':id/transition')
  async transition(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() body: { status: ShipmentStatus, reason?: string }
  ) {
    return this.bookingsService.transition(id, user.id, user.role, body.status, body.reason);
  }

  @Get(':id/events')
  async getEvents(
    @CurrentUser() user: any,
    @Param('id') id: string
  ) {
    return this.bookingsService.getEvents(id, user.id, user.role);
  }
}
