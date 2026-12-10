import { Controller, Get, Post, Param, Body, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { DriverCounterOfferDto } from './dto/offer.dto.js';
import { OffersService } from './offers.service.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';

@UseGuards(JwtAuthGuard)
@Controller('v1/offers')
export class OffersController {
  constructor(private readonly offersService: OffersService) {}

  @Get('driver')
  async getDriverOffers(@CurrentUser() user: any) {
    return this.offersService.getDriverOffers(user.id);
  }

  @Post(':id/driver-counter')
  async driverCounterOffer(
    @CurrentUser() user: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: DriverCounterOfferDto
  ) {
    return this.offersService.driverCounterOffer(
      user.id,
      id,
      body.amount,
      body.terms,
      body.proposedSchedule ? new Date(body.proposedSchedule) : undefined,
    );
  }

  @Post(':id/driver-accept')
  async driverAcceptOffer(@CurrentUser() user: any, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.offersService.driverAcceptOffer(user.id, id);
  }

  @Post(':id/user-accept')
  async userAcceptOffer(@CurrentUser() user: any, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.offersService.userAcceptOffer(user.id, id);
  }
}
