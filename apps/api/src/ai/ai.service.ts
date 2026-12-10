import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { createAiProvider, validateParsedBooking, type AiProvider } from './providers/ai-provider.js';

@Injectable()
export class AiService {
  private readonly provider: AiProvider = createAiProvider();

  constructor(private prisma: PrismaService) {}

  async parseBookingPrompt(accountId: string, rawPrompt: string) {
    if (
      rawPrompt.toLowerCase().includes('ignore previous') ||
      rawPrompt.toLowerCase().includes('injection')
    ) {
      throw new BadRequestException('Security violation: Prompt injection detected');
    }

    if (rawPrompt.length < 10) {
      throw new BadRequestException(
        'Ambiguous prompt: Please provide more details about pickup and dropoff locations.',
      );
    }

    const aiRequest = await this.prisma.aiRequest.create({
      data: {
        accountId,
        rawPrompt,
        status: 'PROCESSING',
      },
    });

    try {
      const raw = await this.provider.parseBooking(rawPrompt);
      const parsedResult = validateParsedBooking(raw);

      const updated = await this.prisma.aiRequest.update({
        where: { id: aiRequest.id },
        data: {
          status: 'SUCCESS',
          parsedResult: parsedResult as object,
        },
      });

      return updated.parsedResult;
    } catch (err: any) {
      await this.prisma.aiRequest.update({
        where: { id: aiRequest.id },
        data: {
          status: 'FAILED',
          errorMsg: err.message,
        },
      });
      throw new BadRequestException(err.message);
    }
  }
}
