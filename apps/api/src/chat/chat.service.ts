import { Injectable, BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

const MAX_MESSAGE_LENGTH = 2000;

@Injectable()
export class ChatService {
  constructor(private prisma: PrismaService) {}

  private async assertParticipant(chatId: string, accountId: string) {
    const chat = await this.prisma.chat.findUnique({
      where: { id: chatId },
      include: { shipment: { include: { user: true, driver: true } } },
    });
    if (!chat) throw new NotFoundException('Chat not found');

    const participants = [chat.shipment.user?.accountId, chat.shipment.driver?.accountId];
    if (!participants.includes(accountId)) {
      throw new ForbiddenException('Not a participant in this chat');
    }
  }

  async getChatHistory(chatId: string, accountId: string) {
    await this.assertParticipant(chatId, accountId);
    return this.prisma.chatMessage.findMany({
      where: { chatId },
      orderBy: { createdAt: 'asc' },
    });
  }

  async sendMessage(chatId: string, accountId: string, text: string) {
    const trimmed = typeof text === 'string' ? text.trim() : '';
    if (!trimmed) throw new BadRequestException('Message text is required');
    if (trimmed.length > MAX_MESSAGE_LENGTH) {
      throw new BadRequestException(`Message exceeds ${MAX_MESSAGE_LENGTH} characters`);
    }
    await this.assertParticipant(chatId, accountId);
    return this.prisma.chatMessage.create({
      data: { chatId, senderId: accountId, text: trimmed },
    });
  }
}
