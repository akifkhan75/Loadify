var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
let AiService = class AiService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async parseBookingPrompt(accountId, rawPrompt) {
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
            await new Promise(res => setTimeout(res, 50));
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
            }
            else {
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
        }
        catch (err) {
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
};
AiService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [PrismaService])
], AiService);
export { AiService };
//# sourceMappingURL=ai.service.js.map