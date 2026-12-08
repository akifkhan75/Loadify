import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { ChatService } from './chat.service.js';

describe('ChatService', () => {
  let prisma: any;
  let service: ChatService;
  const chat = { id: 'c1', shipment: { user: { accountId: 'cust' }, driver: { accountId: 'drv' } } };

  beforeEach(() => {
    prisma = {
      chat: { findUnique: vi.fn().mockResolvedValue(chat) },
      chatMessage: { findMany: vi.fn().mockResolvedValue([]), create: vi.fn().mockResolvedValue({ id: 'm1' }) },
    };
    service = new ChatService(prisma);
  });

  describe('getChatHistory', () => {
    it.each(['cust', 'drv'])('returns history to participant %s', async (who) => {
      await service.getChatHistory('c1', who);
      expect(prisma.chatMessage.findMany).toHaveBeenCalledWith({ where: { chatId: 'c1' }, orderBy: { createdAt: 'asc' } });
    });

    it('denies non-participants', async () => {
      await expect(service.getChatHistory('c1', 'stranger')).rejects.toThrow(ForbiddenException);
      expect(prisma.chatMessage.findMany).not.toHaveBeenCalled();
    });

    it('404s on an unknown chat', async () => {
      prisma.chat.findUnique.mockResolvedValue(null);
      await expect(service.getChatHistory('x', 'cust')).rejects.toThrow(NotFoundException);
    });

    it('denies everyone but the customer before a driver is assigned', async () => {
      prisma.chat.findUnique.mockResolvedValue({ id: 'c1', shipment: { user: { accountId: 'cust' }, driver: null } });
      await expect(service.getChatHistory('c1', 'stranger')).rejects.toThrow(ForbiddenException);
      await expect(service.getChatHistory('c1', 'cust')).resolves.toEqual([]);
    });
  });

  describe('sendMessage', () => {
    it('stores the message with the authenticated sender, trimmed', async () => {
      await service.sendMessage('c1', 'cust', '  hello  ');
      expect(prisma.chatMessage.create).toHaveBeenCalledWith({ data: { chatId: 'c1', senderId: 'cust', text: 'hello' } });
    });

    it('denies non-participants', async () => {
      await expect(service.sendMessage('c1', 'stranger', 'hi')).rejects.toThrow(ForbiddenException);
      expect(prisma.chatMessage.create).not.toHaveBeenCalled();
    });

    it.each(['', '   ', undefined as any, 42 as any])('rejects empty/non-string text (%j)', async (text) => {
      await expect(service.sendMessage('c1', 'cust', text)).rejects.toThrow(BadRequestException);
    });

    it('rejects oversized messages', async () => {
      await expect(service.sendMessage('c1', 'cust', 'x'.repeat(2001))).rejects.toThrow('exceeds');
    });
  });
});
