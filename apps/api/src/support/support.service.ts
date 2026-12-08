import { Injectable, NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { SupportCaseType, SupportCaseStatus, Role, ShipmentStatus } from '@prisma/client';
import { assertStoredFileUrl } from '../common/security/url-safety.js';

@Injectable()
export class SupportService {
  constructor(private prisma: PrismaService) {}

  async createCase(accountId: string, data: { shipmentId?: string; type: SupportCaseType; subject: string; description: string; evidenceUrl?: string }) {
    if (data.shipmentId) {
      const shipment = await this.prisma.shipment.findUnique({ where: { id: data.shipmentId } });
      if (!shipment) throw new NotFoundException('Shipment not found');
    }

    const evidenceUrl = data.evidenceUrl ? assertStoredFileUrl(data.evidenceUrl) : undefined;

    return this.prisma.supportCase.create({
      data: {
        accountId,
        ...data,
        evidenceUrl,
      }
    });
  }

  async updateCase(accountId: string, role: Role, caseId: string, data: { status?: SupportCaseStatus; resolution?: string }) {
    if (role !== Role.ADMIN) {
      throw new ForbiddenException('Only admins can update support cases');
    }

    const supportCase = await this.prisma.supportCase.findUnique({ where: { id: caseId } });
    if (!supportCase) throw new NotFoundException('Case not found');

    const updateData: any = { ...data };
    if (data.status === SupportCaseStatus.RESOLVED || data.status === SupportCaseStatus.CLOSED) {
      if (!data.resolution && !supportCase.resolution) {
        throw new BadRequestException('A resolution reason is required to close a case');
      }
      updateData.resolvedAt = new Date();
    }

    await this.prisma.auditLog.create({
      data: {
        actorId: accountId,
        action: 'UPDATE_SUPPORT_CASE',
        entityId: caseId,
        entityType: 'SupportCase',
        details: { previousStatus: supportCase.status, newStatus: data.status }
      }
    });

    return this.prisma.supportCase.update({
      where: { id: caseId },
      data: updateData
    });
  }

  async getCases(accountId: string, role: Role) {
    if (role === Role.ADMIN) {
      return this.prisma.supportCase.findMany({ orderBy: { createdAt: 'desc' } });
    }
    return this.prisma.supportCase.findMany({
      where: { accountId },
      orderBy: { createdAt: 'desc' }
    });
  }

  async createReview(reviewerId: string, data: { shipmentId: string; revieweeId: string; rating: number; comment?: string }) {
    const shipment = await this.prisma.shipment.findUnique({ where: { id: data.shipmentId }, include: { user: true, driver: true } });
    if (!shipment) throw new NotFoundException('Shipment not found');

    if (shipment.status !== ShipmentStatus.DELIVERED) {
      throw new BadRequestException('Can only review completed/delivered shipments');
    }

    const validParticipants = [shipment.user.accountId, shipment.driver?.accountId];
    if (!validParticipants.includes(reviewerId) || !validParticipants.includes(data.revieweeId)) {
      throw new ForbiddenException('Reviewer or reviewee is not part of this shipment');
    }

    if (reviewerId === data.revieweeId) throw new BadRequestException('Cannot review yourself');

    if (data.rating < 1 || data.rating > 5) throw new BadRequestException('Rating must be between 1 and 5');

    return this.prisma.review.create({
      data: {
        reviewerId,
        ...data
      }
    });
  }

  async moderateReview(adminId: string, role: Role, reviewId: string, data: { isModerated: boolean; moderationReason: string }) {
    if (role !== Role.ADMIN) throw new ForbiddenException('Only admins can moderate reviews');
    
    if (data.isModerated && !data.moderationReason) {
      throw new BadRequestException('Moderation reason required');
    }

    const updated = await this.prisma.review.update({
      where: { id: reviewId },
      data
    });

    await this.prisma.auditLog.create({
      data: {
        actorId: adminId,
        action: 'MODERATE_REVIEW',
        entityId: reviewId,
        entityType: 'Review',
        details: { reason: data.moderationReason }
      }
    });

    return updated;
  }
}
