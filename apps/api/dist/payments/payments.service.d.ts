import { PrismaService } from '../prisma/prisma.service.js';
import { PaymentMethod } from '@prisma/client';
export declare class PaymentsService {
    private prisma;
    constructor(prisma: PrismaService);
    verifyWebhookSignature(payload: any, signature: string): boolean;
    private safeCompare;
    createPaymentIntent(userId: string, shipmentId: string, method: PaymentMethod, clientAmount?: number): Promise<{
        id: string;
        createdAt: Date;
        updatedAt: Date;
        status: import("@prisma/client").$Enums.PaymentStatus;
        shipmentId: string;
        amount: number;
        currency: string;
        method: import("@prisma/client").$Enums.PaymentMethod;
        providerId: string | null;
        clientSecret: string | null;
    }>;
    handleWebhook(provider: string, payload: any, signature: string): Promise<{
        message: string;
        received?: undefined;
    } | {
        received: boolean;
        message?: undefined;
    }>;
    recordCashCollection(shipmentId: string, driverAccountId: string): Promise<{
        id: string;
        createdAt: Date;
        updatedAt: Date;
        status: import("@prisma/client").$Enums.PaymentStatus;
        shipmentId: string;
        amount: number;
        currency: string;
        method: import("@prisma/client").$Enums.PaymentMethod;
        providerId: string | null;
        clientSecret: string | null;
    }>;
    getLedgerBalance(accountId: string): Promise<number>;
}
