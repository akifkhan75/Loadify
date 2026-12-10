var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { Injectable, BadRequestException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { ImportStatus } from '@prisma/client';
let BusinessService = class BusinessService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async checkOrgAccess(orgId, accountId) {
        const membership = await this.prisma.organizationMembership.findFirst({
            where: { organizationId: orgId, accountId }
        });
        if (!membership)
            throw new ForbiddenException('Not a member of this organization');
        return membership;
    }
    async uploadShipmentsCsv(orgId, accountId, rows) {
        await this.checkOrgAccess(orgId, accountId);
        if (!Array.isArray(rows) || rows.length === 0) {
            throw new BadRequestException('Empty or invalid CSV rows');
        }
        const batch = await this.prisma.shipmentImportBatch.create({
            data: {
                orgId,
                uploadedBy: accountId,
                totalRows: rows.length,
                status: ImportStatus.PROCESSING,
            }
        });
        let successful = 0;
        let failed = 0;
        for (let i = 0; i < rows.length; i++) {
            const row = rows[i];
            let status = ImportStatus.COMPLETED;
            let errorMsg = null;
            let shipmentId = null;
            try {
                const userProfile = await this.prisma.userProfile.findUnique({ where: { accountId } });
                if (!userProfile)
                    throw new Error('UserProfile not found');
                if (!row.pickupLat || !row.pickupLng || !row.dropoffLat || !row.dropoffLng) {
                    throw new Error('Missing coordinate data');
                }
                const shipment = await this.prisma.shipment.create({
                    data: {
                        userId: userProfile.id,
                        pickupLat: parseFloat(row.pickupLat),
                        pickupLng: parseFloat(row.pickupLng),
                        dropoffLat: parseFloat(row.dropoffLat),
                        dropoffLng: parseFloat(row.dropoffLng),
                        status: 'PENDING',
                    }
                });
                shipmentId = shipment.id;
                successful++;
            }
            catch (err) {
                status = ImportStatus.FAILED;
                errorMsg = err.message;
                failed++;
            }
            await this.prisma.shipmentImportRow.create({
                data: {
                    batchId: batch.id,
                    rowIndex: i,
                    rawData: row,
                    status,
                    errorMsg,
                    shipmentId
                }
            });
        }
        const updatedBatch = await this.prisma.shipmentImportBatch.update({
            where: { id: batch.id },
            data: {
                status: failed > 0 ? ImportStatus.COMPLETED : ImportStatus.COMPLETED,
                successfulRows: successful,
                failedRows: failed
            }
        });
        return updatedBatch;
    }
    async getImportBatches(orgId, accountId) {
        await this.checkOrgAccess(orgId, accountId);
        return this.prisma.shipmentImportBatch.findMany({
            where: { orgId },
            orderBy: { createdAt: 'desc' }
        });
    }
    async createRecurringTemplate(orgId, accountId, cronExpression, payloadTemplate) {
        await this.checkOrgAccess(orgId, accountId);
        return this.prisma.recurringTemplate.create({
            data: {
                orgId,
                createdById: accountId,
                cronExpression,
                payloadTemplate
            }
        });
    }
    async getRecurringTemplates(orgId, accountId) {
        await this.checkOrgAccess(orgId, accountId);
        return this.prisma.recurringTemplate.findMany({
            where: { orgId },
            orderBy: { createdAt: 'desc' }
        });
    }
    async getOrgShipments(orgId, accountId) {
        await this.checkOrgAccess(orgId, accountId);
        const members = await this.prisma.organizationMembership.findMany({ where: { organizationId: orgId } });
        const memberAccountIds = members.map(m => m.accountId);
        const userProfiles = await this.prisma.userProfile.findMany({ where: { accountId: { in: memberAccountIds } } });
        const userProfileIds = userProfiles.map(p => p.id);
        return this.prisma.shipment.findMany({
            where: { userId: { in: userProfileIds } },
            orderBy: { createdAt: 'desc' }
        });
    }
};
BusinessService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [PrismaService])
], BusinessService);
export { BusinessService };
//# sourceMappingURL=business.service.js.map