import { PrismaService } from '../prisma/prisma.service.js';
import { SupportCaseType, SupportCaseStatus, Role } from '@prisma/client';
export declare class SupportService {
    private prisma;
    constructor(prisma: PrismaService);
    createCase(accountId: string, data: {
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
    updateCase(accountId: string, role: Role, caseId: string, data: {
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
    getCases(accountId: string, role: Role): Promise<{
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
    createReview(reviewerId: string, data: {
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
    moderateReview(adminId: string, role: Role, reviewId: string, data: {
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
