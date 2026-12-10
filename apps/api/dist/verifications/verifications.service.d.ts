import { PrismaService } from '../prisma/prisma.service.js';
import { DocumentType, VerificationStatus } from '@prisma/client';
export declare class VerificationsService {
    private prisma;
    constructor(prisma: PrismaService);
    submitDocument(userId: string, documentType: DocumentType, fileUrl: string): Promise<{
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
    getMyDocuments(userId: string): Promise<{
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
    reviewDocument(adminId: string, documentId: string, status: VerificationStatus, reason?: string): Promise<{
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
