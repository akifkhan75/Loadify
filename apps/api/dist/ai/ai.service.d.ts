import { PrismaService } from '../prisma/prisma.service.js';
export declare class AiService {
    private prisma;
    constructor(prisma: PrismaService);
    parseBookingPrompt(accountId: string, rawPrompt: string): Promise<import("@prisma/client/runtime/library").JsonValue>;
}
