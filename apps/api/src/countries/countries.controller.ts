import { Controller, Get, Post, Patch, Param, Body, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { CreateCountryDto, UpdateCountryDto } from './dto/country.dto.js';
import { CountriesService } from './countries.service.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { MfaGuard } from '../common/guards/mfa.guard.js';
import { AdminIpAllowlistGuard } from '../common/guards/admin-ip.guard.js';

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

  @UseGuards(JwtAuthGuard, AdminIpAllowlistGuard, MfaGuard)
  @Post()
  async createCountry(
    @CurrentUser() user: any,
    @Body() body: CreateCountryDto
  ) {
    return this.countriesService.createCountry(user.id, user.role, body);
  }

  @UseGuards(JwtAuthGuard, AdminIpAllowlistGuard, MfaGuard)
  @Patch(':id')
  async updateCountry(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: any,
    @Body() body: UpdateCountryDto
  ) {
    return this.countriesService.updateCountry(user.id, user.role, id, body);
  }
}
