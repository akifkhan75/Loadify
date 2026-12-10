import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { AppService } from './app.service.js';
import { PrismaService } from './prisma/prisma.service.js';

@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    private readonly prisma: PrismaService,
  ) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  @Get('v1/health')
  getHealth(): { status: string; timestamp: Date } {
    return { status: 'OK', timestamp: new Date() };
  }

  @Get('v1/health/ready')
  async getReadiness(): Promise<{ status: string; checks: Record<string, string>; timestamp: Date }> {
    const checks: Record<string, string> = {};
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      checks.database = 'up';
    } catch {
      checks.database = 'down';
      throw new ServiceUnavailableException({
        status: 'NOT_READY',
        checks,
        timestamp: new Date(),
      });
    }

    return { status: 'READY', checks, timestamp: new Date() };
  }
}
