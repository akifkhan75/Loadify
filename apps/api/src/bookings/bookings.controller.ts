import { Controller, Post, Get, Param, Body, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { TransitionBookingDto } from './dto/booking.dto.js';
import { BookingsService } from './bookings.service.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';

@UseGuards(JwtAuthGuard)
@Controller('v1/bookings')
export class BookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

  @Post(':id/transition')
  async transition(
    @CurrentUser() user: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: TransitionBookingDto
  ) {
    return this.bookingsService.transition(id, user.id, user.role, body.status, body.reason);
  }

  @Get(':id/events')
  async getEvents(
    @CurrentUser() user: any,
    @Param('id', new ParseUUIDPipe()) id: string
  ) {
    return this.bookingsService.getEvents(id, user.id, user.role);
  }
}
