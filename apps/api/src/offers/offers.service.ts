import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { OfferStatus, ShipmentStatus, Role } from '@prisma/client';
import { issueHandoverCodes, stripShipmentSecrets } from '../common/security/shipment-secrets.js';

@Injectable()
export class OffersService {
  constructor(private prisma: PrismaService) {}

  async getDriverOffers(accountId: string) {
    const driver = await this.prisma.driverProfile.findUnique({ where: { accountId } });
    if (!driver) throw new ForbiddenException();

    const offers = await this.prisma.offer.findMany({
      where: { driverId: driver.id },
      include: { shipment: true, versions: { orderBy: { createdAt: 'desc' }, take: 1 } }
    });
    // Drivers must never see the handover codes the customer gives them in person.
    return offers.map((o) => ({ ...o, shipment: stripShipmentSecrets(o.shipment) }));
  }

  async driverCounterOffer(
    accountId: string,
    offerId: string,
    amount: number,
    terms?: string,
    proposedSchedule?: Date,
  ) {
    const driver = await this.prisma.driverProfile.findUnique({ where: { accountId } });
    if (!driver) throw new ForbiddenException();

    const offer = await this.prisma.offer.findUnique({ where: { id: offerId } });
    if (!offer || offer.driverId !== driver.id) throw new ForbiddenException();

    return this.prisma.$transaction(async (tx) => {
      await tx.offer.update({
        where: { id: offerId },
        data: { status: OfferStatus.COUNTERED }
      });

      return tx.offerVersion.create({
        data: {
          offerId,
          amount,
          terms,
          proposedSchedule,
          proposedBy: Role.DRIVER,
          expiresAt: new Date(Date.now() + 15 * 60000),
        }
      });
    });
  }

  async driverAcceptOffer(accountId: string, offerId: string) {
    const driver = await this.prisma.driverProfile.findUnique({ where: { accountId } });
    if (!driver) throw new ForbiddenException();

    const offer = await this.prisma.offer.findUnique({
      where: { id: offerId },
      include: {
        shipment: true,
        versions: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });
    if (!offer || offer.driverId !== driver.id) throw new ForbiddenException();

    // Offer must be in an actionable state
    if (offer.status !== OfferStatus.PENDING && offer.status !== OfferStatus.COUNTERED) {
      throw new BadRequestException(`Offer is not in an actionable state: ${offer.status}`);
    }

    // Check expiry of the latest version
    const latestVersion = offer.versions[0];
    if (latestVersion?.expiresAt && latestVersion.expiresAt < new Date()) {
      throw new BadRequestException('This offer version has expired');
    }

    // Driver accepts the latest terms (proposed by USER) — transactional with shipment check
    return this.prisma.$transaction(async (tx) => {
      // Atomically assign the driver to the shipment (single-winner enforcement)
      const affected = await tx.shipment.updateMany({
        where: {
          id: offer.shipmentId,
          status: ShipmentStatus.PENDING,
          driverId: null,
        },
        data: {
          status: ShipmentStatus.ACCEPTED,
          driverId: driver.id,
          ...issueHandoverCodes(offer.shipmentId),
        },
      });

      if (affected.count === 0) {
        throw new BadRequestException('Shipment is already assigned to another driver or not available');
      }

      // Mark this offer as accepted
      await tx.offer.update({
        where: { id: offerId },
        data: { status: OfferStatus.ACCEPTED },
      });

      if (latestVersion) {
        await tx.offerVersion.update({
          where: { id: latestVersion.id },
          data: { isAccepted: true },
        });
      }

      // The customer and the assigned driver get a private chat for this shipment.
      await tx.chat.upsert({ where: { shipmentId: offer.shipmentId }, create: { shipmentId: offer.shipmentId }, update: {} });

      // Reject all sibling offers
      await tx.offer.updateMany({
        where: {
          shipmentId: offer.shipmentId,
          id: { not: offerId },
          status: { in: [OfferStatus.PENDING, OfferStatus.COUNTERED] },
        },
        data: { status: OfferStatus.REJECTED },
      });

      return stripShipmentSecrets(await tx.shipment.findUniqueOrThrow({ where: { id: offer.shipmentId } }));
    });
  }

  async userAcceptOffer(userId: string, offerId: string) {
    const userProfile = await this.prisma.userProfile.findUnique({ where: { accountId: userId } });
    if (!userProfile) throw new ForbiddenException();

    const offer = await this.prisma.offer.findUnique({
      where: { id: offerId },
      include: {
        shipment: true,
        versions: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });

    if (!offer || offer.shipment.userId !== userProfile.id) {
      throw new ForbiddenException();
    }

    // Offer must be in an actionable state
    if (offer.status !== OfferStatus.PENDING && offer.status !== OfferStatus.COUNTERED) {
      throw new BadRequestException(`Offer is not in an actionable state: ${offer.status}`);
    }

    // Check expiry of the latest version
    const latestVersion = offer.versions[0];
    if (latestVersion?.expiresAt && latestVersion.expiresAt < new Date()) {
      throw new BadRequestException('This offer version has expired');
    }

    // Transactional unique winner enforcement
    return this.prisma.$transaction(async (tx) => {
      // Atomic conditional update to prevent concurrent double acceptance
      const affected = await tx.shipment.updateMany({
        where: {
          id: offer.shipmentId,
          status: ShipmentStatus.PENDING,
          driverId: null,
        },
        data: {
          status: ShipmentStatus.ACCEPTED,
          driverId: offer.driverId,
          ...issueHandoverCodes(offer.shipmentId),
        }
      });

      if (affected.count === 0) {
        throw new BadRequestException('Shipment is already assigned to another driver or not available');
      }

      // Update offer status
      await tx.offer.update({
        where: { id: offerId },
        data: { status: OfferStatus.ACCEPTED }
      });

      // Mark the latest version as accepted
      if (latestVersion) {
        await tx.offerVersion.update({
          where: { id: latestVersion.id },
          data: { isAccepted: true }
        });
      }

      // The customer and the assigned driver get a private chat for this shipment.
      await tx.chat.upsert({ where: { shipmentId: offer.shipmentId }, create: { shipmentId: offer.shipmentId }, update: {} });

      // Reject all sibling offers
      await tx.offer.updateMany({
        where: {
          shipmentId: offer.shipmentId,
          id: { not: offerId },
          status: { in: [OfferStatus.PENDING, OfferStatus.COUNTERED] },
        },
        data: { status: OfferStatus.REJECTED },
      });

      return stripShipmentSecrets(
        await tx.shipment.findUniqueOrThrow({
          where: { id: offer.shipmentId }
        }),
      );
    });
  }
}
