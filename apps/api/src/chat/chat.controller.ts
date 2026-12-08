import { Controller, Get, Post, Body, Param, UseGuards, ParseUUIDPipe } from '@nestjs/common';
import { SendMessageDto } from './dto/chat.dto.js';
import { ChatService } from './chat.service.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';

@UseGuards(JwtAuthGuard)
@Controller('v1/chat')
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Get(':chatId')
  async getChatHistory(@Param('chatId', new ParseUUIDPipe()) chatId: string, @CurrentUser() user: any) {
    return this.chatService.getChatHistory(chatId, user.id);
  }

  @Post(':chatId/message')
  async sendMessage(@Param('chatId', new ParseUUIDPipe()) chatId: string, @CurrentUser() user: any, @Body() body: SendMessageDto) {
    return this.chatService.sendMessage(chatId, user.id, body.text);
  }
}
