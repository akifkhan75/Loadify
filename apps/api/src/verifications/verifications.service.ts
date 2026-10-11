import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { DocumentType, VerificationStatus } from '@prisma/client';

@Injectable()
export class VerificationsService {
  constructor(private prisma: PrismaService) {}

  async submitDocument(userId: string, documentType: DocumentType, fileUrl: string) {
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
