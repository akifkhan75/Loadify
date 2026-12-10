import { VerificationsService } from './verifications.service.js';
import { DocumentType, VerificationStatus } from '@prisma/client';
export declare class VerificationsController {
    private readonly verificationsService;
    constructor(verificationsService: VerificationsService);
    submitDocument(user: any, body: {
        documentType: DocumentType;
        fileUrl: string;
    }): Promise<{
        id: string;
        accountId: string | null;
        expiresAt: Date | null;
        status: import("@prisma/client").$Enums.VerificationStatus;
        documentType: import("@prisma/client").$Enums.DocumentType;
        fileUrl: string;
        rejectionReason: string | null;
        uploadedAt: Date;
        reviewedAt: Date | null;
        reviewedById: string | null;
    }>;
    getMyDocuments(user: any): Promise<{
        id: string;
        accountId: string | null;
        expiresAt: Date | null;
        status: import("@prisma/client").$Enums.VerificationStatus;
        documentType: import("@prisma/client").$Enums.DocumentType;
        fileUrl: string;
        rejectionReason: string | null;
        uploadedAt: Date;
        reviewedAt: Date | null;
        reviewedById: string | null;
    }[]>;
    reviewDocument(admin: any, id: string, body: {
        status: VerificationStatus;
        reason?: string;
    }): Promise<{
        id: string;
        accountId: string | null;
        expiresAt: Date | null;
        status: import("@prisma/client").$Enums.VerificationStatus;
        documentType: import("@prisma/client").$Enums.DocumentType;
        fileUrl: string;
        rejectionReason: string | null;
        uploadedAt: Date;
        reviewedAt: Date | null;
        reviewedById: string | null;
    }>;
}
