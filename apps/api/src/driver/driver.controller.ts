import { Controller, Get, Post, Body, Param, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { Role } from '@prisma/client';
import { RespondToRequestDto } from './dto/driver.dto.js';
import { DriverService } from './driver.service.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.DRIVER)
@Controller('v1/driver')
export class DriverController {
  constructor(private readonly driverService: DriverService) {}

  @Get('dashboard')
  async getDashboard(@CurrentUser() user: any) {
    return this.driverService.getDashboard(user.id);
  }

  @Post('requests/:requestId/respond')
  async respondToRequest(@Param('requestId', new ParseUUIDPipe()) requestId: string, @Body() body: RespondToRequestDto) {
    return this.driverService.respondToRequest(requestId, body.response, body.newTime);
  }
}
