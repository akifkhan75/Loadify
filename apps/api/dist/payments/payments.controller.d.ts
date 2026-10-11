import { PaymentsService } from './payments.service.js';
import { PaymentMethod } from '@prisma/client';
export declare class PaymentsController {
    private readonly paymentsService;
    constructor(paymentsService: PaymentsService);
    createIntent(user: any, body: {
        shipmentId: string;
        method: PaymentMethod;
        amount?: number;
    }): Promise<{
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
    handleWebhook(provider: string, stripeSig?: string, xSig?: string, payload?: any): Promise<{
        message: string;
        received?: undefined;
    } | {
        received: boolean;
        message?: undefined;
    }>;
    collectCash(user: any, body: {
        shipmentId: string;
    }): Promise<{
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
    getLedgerBalance(user: any): Promise<{
        balance: number;
    }>;
}
