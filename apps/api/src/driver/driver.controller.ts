import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { Role } from '@prisma/client';
import { DriverService } from './driver.service.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { SetOnlineDto } from './dto/driver.dto.js';

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.DRIVER)
@Controller('v1/driver')
export class DriverController {
  constructor(private readonly driverService: DriverService) {}

  @Get('dashboard')
  async getDashboard(@CurrentUser() user: any) {
    return this.driverService.getDashboard(user.id);
  }

  @Patch('status')
  async setStatus(@CurrentUser() user: any, @Body() body: SetOnlineDto) {
    return this.driverService.setOnline(user.id, body.isOnline);
  }

  @Get('jobs')
  async listJobs(@CurrentUser() user: any) {
    return this.driverService.listMyJobs(user.id);
  }

  @Get('offers')
  async listOffers(@CurrentUser() user: any) {
    return this.driverService.listOpenOffers(user.id);
  }
}
