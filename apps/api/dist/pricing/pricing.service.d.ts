import { PrismaService } from '../prisma/prisma.service.js';
export declare class PricingService {
    private prisma;
    constructor(prisma: PrismaService);
    private calculateDistance;
    generateQuote(shipmentId: string, vehicleCategoryId?: string): Promise<{
        id: string;
        createdAt: Date;
        expiresAt: Date;
        shipmentId: string;
        amount: number;
        currency: string;
        components: import("@prisma/client/runtime/library").JsonValue;
    }>;
    validateQuote(shipmentId: string): Promise<boolean>;
}
