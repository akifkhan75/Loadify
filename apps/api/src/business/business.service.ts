import { Injectable, BadRequestException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { ImportStatus } from '@prisma/client';

@Injectable()
export class BusinessService {
  constructor(private prisma: PrismaService) {}

  async checkOrgAccess(orgId: string, accountId: string) {
    const membership = await this.prisma.organizationMembership.findFirst({
      where: { organizationId: orgId, accountId }
    });
    if (!membership) throw new ForbiddenException('Not a member of this organization');
    return membership;
  }

  async uploadShipmentsCsv(orgId: string, accountId: string, rows: any[]) {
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
      let status: ImportStatus = ImportStatus.COMPLETED;
      let errorMsg = null;
      let shipmentId = null;

      try {
        const userProfile = await this.prisma.userProfile.findUnique({ where: { accountId } });
        if (!userProfile) throw new Error('UserProfile not found');

        if (!row.pickupLat || !row.pickupLng || !row.dropoffLat || !row.dropoffLng) {
          throw new Error('Missing coordinate data');
        }

        const pickupLat = parseFloat(row.pickupLat);
        const pickupLng = parseFloat(row.pickupLng);
        const dropoffLat = parseFloat(row.dropoffLat);
        const dropoffLng = parseFloat(row.dropoffLng);
        const validLat = (v: number) => Number.isFinite(v) && v >= -90 && v <= 90;
        const validLng = (v: number) => Number.isFinite(v) && v >= -180 && v <= 180;
        if (!validLat(pickupLat) || !validLat(dropoffLat) || !validLng(pickupLng) || !validLng(dropoffLng)) {
          throw new Error('Invalid coordinate data');
        }

        const shipment = await this.prisma.shipment.create({
          data: {
            userId: userProfile.id,
            pickupLat,
            pickupLng,
            dropoffLat,
            dropoffLng,
            status: 'PENDING',
          }
        });
        shipmentId = shipment.id;
        successful++;
      } catch (err: any) {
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
        status: failed > 0 ? ImportStatus.COMPLETED : ImportStatus.COMPLETED, // could be partially failed
        successfulRows: successful,
        failedRows: failed
      }
    });

    return updatedBatch;
  }

  async getImportBatches(orgId: string, accountId: string) {
    await this.checkOrgAccess(orgId, accountId);
    return this.prisma.shipmentImportBatch.findMany({
      where: { orgId },
      orderBy: { createdAt: 'desc' }
    });
  }

  async createRecurringTemplate(orgId: string, accountId: string, cronExpression: string, payloadTemplate: any) {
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

  async getRecurringTemplates(orgId: string, accountId: string) {
    await this.checkOrgAccess(orgId, accountId);
    return this.prisma.recurringTemplate.findMany({
      where: { orgId },
      orderBy: { createdAt: 'desc' }
    });
  }

  async getOrgShipments(orgId: string, accountId: string) {
    await this.checkOrgAccess(orgId, accountId);
    
    // We get shipments that belong to users in this organization. 
    // Usually there's an `orgId` on shipment. For simplicity, we get shipments created by any org member.
    const members = await this.prisma.organizationMembership.findMany({ where: { organizationId: orgId } });
    const memberAccountIds = members.map(m => m.accountId);
    
    const userProfiles = await this.prisma.userProfile.findMany({ where: { accountId: { in: memberAccountIds } } });
    const userProfileIds = userProfiles.map(p => p.id);

    return this.prisma.shipment.findMany({
      where: { userId: { in: userProfileIds } },
      orderBy: { createdAt: 'desc' }
    });
  }
}
