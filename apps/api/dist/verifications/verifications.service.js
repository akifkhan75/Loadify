var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { VerificationStatus } from '@prisma/client';
let VerificationsService = class VerificationsService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async submitDocument(userId, documentType, fileUrl) {
        if (!fileUrl || typeof fileUrl !== 'string') {
            throw new BadRequestException('File URL is required');
        }
        const trimmed = fileUrl.trim();
        const isHttp = /^https?:\/\/[a-zA-Z0-9-._~:/?#[\]@!$&'()*+,;=]+$/i.test(trimmed);
        const isDataUri = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed);
        const isStoragePath = /^\/(uploads|storage|documents)\/[a-zA-Z0-9_\-./]+$/i.test(trimmed);
        if (!isHttp && !isDataUri && !isStoragePath) {
            throw new BadRequestException('Invalid document file URL or scheme');
        }
        return this.prisma.verificationDocument.create({
            data: {
                accountId: userId,
                documentType,
                fileUrl: trimmed,
                status: VerificationStatus.PENDING,
            },
        });
    }
    async getMyDocuments(userId) {
        return this.prisma.verificationDocument.findMany({
            where: { accountId: userId },
            orderBy: { uploadedAt: 'desc' },
        });
    }
    async reviewDocument(adminId, documentId, status, reason) {
        const doc = await this.prisma.verificationDocument.findUnique({ where: { id: documentId } });
        if (!doc)
            throw new NotFoundException('Document not found');
        const updated = await this.prisma.verificationDocument.update({
            where: { id: documentId },
            data: {
                status,
                rejectionReason: reason,
                reviewedAt: new Date(),
                reviewedById: adminId,
            },
        });
        await this.prisma.auditLog.create({
            data: {
                actorId: adminId,
                action: 'REVIEW_DOCUMENT',
                entityId: documentId,
                entityType: 'VerificationDocument',
                details: { status, reason },
            },
        });
        return updated;
    }
};
VerificationsService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [PrismaService])
], VerificationsService);
export { VerificationsService };
//# sourceMappingURL=verifications.service.js.map