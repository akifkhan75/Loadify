var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { Injectable, ForbiddenException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { OfferStatus, ShipmentStatus, Role } from '@prisma/client';
let OffersService = class OffersService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async getDriverOffers(accountId) {
        const driver = await this.prisma.driverProfile.findUnique({ where: { accountId } });
        if (!driver)
            throw new ForbiddenException();
        return this.prisma.offer.findMany({
            where: { driverId: driver.id },
            include: { shipment: true, versions: { orderBy: { createdAt: 'desc' }, take: 1 } }
        });
    }
    async driverCounterOffer(accountId, offerId, amount, terms) {
        const driver = await this.prisma.driverProfile.findUnique({ where: { accountId } });
        if (!driver)
            throw new ForbiddenException();
        const offer = await this.prisma.offer.findUnique({ where: { id: offerId } });
        if (!offer || offer.driverId !== driver.id)
            throw new ForbiddenException();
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
                    expiresAt: new Date(Date.now() + 15 * 60000),
                }
            });
        });
    }
    async driverAcceptOffer(accountId, offerId) {
        const driver = await this.prisma.driverProfile.findUnique({ where: { accountId } });
        if (!driver)
            throw new ForbiddenException();
        const offer = await this.prisma.offer.findUnique({ where: { id: offerId } });
        if (!offer || offer.driverId !== driver.id)
            throw new ForbiddenException();
        return this.prisma.offer.update({
            where: { id: offerId },
            data: { status: OfferStatus.ACCEPTED }
        });
    }
    async userAcceptOffer(userId, offerId) {
        const userProfile = await this.prisma.userProfile.findUnique({ where: { accountId: userId } });
        if (!userProfile)
            throw new ForbiddenException();
        const offer = await this.prisma.offer.findUnique({
            where: { id: offerId },
            include: { shipment: true }
        });
        if (!offer || offer.shipment.userId !== userProfile.id) {
            throw new ForbiddenException();
        }
        return this.prisma.$transaction(async (tx) => {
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
            await tx.offer.update({
                where: { id: offerId },
                data: { status: OfferStatus.ACCEPTED }
            });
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
};
OffersService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [PrismaService])
], OffersService);
export { OffersService };
//# sourceMappingURL=offers.service.js.map