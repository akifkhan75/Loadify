import { Controller, Post, Body, Param, UseGuards, Get } from '@nestjs/common';
import { CargoProfileDto } from './dto/cargo.dto.js';
import { CargoService } from './cargo.service.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';

@UseGuards(JwtAuthGuard)
@Controller('v1/cargo')
export class CargoController {
  constructor(private readonly cargoService: CargoService) {}

  @Post(':shipmentId')
  async createCargoProfile(
    @CurrentUser() user: any,
    @Param('shipmentId') shipmentId: string,
    @Body() body: CargoProfileDto,
  ) {
    return this.cargoService.createCargoProfile(user.id, shipmentId, body);
  }

  @Get(':id/compatibility/:categoryId')
  async checkCompatibility(
    @Param('id') id: string,
    @Param('categoryId') categoryId: string,
  ) {
    return this.cargoService.checkCompatibility(id, categoryId);
  }
}
