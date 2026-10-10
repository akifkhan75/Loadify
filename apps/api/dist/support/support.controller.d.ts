import { SupportService } from './support.service.js';
import { SupportCaseType, SupportCaseStatus } from '@prisma/client';
export declare class SupportController {
    private readonly supportService;
    constructor(supportService: SupportService);
    createCase(user: any, body: {
        shipmentId?: string;
        type: SupportCaseType;
        subject: string;
        description: string;
        evidenceUrl?: string;
    }): Promise<{
        id: string;
        createdAt: Date;
        updatedAt: Date;
        accountId: string;
        status: import("@prisma/client").$Enums.SupportCaseStatus;
        shipmentId: string | null;
        type: import("@prisma/client").$Enums.SupportCaseType;
        description: string;
        subject: string;
        evidenceUrl: string | null;
        resolution: string | null;
        resolvedAt: Date | null;
    }>;
    getCases(user: any): Promise<{
        id: string;
        createdAt: Date;
        updatedAt: Date;
        accountId: string;
        status: import("@prisma/client").$Enums.SupportCaseStatus;
        shipmentId: string | null;
        type: import("@prisma/client").$Enums.SupportCaseType;
        description: string;
        subject: string;
        evidenceUrl: string | null;
        resolution: string | null;
        resolvedAt: Date | null;
    }[]>;
    updateCase(caseId: string, user: any, body: {
        status?: SupportCaseStatus;
        resolution?: string;
    }): Promise<{
        id: string;
        createdAt: Date;
        updatedAt: Date;
        accountId: string;
        status: import("@prisma/client").$Enums.SupportCaseStatus;
        shipmentId: string | null;
        type: import("@prisma/client").$Enums.SupportCaseType;
        description: string;
        subject: string;
        evidenceUrl: string | null;
        resolution: string | null;
        resolvedAt: Date | null;
    }>;
    createReview(user: any, body: {
        shipmentId: string;
        revieweeId: string;
        rating: number;
        comment?: string;
    }): Promise<{
        id: string;
        createdAt: Date;
        shipmentId: string;
        rating: number;
        comment: string | null;
        isModerated: boolean;
        moderationReason: string | null;
        reviewerId: string;
        revieweeId: string;
    }>;
    moderateReview(reviewId: string, user: any, body: {
        isModerated: boolean;
        moderationReason: string;
    }): Promise<{
        id: string;
        createdAt: Date;
        shipmentId: string;
        rating: number;
        comment: string | null;
        isModerated: boolean;
        moderationReason: string | null;
        reviewerId: string;
        revieweeId: string;
    }>;
}
