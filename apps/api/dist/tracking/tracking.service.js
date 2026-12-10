var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { Injectable, ForbiddenException, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
let TrackingService = class TrackingService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async saveLocation(driverId, shipmentId, location) {
        const driver = await this.prisma.driverProfile.findUnique({ where: { accountId: driverId } });
        if (!driver)
            return null;
        const shipment = await this.prisma.shipment.findUnique({ where: { id: shipmentId } });
        if (!shipment || shipment.driverId !== driver.id)
            return null;
        return this.prisma.locationEvent.create({
            data: {
                shipmentId,
                driverId: driver.id,
                lat: location.lat,
                lng: location.lng,
                heading: location.heading,
                speed: location.speed,
                accuracy: location.accuracy,
            }
        });
    }
    async getLatestLocation(userId, shipmentId) {
        const shipment = await this.prisma.shipment.findUnique({
            where: { id: shipmentId },
            include: { user: true, driver: true }
        });
        if (!shipment)
            throw new NotFoundException();
        if (shipment.user.accountId !== userId && shipment.driver?.accountId !== userId) {
            throw new ForbiddenException();
        }
        return this.prisma.locationEvent.findFirst({
            where: { shipmentId },
            orderBy: { timestamp: 'desc' }
        });
    }
    async submitProofOfPickup(driverAccountId, shipmentId, data) {
        const shipment = await this.prisma.shipment.findUnique({ where: { id: shipmentId }, include: { driver: true } });
        if (!shipment || shipment.driver?.accountId !== driverAccountId)
            throw new ForbiddenException();
        const existing = await this.prisma.proofOfPickup.findUnique({ where: { shipmentId } });
        if (existing)
            throw new BadRequestException('Proof of pickup already submitted');
        const otpUsed = !!shipment.otpPickup;
        if (otpUsed && shipment.otpPickup !== data.otpProvided) {
            throw new BadRequestException('Invalid OTP');
        }
        return this.prisma.proofOfPickup.create({
            data: {
                shipmentId,
                otpUsed,
                otpProvided: data.otpProvided,
                photos: data.photos || [],
                notes: data.notes
            }
        });
    }
    async submitProofOfDelivery(driverAccountId, shipmentId, data) {
        const shipment = await this.prisma.shipment.findUnique({ where: { id: shipmentId }, include: { driver: true } });
        if (!shipment || shipment.driver?.accountId !== driverAccountId)
            throw new ForbiddenException();
        const existing = await this.prisma.proofOfDelivery.findUnique({ where: { shipmentId } });
        if (existing)
            throw new BadRequestException('Proof of delivery already submitted');
        const otpUsed = !!shipment.otpDelivery;
        if (otpUsed && shipment.otpDelivery !== data.otpProvided) {
            throw new BadRequestException('Invalid OTP');
        }
        return this.prisma.proofOfDelivery.create({
            data: {
                shipmentId,
                otpUsed,
                otpProvided: data.otpProvided,
                photos: data.photos || [],
                signatureUrl: data.signatureUrl,
                notes: data.notes
            }
        });
    }
};
TrackingService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [PrismaService])
], TrackingService);
export { TrackingService };
//# sourceMappingURL=tracking.service.js.map