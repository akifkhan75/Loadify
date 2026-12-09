import { Injectable, BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { PricingService } from '../pricing/pricing.service.js';
import { ShipmentStatus } from '@prisma/client';
import { LIVE_TRACKING_STATUSES } from '../tracking/tracking.service.js';
import { issueHandoverCodes } from '../common/security/shipment-secrets.js';

@Injectable()
export class ShipmentsService {
  constructor(
    private prisma: PrismaService,
    private pricingService: PricingService
  ) {}

  async createShipment(userId: string, data: any) {
    const userProfile = await this.prisma.userProfile.findUnique({ where: { accountId: userId } });
    if (!userProfile) throw new BadRequestException('User profile required');

    // Make sure pickupTime respects UTC
    let pickupTime = null;
    if (data.pickupTime) {
      pickupTime = new Date(data.pickupTime);
      if (isNaN(pickupTime.getTime())) throw new BadRequestException('Invalid pickupTime format');
    }

    return this.prisma.$transaction(async (tx) => {
      const shipment = await tx.shipment.create({
        data: {
          userId: userProfile.id,
          pickupAddress: data.pickupAddress?.trim() || null,
          dropoffAddress: data.dropoffAddress?.trim() || null,
          pickupLat: data.pickupLat,
          pickupLng: data.pickupLng,
          dropoffLat: data.dropoffLat,
          dropoffLng: data.dropoffLng,
          pickupTime,
          status: ShipmentStatus.PENDING, // PENDING acts as DRAFT until confirmed
          cargoProfile: data.cargo ? {
            create: {
              weight: data.cargo.weight,
              length: data.cargo.length,
              width: data.cargo.width,
              height: data.cargo.height,
              cargoType: data.cargo.cargoType || 'GENERAL',
              description: data.cargo.description,
            }
          } : undefined
        }
      });

      if (data.stops && Array.isArray(data.stops)) {
        await tx.shipmentStop.createMany({
          data: data.stops.map((stop: any, index: number) => ({
            shipmentId: shipment.id,
            lat: stop.lat,
            lng: stop.lng,
            address: stop.address,
            contact: stop.contact,
            orderIndex: index
          }))
        });
      }

      return shipment;
    });
  }

  async requestQuote(userId: string, shipmentId: string) {
    const userProfile = await this.prisma.userProfile.findUnique({ where: { accountId: userId } });
    const shipment = await this.prisma.shipment.findUnique({ where: { id: shipmentId } });

    if (!shipment) throw new NotFoundException();
    if (shipment.userId !== userProfile?.id) throw new ForbiddenException();

    return this.pricingService.generateQuote(shipmentId);
  }

  async confirmShipment(userId: string, shipmentId: string) {
    const userProfile = await this.prisma.userProfile.findUnique({ where: { accountId: userId } });
    const shipment = await this.prisma.shipment.findUnique({ where: { id: shipmentId } });

    if (!shipment) throw new NotFoundException();
    if (shipment.userId !== userProfile?.id) throw new ForbiddenException();

    const isQuoteValid = await this.pricingService.validateQuote(shipmentId);
    if (!isQuoteValid) {
      throw new BadRequestException('Quote expired or not found. Please request a new quote.');
    }

    // In a real flow, this changes status to something like "SEARCHING_FOR_DRIVER".
    // We will leave it as PENDING and add a flag or just consider PENDING + Quote = confirmed.
    // Let's just update updatedAt to signal it's active.
    const updatedShipment = await this.prisma.shipment.update({
      where: { id: shipmentId },
      data: {
        updatedAt: new Date()
      },
      include: { quote: true }
    });

    // Broadcast: find verified, online drivers
    const drivers = await this.prisma.driverProfile.findMany({
      where: { isOnline: true, verificationStatus: 'APPROVED' }
    });

    for (const driver of drivers) {
      const vehicle = await this.prisma.vehicle.findFirst({ where: { ownerId: driver.accountId } });
      if (vehicle) {
        await this.prisma.offer.create({
          data: {
            shipmentId,
            driverId: driver.id,
            vehicleId: vehicle.id,
            status: 'PENDING',
            versions: {
              create: {
                amount: updatedShipment.quote!.amount,
                currency: updatedShipment.quote!.currency,
                proposedBy: 'USER',
                expiresAt: new Date(Date.now() + 15 * 60000)
              }
            }
          }
        });
      }
    }

    return updatedShipment;
  }

  /**
   * The pickup/delivery handover codes, for the shipment's owner only. Each code is withheld once its
   * proof has been submitted, and both are withheld outside the active window.
   */
  async getHandoverCodes(userId: string, shipmentId: string) {
    const userProfile = await this.prisma.userProfile.findUnique({ where: { accountId: userId } });
    const shipment = await this.prisma.shipment.findUnique({
      where: { id: shipmentId },
      include: { proofOfPickup: { select: { id: true } }, proofOfDelivery: { select: { id: true } } },
    });
    if (!shipment) throw new NotFoundException();
    if (!userProfile || shipment.userId !== userProfile.id) throw new ForbiddenException();

    const active = LIVE_TRACKING_STATUSES.includes(shipment.status);
    return {
      pickupCode: active && !shipment.proofOfPickup ? shipment.otpPickup : null,
      deliveryCode: active && !shipment.proofOfDelivery ? shipment.otpDelivery : null,
    };
  }

  /**
   * Support/admin unlock for a handover that hit the wrong-code cap. Resets the attempt counter and can
   * issue fresh codes (also the way to give a legacy shipment its codes). Audited; never returns the codes.
   */
  async resetHandover(adminId: string, shipmentId: string, reason: string, regenerate = false) {
    const shipment = await this.prisma.shipment.findUnique({
      where: { id: shipmentId },
      select: { id: true, status: true, driverId: true, otpFailedAttempts: true },
    });
    if (!shipment) throw new NotFoundException();
    if (!shipment.driverId || !LIVE_TRACKING_STATUSES.includes(shipment.status)) {
      throw new BadRequestException('Only assigned, in-progress shipments have handover codes');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.shipment.update({
        where: { id: shipmentId },
        data: regenerate ? issueHandoverCodes() : { otpFailedAttempts: 0 },
      });
      await tx.auditLog.create({
        data: {
          actorId: adminId,
          action: 'HANDOVER_RESET',
          entityId: shipmentId,
          entityType: 'Shipment',
          details: { reason, regenerated: regenerate, previousFailedAttempts: shipment.otpFailedAttempts },
        },
      });
    });

    return { shipmentId, attemptsReset: true, regenerated: regenerate };
  }

  async saveLocation(userId: string, data: any) {
    const userProfile = await this.prisma.userProfile.findUnique({ where: { accountId: userId } });
    if (!userProfile) throw new BadRequestException('User profile required');

    return this.prisma.savedLocation.create({
      data: {
        userId: userProfile.id,
        name: data.name,
        lat: data.lat,
        lng: data.lng,
        address: data.address
      }
    });
  }
}
