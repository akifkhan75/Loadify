import { Injectable, ForbiddenException, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { assertStoredFileUrl } from '../common/security/url-safety.js';

/** Statuses during which live location may be captured and shown. */
export const LIVE_TRACKING_STATUSES: readonly string[] = ['ACCEPTED', 'DISPATCHED', 'ARRIVED', 'LOADING', 'IN_TRANSIT'];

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

  async submitProofOfPickup(driverAccountId: string, shipmentId: string, data: { otpProvided?: string; photos?: string[]; notes?: string }) {
    const shipment = await this.prisma.shipment.findUnique({ where: { id: shipmentId }, include: { driver: true } });
    if (!shipment || shipment.driver?.accountId !== driverAccountId) throw new ForbiddenException();

    const photos = (data.photos || []).map((u) => assertStoredFileUrl(u));
    const existing = await this.prisma.proofOfPickup.findUnique({ where: { shipmentId } });
    if (existing) throw new BadRequestException('Proof of pickup already submitted');

    const otpUsed = !!shipment.otpPickup;
    if (otpUsed && shipment.otpPickup !== data.otpProvided) {
      throw new BadRequestException('Invalid OTP');
    }

    return this.prisma.proofOfPickup.create({
      data: {
        shipmentId,
        otpUsed,
        otpProvided: data.otpProvided,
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

    const otpUsed = !!shipment.otpDelivery;
    if (otpUsed && shipment.otpDelivery !== data.otpProvided) {
      throw new BadRequestException('Invalid OTP');
    }

    return this.prisma.proofOfDelivery.create({
      data: {
        shipmentId,
        otpUsed,
        otpProvided: data.otpProvided,
        photos,
        signatureUrl,
        notes: data.notes
      }
    });
  }
}
