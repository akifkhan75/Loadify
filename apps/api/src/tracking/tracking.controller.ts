import { Controller, Get, Post, Param, Body, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { ProofOfDeliveryDto, ProofOfPickupDto } from './dto/proof.dto.js';
import { TrackingService } from './tracking.service.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';

@UseGuards(JwtAuthGuard)
@Controller('v1/tracking')
export class TrackingController {
  constructor(private readonly trackingService: TrackingService) {}

  @Get('shipment/:id/location')
  async getLatestLocation(@CurrentUser() user: any, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.trackingService.getLatestLocation(user.id, id);
  }

  @Post('shipment/:id/pod/pickup')
  async submitProofOfPickup(
    @CurrentUser() user: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: ProofOfPickupDto
  ) {
    const { otpCode, ...rest } = body;
    return this.trackingService.submitProofOfPickup(user.id, id, { ...rest, otpProvided: rest.otpProvided ?? otpCode });
  }

  @Post('shipment/:id/pod/delivery')
  async submitProofOfDelivery(
    @CurrentUser() user: any,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: ProofOfDeliveryDto
  ) {
    const { otpCode, ...rest } = body;
    return this.trackingService.submitProofOfDelivery(user.id, id, { ...rest, otpProvided: rest.otpProvided ?? otpCode });
  }
}
