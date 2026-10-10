import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { DocumentType, VerificationStatus } from '@prisma/client';

@Injectable()
export class VerificationsService {
  constructor(private prisma: PrismaService) {}

  async submitDocument(userId: string, documentType: DocumentType, fileUrl: string) {
    return this.prisma.verificationDocument.create({
      data: {
        accountId: userId,
        documentType,
        fileUrl,
        status: VerificationStatus.PENDING,
      },
    });
  }

  async getMyDocuments(userId: string) {
    return this.prisma.verificationDocument.findMany({
      where: { accountId: userId },
      orderBy: { uploadedAt: 'desc' },
    });
  }

  async reviewDocument(adminId: string, documentId: string, status: VerificationStatus, reason?: string) {
    const doc = await this.prisma.verificationDocument.findUnique({ where: { id: documentId } });
    if (!doc) throw new NotFoundException('Document not found');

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
}
