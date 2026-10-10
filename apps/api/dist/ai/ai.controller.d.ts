import { AiService } from './ai.service.js';
export declare class AiController {
    private readonly aiService;
    constructor(aiService: AiService);
    parseBooking(user: any, prompt: string): Promise<import("@prisma/client/runtime/library").JsonValue>;
}
