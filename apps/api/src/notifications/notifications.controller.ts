import { Body, Controller, Delete, Get, HttpCode, Post, UseGuards } from '@nestjs/common';
import { NotificationsService } from './notifications.service.js';
import { RegisterDeviceDto, UnregisterDeviceDto } from './dto/notifications.dto.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';

@UseGuards(JwtAuthGuard)
@Controller('v1/notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  list(@CurrentUser() user: any) {
    return this.notifications.listMine(user.id);
  }

  @Post('read')
  @HttpCode(200)
  markRead(@CurrentUser() user: any) {
    return this.notifications.markAllRead(user.id);
  }

  @Post('devices')
  @HttpCode(200)
  register(@CurrentUser() user: any, @Body() body: RegisterDeviceDto) {
    return this.notifications.registerDevice(user.id, body.token, body.platform);
  }

  @Delete('devices')
  unregister(@CurrentUser() user: any, @Body() body: UnregisterDeviceDto) {
    return this.notifications.unregisterDevice(user.id, body.token);
  }
}
