import { Controller, Post, Body, Param, UseGuards, Get } from '@nestjs/common';
import { CargoService } from './cargo.service.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';

@UseGuards(JwtAuthGuard)
@Controller('v1/cargo')
export class CargoController {
  constructor(private readonly cargoService: CargoService) {}

  @Post(':rideRequestId')
  async createCargoProfile(
    @CurrentUser() user: any,
    @Param('rideRequestId') rideRequestId: string,
    @Body() body: any,
  ) {
    return this.cargoService.createCargoProfile(user.id, rideRequestId, body);
  }

  @Get(':id/compatibility/:categoryId')
  async checkCompatibility(
    @Param('id') id: string,
    @Param('categoryId') categoryId: string,
  ) {
    return this.cargoService.checkCompatibility(id, categoryId);
  }
}
