import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { OfferStatus, ShipmentStatus, Role } from '@prisma/client';

@Injectable()
export class OffersService {
  constructor(private prisma: PrismaService) {}

  async getDriverOffers(accountId: string) {
    const driver = await this.prisma.driverProfile.findUnique({ where: { accountId } });
    if (!driver) throw new ForbiddenException();

    return this.prisma.offer.findMany({
      where: { driverId: driver.id },
      include: { shipment: true, versions: { orderBy: { createdAt: 'desc' }, take: 1 } }
    });
  }

  async driverCounterOffer(accountId: string, offerId: string, amount: number, terms?: string) {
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
          proposedBy: Role.DRIVER,
          expiresAt: new Date(Date.now() + 15 * 60000), // 15 mins expiry
        }
      });
    });
  }

  async driverAcceptOffer(accountId: string, offerId: string) {
    const driver = await this.prisma.driverProfile.findUnique({ where: { accountId } });
    if (!driver) throw new ForbiddenException();

    const offer = await this.prisma.offer.findUnique({ where: { id: offerId } });
    if (!offer || offer.driverId !== driver.id) throw new ForbiddenException();

    // Driver accepts the latest terms (proposed by USER)
    return this.prisma.offer.update({
      where: { id: offerId },
      data: { status: OfferStatus.ACCEPTED }
    });
  }

  async userAcceptOffer(userId: string, offerId: string) {
    const userProfile = await this.prisma.userProfile.findUnique({ where: { accountId: userId } });
    if (!userProfile) throw new ForbiddenException();

    const offer = await this.prisma.offer.findUnique({ 
      where: { id: offerId },
      include: { shipment: true }
    });
    
    if (!offer || offer.shipment.userId !== userProfile.id) {
      throw new ForbiddenException();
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
        }
      });

      if (affected.count === 0) {
        throw new BadRequestException('Shipment is already assigned to another driver or not available');
      }

      const updatedShipment = await tx.shipment.findUniqueOrThrow({
        where: { id: offer.shipmentId }
      });

      // Update offer status
      await tx.offer.update({
        where: { id: offerId },
        data: { status: OfferStatus.ACCEPTED }
      });

      // Mark the latest version as accepted
      const latestVersion = await tx.offerVersion.findFirst({
        where: { offerId },
        orderBy: { createdAt: 'desc' }
      });
      if (latestVersion) {
        await tx.offerVersion.update({
          where: { id: latestVersion.id },
          data: { isAccepted: true }
        });
      }

      return updatedShipment;
    });
  }
}
