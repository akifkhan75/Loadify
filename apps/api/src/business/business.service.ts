import { Injectable, BadRequestException, ForbiddenException, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { ImportStatus, PaymentStatus, ShipmentStatus } from '@prisma/client';
import { LIVE_TRACKING_STATUSES } from '../tracking/tracking.service.js';
import { stripShipmentSecrets } from '../common/security/shipment-secrets.js';
import { parseLeadHours, parseShipmentRow, RowError } from './shipment-row.js';
import { validateSchedule } from './recurring-schedule.js';
import { permissionsForOrgRole, Permissions } from '../common/permissions/permissions.js';

const FINISHED_STATUSES: ShipmentStatus[] = [ShipmentStatus.DELIVERED, ShipmentStatus.CANCELLED, ShipmentStatus.FAILED];
const SPEND_STATUSES: PaymentStatus[] = [
  PaymentStatus.CAPTURED,
  PaymentStatus.CASH_COLLECTED,
  PaymentStatus.RECONCILED,
  PaymentStatus.SETTLED,
];
const DASHBOARD_LIST_LIMIT = 10;
const RECENT_LIMIT = 5;

const MAX_REPORTED_FAILURES = 50;
const MAX_ACTIVE_TEMPLATES = 50;
const ORG_SHIPMENT_LIMIT = 200;

export function toShipmentRow(s: any) {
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
}

@Injectable()
export class BusinessService {
  private readonly logger = new Logger(BusinessService.name);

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
    const failures: { rowIndex: number; message: string }[] = [];

    const userProfile = await this.prisma.userProfile.findUnique({ where: { accountId } });

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      let status: ImportStatus = ImportStatus.COMPLETED;
      let errorMsg: string | null = null;
      let shipmentId: string | null = null;

      try {
        if (!userProfile) throw new RowError('UserProfile not found');
        const data = parseShipmentRow(row);
        const shipment = await this.prisma.shipment.create({
          data: { userId: userProfile.id, status: 'PENDING', ...data },
        });
        shipmentId = shipment.id;
        successful++;
      } catch (err: any) {
        status = ImportStatus.FAILED;
        // Only our own validation messages are shown; anything else (e.g. a database error) stays server-side.
        errorMsg = err instanceof RowError ? err.message : 'Could not create this shipment';
        if (!(err instanceof RowError)) this.logger.error(`Import row ${i} failed: ${err?.message}`);
        failed++;
        if (failures.length < MAX_REPORTED_FAILURES) failures.push({ rowIndex: i, message: errorMsg });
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
        // The enum has no PARTIAL: FAILED only when no shipment was created at all (counts carry the detail).
        status: successful === 0 ? ImportStatus.FAILED : ImportStatus.COMPLETED,
        successfulRows: successful,
        failedRows: failed
      }
    });

    return { ...updatedBatch, failures };
  }

  async getImportBatches(orgId: string, accountId: string) {
    await this.checkOrgAccess(orgId, accountId);
    return this.prisma.shipmentImportBatch.findMany({
      where: { orgId },
      orderBy: { createdAt: 'desc' }
    });
  }

  /**
   * Creates a schedule that drafts a shipment on each occurrence. Everything is validated now so that a bad
   * template is refused here rather than failing silently later: the schedule (5-field cron in a real IANA zone,
   * not more often than hourly), and the payload (same rules as a CSV import row, plus `leadHours`).
   * Requires an org role that may import shipments (owner, admin, dispatcher).
   */
  async createRecurringTemplate(orgId: string, accountId: string, cronExpression: string, payloadTemplate: any, timezone?: string) {
    const membership = await this.checkOrgAccess(orgId, accountId);
    if (!permissionsForOrgRole(membership.role).includes(Permissions.ORG_IMPORT)) {
      throw new ForbiddenException('Your role cannot schedule recurring shipments');
    }
    if ((await this.prisma.recurringTemplate.count({ where: { orgId, isActive: true } })) >= MAX_ACTIVE_TEMPLATES) {
      throw new BadRequestException(`An organization can have at most ${MAX_ACTIVE_TEMPLATES} active recurring schedules`);
    }

    let zone = timezone;
    if (!zone) {
      const country = await this.prisma.countryConfig.findFirst({ where: { isActive: true } });
      if (!country) throw new BadRequestException('Choose a time zone for this schedule');
      zone = country.timezone;
    }

    let nextRunAt: Date;
    try {
      nextRunAt = validateSchedule(cronExpression, zone);
      parseShipmentRow(payloadTemplate);
      parseLeadHours(payloadTemplate);
    } catch (err: any) {
      throw new BadRequestException(err instanceof RowError || /cron|Schedules|time zone|expression/i.test(err?.message ?? '') ? err.message : 'Invalid schedule');
    }

    // Keep only the fields the executor understands (never store arbitrary client JSON).
    const p = payloadTemplate as Record<string, unknown>;
    const clean = Object.fromEntries(
      ['pickupLat', 'pickupLng', 'dropoffLat', 'dropoffLng', 'pickupAddress', 'dropoffAddress', 'cargoWeightKg', 'cargoDescription', 'leadHours']
        .filter((k) => p[k] !== undefined && p[k] !== null)
        .map((k) => [k, p[k]]),
    );
    return this.prisma.recurringTemplate.create({
      data: { orgId, createdById: accountId, cronExpression: cronExpression.trim(), timezone: zone, payloadTemplate: clean as object, nextRunAt },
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

    const toRow = toShipmentRow;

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

    // Only the fields the portal shows: fare, cargo, driver's name. Never handover codes or driver contact details.
    const shipments = await this.prisma.shipment.findMany({
      where: { userId: { in: userProfileIds } },
      orderBy: { createdAt: 'desc' },
      take: ORG_SHIPMENT_LIMIT,
      include: {
        driver: { select: { account: { select: { firstName: true, lastName: true } } } },
        quote: { select: { amount: true, currency: true } },
        payment: { select: { amount: true, currency: true } },
        cargoProfile: { select: { cargoType: true, weight: true } },
      },
    });
    return shipments.map(toShipmentRow);
  }
}
