import { Injectable, BadRequestException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { ImportStatus, PaymentStatus, ShipmentStatus } from '@prisma/client';
import { LIVE_TRACKING_STATUSES } from '../tracking/tracking.service.js';
import { stripShipmentSecrets } from '../common/security/shipment-secrets.js';

const FINISHED_STATUSES: ShipmentStatus[] = [ShipmentStatus.DELIVERED, ShipmentStatus.CANCELLED, ShipmentStatus.FAILED];
const SPEND_STATUSES: PaymentStatus[] = [
  PaymentStatus.CAPTURED,
  PaymentStatus.CASH_COLLECTED,
  PaymentStatus.RECONCILED,
  PaymentStatus.SETTLED,
];
const DASHBOARD_LIST_LIMIT = 10;
const RECENT_LIMIT = 5;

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

  /**
   * Operational summary for the organization's portal dashboard. Only shipments created by org
   * members are included. Never exposes OTPs, driver phone numbers or other secrets.
   * Money is integer minor units per currency; "this month" is calendar-month UTC.
   */
  async getDashboard(orgId: string, accountId: string) {
    await this.checkOrgAccess(orgId, accountId);

    const members = await this.prisma.organizationMembership.findMany({ where: { organizationId: orgId } });
    const profiles = await this.prisma.userProfile.findMany({
      where: { accountId: { in: members.map((m) => m.accountId) } },
      select: { id: true },
    });
    const userIds = profiles.map((p) => p.id);
    const scope = { userId: { in: userIds } };

    const now = new Date();
    const periodStartUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const last30Days = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    const include = {
      driver: { select: { account: { select: { firstName: true, lastName: true } } } },
      quote: { select: { amount: true, currency: true } },
      payment: { select: { amount: true, currency: true } },
      cargoProfile: { select: { cargoType: true, weight: true } },
    } as const;

    const [activeRows, recentRows, activeCount, scheduled, nextScheduled, delivered, spend] = await Promise.all([
      this.prisma.shipment.findMany({
        where: { ...scope, status: { in: LIVE_TRACKING_STATUSES as ShipmentStatus[] } },
        orderBy: { updatedAt: 'desc' },
        take: DASHBOARD_LIST_LIMIT,
        include,
      }),
      this.prisma.shipment.findMany({
        where: { ...scope, status: { in: FINISHED_STATUSES } },
        orderBy: { updatedAt: 'desc' },
        take: RECENT_LIMIT,
        include,
      }),
      this.prisma.shipment.count({ where: { ...scope, status: { in: LIVE_TRACKING_STATUSES as ShipmentStatus[] } } }),
      this.prisma.shipment.count({
        where: { ...scope, status: { in: [ShipmentStatus.PENDING, ShipmentStatus.ACCEPTED] }, pickupTime: { gt: now } },
      }),
      this.prisma.shipment.findFirst({
        where: { ...scope, status: { in: [ShipmentStatus.PENDING, ShipmentStatus.ACCEPTED] }, pickupTime: { gt: now } },
        orderBy: { pickupTime: 'asc' },
        select: { pickupTime: true },
      }),
      this.prisma.shipment.count({ where: { ...scope, status: ShipmentStatus.DELIVERED, updatedAt: { gte: last30Days } } }),
      this.prisma.payment.groupBy({
        by: ['currency'],
        where: { shipment: scope, status: { in: SPEND_STATUSES }, createdAt: { gte: periodStartUtc } },
        _sum: { amount: true },
      }),
    ]);

    const toRow = (s: any) => {
      const money = s.payment ?? s.quote ?? null;
      const person = s.driver?.account;
      const driverName = person ? [person.firstName, person.lastName].filter(Boolean).join(' ') || null : null;
      return {
        id: s.id,
        status: s.status,
        pickupAddress: s.pickupAddress ?? null,
        dropoffAddress: s.dropoffAddress ?? null,
        pickupLat: s.pickupLat ?? null,
        pickupLng: s.pickupLng ?? null,
        dropoffLat: s.dropoffLat ?? null,
        dropoffLng: s.dropoffLng ?? null,
        pickupTime: s.pickupTime ?? null,
        updatedAt: s.updatedAt,
        driverName,
        fare: money ? { amountMinor: money.amount, currency: money.currency } : null,
        cargo: s.cargoProfile ? { type: s.cargoProfile.cargoType, weightKg: s.cargoProfile.weight } : null,
      };
    };

    return {
      generatedAt: now,
      periodStartUtc,
      counts: { active: activeCount, scheduled, deliveredLast30Days: delivered },
      nextScheduledPickup: nextScheduled?.pickupTime ?? null,
      spendThisMonth: spend.map((g) => ({ currency: g.currency, amountMinor: g._sum.amount ?? 0 })),
      activeShipments: activeRows.map(toRow),
      recentShipments: recentRows.map(toRow),
    };
  }

  async getOrgShipments(orgId: string, accountId: string) {
    await this.checkOrgAccess(orgId, accountId);
    
    // We get shipments that belong to users in this organization. 
    // Usually there's an `orgId` on shipment. For simplicity, we get shipments created by any org member.
    const members = await this.prisma.organizationMembership.findMany({ where: { organizationId: orgId } });
    const memberAccountIds = members.map(m => m.accountId);
    
    const userProfiles = await this.prisma.userProfile.findMany({ where: { accountId: { in: memberAccountIds } } });
    const userProfileIds = userProfiles.map(p => p.id);

    const shipments = await this.prisma.shipment.findMany({
      where: { userId: { in: userProfileIds } },
      orderBy: { createdAt: 'desc' }
    });
    // Handover codes belong to the shipment owner only, not to every organization member.
    return shipments.map((s) => stripShipmentSecrets(s));
  }
}
