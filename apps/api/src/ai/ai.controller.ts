import { Controller, Post, Body, UseGuards } from '@nestjs/common';
import { AiService } from './ai.service.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';

@Controller('v1/ai')
@UseGuards(JwtAuthGuard)
export class AiController {
  constructor(private readonly aiService: AiService) {}

  @Post('parse-booking')
  async parseBooking(
    @CurrentUser() user: any,
    @Body('prompt') prompt: string
  ) {
    return this.aiService.parseBookingPrompt(user.id, prompt);
  }
}
