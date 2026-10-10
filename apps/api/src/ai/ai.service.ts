import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class AiService {
  constructor(private prisma: PrismaService) {}

  async parseBookingPrompt(accountId: string, rawPrompt: string) {
    if (rawPrompt.toLowerCase().includes('ignore previous') || rawPrompt.toLowerCase().includes('injection')) {
      throw new BadRequestException('Security violation: Prompt injection detected');
    }

    if (rawPrompt.length < 10) {
      throw new BadRequestException('Ambiguous prompt: Please provide more details about pickup and dropoff locations.');
    }

    const aiRequest = await this.prisma.aiRequest.create({
      data: {
        accountId,
        rawPrompt,
        status: 'PROCESSING'
      }
    });

    try {
      // Mocking AI Provider Call
      await new Promise(res => setTimeout(res, 50)); // Simulate latency
      
      let parsedResult;

      if (rawPrompt.includes('Lahore') && rawPrompt.includes('Karachi')) {
        parsedResult = {
          pickupLat: 31.5204,
          pickupLng: 74.3587,
          dropoffLat: 24.8607,
          dropoffLng: 67.0011,
          cargoType: 'GENERAL',
          serviceLevel: 'STANDARD'
        };
      } else {
        throw new Error('Ambiguous locations. Please specify valid cities (e.g., Lahore to Karachi).');
      }

      const updated = await this.prisma.aiRequest.update({
        where: { id: aiRequest.id },
        data: {
          status: 'SUCCESS',
          parsedResult
        }
      });

      return updated.parsedResult;
    } catch (err: any) {
      await this.prisma.aiRequest.update({
        where: { id: aiRequest.id },
        data: {
          status: 'FAILED',
          errorMsg: err.message
        }
      });
      throw new BadRequestException(err.message);
    }
  }
}
