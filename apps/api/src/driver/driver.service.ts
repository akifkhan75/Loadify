import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { OfferStatus, ShipmentStatus, VerificationStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { LIVE_TRACKING_STATUSES } from '../tracking/tracking.service.js';

const FINISHED: ShipmentStatus[] = [ShipmentStatus.DELIVERED, ShipmentStatus.CANCELLED, ShipmentStatus.FAILED];
const RECENT_LIMIT = 10;

@Injectable()
export class DriverService {
  constructor(private prisma: PrismaService) {}

  async getDashboard(driverId: string) {
    const driver = await this.prisma.driverProfile.findUnique({
      where: { accountId: driverId },
      include: { driverOffers: true }
    });
    return {
      isOnline: driver?.isOnline || false,
      verificationStatus: driver?.verificationStatus ?? null,
      requests: driver?.driverOffers || [],
    };
  }

  /** Drivers only receive offers while online, and only approved drivers may go online. */
  async setOnline(accountId: string, isOnline: boolean) {
    const driver = await this.prisma.driverProfile.findUnique({ where: { accountId } });
    if (!driver) throw new NotFoundException('Driver profile not found');
    if (isOnline && driver.verificationStatus !== VerificationStatus.APPROVED) {
      throw new ForbiddenException('Your account must be approved before you can go online');
    }
    await this.prisma.driverProfile.update({ where: { id: driver.id }, data: { isOnline } });
    return { isOnline };
  }

  /**
   * The driver's assigned shipments: active ones (in the live window) plus the most recent finished ones.
   * Never includes handover codes (the customer hands them over in person) or the customer's contact details.
   */
  async listMyJobs(accountId: string) {
    const driver = await this.prisma.driverProfile.findUnique({ where: { accountId } });
    if (!driver) return { active: [], recent: [] };

    const include = {
      user: { select: { account: { select: { firstName: true } } } },
      quote: { select: { amount: true, currency: true } },
      payment: { select: { amount: true, currency: true, method: true, status: true } },
      cargoProfile: { select: { cargoType: true, weight: true, description: true } },
      proofOfPickup: { select: { id: true } },
      proofOfDelivery: { select: { id: true } },
      chat: { select: { id: true } },
    } as const;

    const [active, recent] = await Promise.all([
      this.prisma.shipment.findMany({
        where: { driverId: driver.id, status: { in: LIVE_TRACKING_STATUSES as ShipmentStatus[] } },
        orderBy: { updatedAt: 'desc' },
        include,
      }),
      this.prisma.shipment.findMany({
        where: { driverId: driver.id, status: { in: FINISHED } },
        orderBy: { updatedAt: 'desc' },
        take: RECENT_LIMIT,
        include,
      }),
    ]);

    const toJob = (s: any) => {
      const money = s.payment ?? s.quote ?? null;
      return {
        id: s.id,
        status: s.status,
        updatedAt: s.updatedAt,
        pickupAddress: s.pickupAddress ?? null,
        dropoffAddress: s.dropoffAddress ?? null,
        pickupLat: s.pickupLat ?? null,
        pickupLng: s.pickupLng ?? null,
        dropoffLat: s.dropoffLat ?? null,
        dropoffLng: s.dropoffLng ?? null,
        pickupTime: s.pickupTime ?? null,
        customerFirstName: s.user?.account?.firstName ?? null,
        fare: money ? { amountMinor: money.amount, currency: money.currency } : null,
        payment: s.payment ? { method: s.payment.method, status: s.payment.status } : null,
        cargo: s.cargoProfile ? { type: s.cargoProfile.cargoType, weightKg: s.cargoProfile.weight, description: s.cargoProfile.description ?? null } : null,
        chatId: s.chat?.id ?? null,
        pickupProofSubmitted: !!s.proofOfPickup,
        deliveryProofSubmitted: !!s.proofOfDelivery,
      };
    };

    return { active: active.map(toJob), recent: recent.map(toJob) };
  }

  /** Offers this driver can still act on (pending or countered). */
  async listOpenOffers(accountId: string) {
    const driver = await this.prisma.driverProfile.findUnique({ where: { accountId } });
    if (!driver) return [];
    const offers = await this.prisma.offer.findMany({
      where: { driverId: driver.id, status: { in: [OfferStatus.PENDING, OfferStatus.COUNTERED] } },
      orderBy: { createdAt: 'desc' },
      include: {
        versions: { orderBy: { createdAt: 'desc' }, take: 1 },
        shipment: { select: { pickupAddress: true, dropoffAddress: true, pickupLat: true, pickupLng: true, dropoffLat: true, dropoffLng: true, pickupTime: true, cargoProfile: { select: { cargoType: true, weight: true } } } },
      },
    });
    const now = new Date();
    return offers
      .filter((o) => !o.versions[0] || o.versions[0].expiresAt > now)
      .map((o) => ({
        id: o.id,
        status: o.status,
        createdAt: o.createdAt,
        pickupAddress: o.shipment.pickupAddress ?? null,
        dropoffAddress: o.shipment.dropoffAddress ?? null,
        pickupLat: o.shipment.pickupLat ?? null,
        pickupLng: o.shipment.pickupLng ?? null,
        dropoffLat: o.shipment.dropoffLat ?? null,
        dropoffLng: o.shipment.dropoffLng ?? null,
        pickupTime: o.shipment.pickupTime ?? null,
        cargo: o.shipment.cargoProfile ? { type: o.shipment.cargoProfile.cargoType, weightKg: o.shipment.cargoProfile.weight } : null,
        terms: o.versions[0]
          ? {
              amountMinor: o.versions[0].amount,
              currency: o.versions[0].currency,
              proposedBy: o.versions[0].proposedBy,
              proposedSchedule: o.versions[0].proposedSchedule ?? null,
              expiresAt: o.versions[0].expiresAt,
            }
          : null,
      }));
  }
}
