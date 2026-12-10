import { Injectable, ForbiddenException, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { assertStoredFileUrl } from '../common/security/url-safety.js';
import { timingSafeEqual } from 'node:crypto';
import { decryptHandoverCode, type HandoverField } from '../common/security/shipment-secrets.js';

/** Statuses during which live location may be captured and shown. */
export const LIVE_TRACKING_STATUSES: readonly string[] = ['ACCEPTED', 'DISPATCHED', 'ARRIVED', 'LOADING', 'IN_TRANSIT'];

/** Incorrect handover-code guesses allowed per shipment before support must intervene. */
export const MAX_HANDOVER_ATTEMPTS = 5;

const codesMatch = (expected: string, provided: unknown): boolean => {
  if (typeof provided !== 'string' || provided.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(expected), Buffer.from(provided));
};

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

@Injectable()
export class TrackingService {
  constructor(private prisma: PrismaService) {}

  async saveLocation(driverId: string, shipmentId: string, location: any) {
    if (
      !location ||
      !isNum(location.lat) || location.lat < -90 || location.lat > 90 ||
      !isNum(location.lng) || location.lng < -180 || location.lng > 180
    ) {
      return null;
    }

    const driver = await this.prisma.driverProfile.findUnique({ where: { accountId: driverId } });
    if (!driver) return null;

    const shipment = await this.prisma.shipment.findUnique({ where: { id: shipmentId } });
    if (!shipment || shipment.driverId !== driver.id) return null;
    if (!LIVE_TRACKING_STATUSES.includes(shipment.status)) return null;

    return this.prisma.locationEvent.create({
      data: {
        shipmentId,
        driverId: driver.id,
        lat: location.lat,
        lng: location.lng,
        heading: isNum(location.heading) ? location.heading : undefined,
        speed: isNum(location.speed) ? location.speed : undefined,
        accuracy: isNum(location.accuracy) ? location.accuracy : undefined,
      }
    });
  }

  async getLatestLocation(userId: string, shipmentId: string) {
    const shipment = await this.prisma.shipment.findUnique({
      where: { id: shipmentId },
      include: { user: true, driver: true }
    });

    if (!shipment) throw new NotFoundException();
    if (shipment.user.accountId !== userId && shipment.driver?.accountId !== userId) {
      throw new ForbiddenException();
    }
    if (!LIVE_TRACKING_STATUSES.includes(shipment.status)) {
      throw new ForbiddenException('Live tracking is not active for this shipment');
    }

    return this.prisma.locationEvent.findFirst({
      where: { shipmentId },
      orderBy: { timestamp: 'desc' }
    });
  }

  /**
   * Checks a handover code. Each guess atomically claims one of the shipment's limited attempts before
   * it is compared, so parallel guesses cannot exceed the cap; a correct code resets the counter.
   * Returns whether a code was required (shipments assigned before codes existed have none).
   */
  private async checkHandoverCode(shipmentId: string, stored: string | null, field: HandoverField, provided?: string): Promise<boolean> {
    if (!stored) return false;
    const expected = decryptHandoverCode(stored, shipmentId, field);

    const claimed = await this.prisma.shipment.updateMany({
      where: { id: shipmentId, otpFailedAttempts: { lt: MAX_HANDOVER_ATTEMPTS } },
      data: { otpFailedAttempts: { increment: 1 } },
    });
    if (claimed.count === 0) {
      throw new ForbiddenException('Too many incorrect codes. Contact support to continue this handover.');
    }
    if (!codesMatch(expected, provided)) {
      throw new BadRequestException('Invalid OTP');
    }
    await this.prisma.shipment.updateMany({ where: { id: shipmentId }, data: { otpFailedAttempts: 0 } });
    return true;
  }

  async submitProofOfPickup(driverAccountId: string, shipmentId: string, data: { otpProvided?: string; photos?: string[]; notes?: string }) {
    const shipment = await this.prisma.shipment.findUnique({ where: { id: shipmentId }, include: { driver: true } });
    if (!shipment || shipment.driver?.accountId !== driverAccountId) throw new ForbiddenException();

    const photos = (data.photos || []).map((u) => assertStoredFileUrl(u));
    const existing = await this.prisma.proofOfPickup.findUnique({ where: { shipmentId } });
    if (existing) throw new BadRequestException('Proof of pickup already submitted');

    const otpUsed = await this.checkHandoverCode(shipmentId, shipment.otpPickup, 'otpPickup', data.otpProvided);

    return this.prisma.proofOfPickup.create({
      data: {
        shipmentId,
        otpUsed,
        photos,
        notes: data.notes
      }
    });
  }

  async submitProofOfDelivery(driverAccountId: string, shipmentId: string, data: { otpProvided?: string; photos?: string[]; signatureUrl?: string; notes?: string }) {
    const shipment = await this.prisma.shipment.findUnique({ where: { id: shipmentId }, include: { driver: true } });
    if (!shipment || shipment.driver?.accountId !== driverAccountId) throw new ForbiddenException();

    const photos = (data.photos || []).map((u) => assertStoredFileUrl(u));
    const signatureUrl = data.signatureUrl ? assertStoredFileUrl(data.signatureUrl) : undefined;
    const existing = await this.prisma.proofOfDelivery.findUnique({ where: { shipmentId } });
    if (existing) throw new BadRequestException('Proof of delivery already submitted');

    const otpUsed = await this.checkHandoverCode(shipmentId, shipment.otpDelivery, 'otpDelivery', data.otpProvided);

    return this.prisma.proofOfDelivery.create({
      data: {
        shipmentId,
        otpUsed,
        photos,
        signatureUrl,
        notes: data.notes
      }
    });
  }
}
