import { Controller, Get, Post, Patch, Param, Body, UseGuards } from '@nestjs/common';
import { CountriesService } from './countries.service.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';

@Controller('v1/countries')
export class CountriesController {
  constructor(private readonly countriesService: CountriesService) {}

  @Get()
  async getActiveCountries() {
    return this.countriesService.getActiveCountries();
  }

  @Get(':code')
  async getCountryByCode(@Param('code') code: string) {
    return this.countriesService.getCountryByCode(code);
  }

  @UseGuards(JwtAuthGuard)
  @Post()
  async createCountry(
    @CurrentUser() user: any,
    @Body() body: any
  ) {
    return this.countriesService.createCountry(user.id, user.role, body);
  }

  @UseGuards(JwtAuthGuard)
  @Patch(':id')
  async updateCountry(
    @Param('id') id: string,
    @CurrentUser() user: any,
    @Body() body: any
  ) {
    return this.countriesService.updateCountry(user.id, user.role, id, body);
  }
}
