import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service.js';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  @Get('v1/health')
  getHealth(): { status: string; timestamp: Date } {
    return { status: 'OK', timestamp: new Date() };
  }
}
