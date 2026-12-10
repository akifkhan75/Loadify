var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { Injectable, NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { SupportCaseStatus, Role, ShipmentStatus } from '@prisma/client';
let SupportService = class SupportService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async createCase(accountId, data) {
        if (data.shipmentId) {
            const shipment = await this.prisma.shipment.findUnique({ where: { id: data.shipmentId } });
            if (!shipment)
                throw new NotFoundException('Shipment not found');
        }
        return this.prisma.supportCase.create({
            data: {
                accountId,
                ...data,
            }
        });
    }
    async updateCase(accountId, role, caseId, data) {
        if (role !== Role.ADMIN) {
            throw new ForbiddenException('Only admins can update support cases');
        }
        const supportCase = await this.prisma.supportCase.findUnique({ where: { id: caseId } });
        if (!supportCase)
            throw new NotFoundException('Case not found');
        const updateData = { ...data };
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
    async getCases(accountId, role) {
        if (role === Role.ADMIN) {
            return this.prisma.supportCase.findMany({ orderBy: { createdAt: 'desc' } });
        }
        return this.prisma.supportCase.findMany({
            where: { accountId },
            orderBy: { createdAt: 'desc' }
        });
    }
    async createReview(reviewerId, data) {
        const shipment = await this.prisma.shipment.findUnique({ where: { id: data.shipmentId }, include: { user: true, driver: true } });
        if (!shipment)
            throw new NotFoundException('Shipment not found');
        if (shipment.status !== ShipmentStatus.DELIVERED) {
            throw new BadRequestException('Can only review completed/delivered shipments');
        }
        const validParticipants = [shipment.user.accountId, shipment.driver?.accountId];
        if (!validParticipants.includes(reviewerId) || !validParticipants.includes(data.revieweeId)) {
            throw new ForbiddenException('Reviewer or reviewee is not part of this shipment');
        }
        if (data.rating < 1 || data.rating > 5)
            throw new BadRequestException('Rating must be between 1 and 5');
        return this.prisma.review.create({
            data: {
                reviewerId,
                ...data
            }
        });
    }
    async moderateReview(adminId, role, reviewId, data) {
        if (role !== Role.ADMIN)
            throw new ForbiddenException('Only admins can moderate reviews');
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
};
SupportService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [PrismaService])
], SupportService);
export { SupportService };
//# sourceMappingURL=support.service.js.map