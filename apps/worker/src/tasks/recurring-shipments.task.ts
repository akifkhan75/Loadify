import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service.js';
import { withAdvisoryLock } from '../common/advisory-lock.js';
import { nextRunAfter } from '../recurring/schedule.js';
import { parseLeadHours, parseShipmentRow, RowError } from '../recurring/shipment-row.js';

/** Org roles allowed to schedule shipments (mirrors the API's `org.import` permission). */
const SCHEDULING_ROLES = ['OWNER', 'ADMIN', 'DISPATCHER'];
/** An occurrence found more than this late (worker was down) is recorded as skipped, not run in a burst. */
export const MAX_LATE_MS = 6 * 60 * 60 * 1000;
const BATCH = 50;

@Injectable()
export class RecurringShipmentsTask {
  private readonly logger = new Logger(RecurringShipmentsTask.name);

  constructor(private readonly prisma: PrismaService) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async handleDueTemplates(): Promise<{ created: number; skipped: number; failed: number }> {
    const locked = await withAdvisoryLock(this.prisma, 'recurring-shipments', () => this.run(new Date()));
    return locked.ran ? locked.value : { created: 0, skipped: 0, failed: 0 };
  }

  async run(now: Date) {
    const totals = { created: 0, skipped: 0, failed: 0 };
    try {
      const due = await this.prisma.recurringTemplate.findMany({
        where: { isActive: true, nextRunAt: { lte: now } },
        orderBy: { nextRunAt: 'asc' },
        take: BATCH,
      });
      for (const template of due) {
        try {
          const outcome = await this.runOne(template, now);
          totals[outcome]++;
        } catch (err) {
          totals.failed++;
          this.logger.error(`Recurring template ${template.id} failed: ${(err as Error).message}`);
        }
      }
    } catch (err) {
      this.logger.error(`Recurring run error: ${(err as Error).message}`);
    }
    return totals;
  }

  /**
   * One occurrence, atomically: the run row, the draft shipment and the template's next run time commit together.
   * The unique (templateId, scheduledFor) key means a retry or a second worker replica cannot create it twice.
   */
  private async runOne(template: any, now: Date): Promise<'created' | 'skipped' | 'failed'> {
    const scheduledFor: Date = template.nextRunAt;
    const next = nextRunAfter(template.cronExpression, template.timezone, now);

    return this.prisma.$transaction(async (tx) => {
      const record = async (status: string, reason: string | null, shipmentId: string | null, deactivate = false) => {
        await tx.recurringRun.create({ data: { templateId: template.id, scheduledFor, status, reason, shipmentId } });
        await tx.recurringTemplate.update({
          where: { id: template.id },
          data: { nextRunAt: deactivate ? null : next, lastRunAt: now, ...(deactivate ? { isActive: false } : {}) },
        });
      };

      if (await tx.recurringRun.findUnique({ where: { templateId_scheduledFor: { templateId: template.id, scheduledFor } } })) {
        // Already handled by an earlier attempt: just move the schedule on.
        await tx.recurringTemplate.update({ where: { id: template.id }, data: { nextRunAt: next } });
        return 'skipped';
      }

      if (now.getTime() - scheduledFor.getTime() > MAX_LATE_MS) {
        await record('SKIPPED', 'missed_window', null);
        return 'skipped';
      }

      // Authority is re-checked at run time: the creator may have left the organization or lost their role.
      const membership = await tx.organizationMembership.findFirst({ where: { organizationId: template.orgId, accountId: template.createdById } });
      const profile = await tx.userProfile.findUnique({ where: { accountId: template.createdById } });
      if (!membership || !SCHEDULING_ROLES.includes(membership.role) || !profile) {
        await record('SKIPPED', 'creator_not_authorized', null, true);
        return 'skipped';
      }

      let fields;
      let leadHours: number;
      try {
        fields = parseShipmentRow(template.payloadTemplate);
        leadHours = parseLeadHours(template.payloadTemplate);
      } catch (err) {
        await record('FAILED', err instanceof RowError ? err.message : 'invalid_payload', null, true);
        return 'failed';
      }

      const shipment = await tx.shipment.create({
        data: {
          userId: profile.id,
          status: 'PENDING',
          pickupTime: new Date(scheduledFor.getTime() + leadHours * 3_600_000),
          ...fields,
        },
      });
      await record('CREATED', null, shipment.id);
      await tx.notification.create({
        data: {
          userId: template.createdById,
          title: 'Scheduled shipment ready',
          body: 'A scheduled shipment was drafted. Review it and request quotes to send it to drivers.',
          data: { shipmentId: shipment.id, templateId: template.id },
        },
      });
      return 'created';
    });
  }
}
