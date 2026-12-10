var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { Injectable, BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { PricingService } from '../pricing/pricing.service.js';
import { ShipmentStatus } from '@prisma/client';
let ShipmentsService = class ShipmentsService {
    prisma;
    pricingService;
    constructor(prisma, pricingService) {
        this.prisma = prisma;
        this.pricingService = pricingService;
    }
    async createShipment(userId, data) {
        const userProfile = await this.prisma.userProfile.findUnique({ where: { accountId: userId } });
        if (!userProfile)
            throw new BadRequestException('User profile required');
        let pickupTime = null;
        if (data.pickupTime) {
            pickupTime = new Date(data.pickupTime);
            if (isNaN(pickupTime.getTime()))
                throw new BadRequestException('Invalid pickupTime format');
        }
        return this.prisma.$transaction(async (tx) => {
            const shipment = await tx.shipment.create({
                data: {
                    userId: userProfile.id,
                    pickupLat: data.pickupLat,
                    pickupLng: data.pickupLng,
                    dropoffLat: data.dropoffLat,
                    dropoffLng: data.dropoffLng,
                    pickupTime,
                    status: ShipmentStatus.PENDING,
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
                    data: data.stops.map((stop, index) => ({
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
    async requestQuote(userId, shipmentId) {
        const userProfile = await this.prisma.userProfile.findUnique({ where: { accountId: userId } });
        const shipment = await this.prisma.shipment.findUnique({ where: { id: shipmentId } });
        if (!shipment)
            throw new NotFoundException();
        if (shipment.userId !== userProfile?.id)
            throw new ForbiddenException();
        return this.pricingService.generateQuote(shipmentId);
    }
    async confirmShipment(userId, shipmentId) {
        const userProfile = await this.prisma.userProfile.findUnique({ where: { accountId: userId } });
        const shipment = await this.prisma.shipment.findUnique({ where: { id: shipmentId } });
        if (!shipment)
            throw new NotFoundException();
        if (shipment.userId !== userProfile?.id)
            throw new ForbiddenException();
        const isQuoteValid = await this.pricingService.validateQuote(shipmentId);
        if (!isQuoteValid) {
            throw new BadRequestException('Quote expired or not found. Please request a new quote.');
        }
        const updatedShipment = await this.prisma.shipment.update({
            where: { id: shipmentId },
            data: {
                updatedAt: new Date()
            },
            include: { quote: true }
        });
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
                                amount: updatedShipment.quote.amount,
                                currency: updatedShipment.quote.currency,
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
    async saveLocation(userId, data) {
        const userProfile = await this.prisma.userProfile.findUnique({ where: { accountId: userId } });
        if (!userProfile)
            throw new BadRequestException('User profile required');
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
};
ShipmentsService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [PrismaService,
        PricingService])
], ShipmentsService);
export { ShipmentsService };
//# sourceMappingURL=shipments.service.js.map