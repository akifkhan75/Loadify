var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
let PricingService = class PricingService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    calculateDistance(lat1, lon1, lat2, lon2) {
        const R = 6371;
        const dLat = (lat2 - lat1) * Math.PI / 180;
        const dLon = (lon2 - lon1) * Math.PI / 180;
        const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
                Math.sin(dLon / 2) * Math.sin(dLon / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return R * c;
    }
    async generateQuote(shipmentId, vehicleCategoryId) {
        const shipment = await this.prisma.shipment.findUnique({
            where: { id: shipmentId },
            include: { stops: true, cargoProfile: true }
        });
        if (!shipment) {
            throw new BadRequestException('Shipment not found');
        }
        if (!shipment.pickupLat || !shipment.pickupLng || !shipment.dropoffLat || !shipment.dropoffLng) {
            throw new BadRequestException('Pickup and Dropoff locations are required to generate a quote');
        }
        const stops = shipment.stops.sort((a, b) => a.orderIndex - b.orderIndex);
        let totalDistanceKm = 0;
        let currentLat = shipment.pickupLat;
        let currentLng = shipment.pickupLng;
        for (const stop of stops) {
            totalDistanceKm += this.calculateDistance(currentLat, currentLng, stop.lat, stop.lng);
            currentLat = stop.lat;
            currentLng = stop.lng;
        }
        totalDistanceKm += this.calculateDistance(currentLat, currentLng, shipment.dropoffLat, shipment.dropoffLng);
        let baseFare = 2000 * 100;
        let distanceFare = (totalDistanceKm * 150) * 100;
        let weightSurcharge = 0;
        if (shipment.cargoProfile && shipment.cargoProfile.weight > 1000) {
            weightSurcharge = ((shipment.cargoProfile.weight - 1000) * 10) * 100;
        }
        const totalAmount = Math.round(baseFare + distanceFare + weightSurcharge);
        const expiresAt = new Date();
        expiresAt.setMinutes(expiresAt.getMinutes() + 15);
        return this.prisma.priceQuote.upsert({
            where: { shipmentId },
            update: {
                amount: totalAmount,
                currency: 'PKR',
                components: { baseFare, distanceFare, weightSurcharge, totalDistanceKm },
                expiresAt,
            },
            create: {
                shipmentId,
                amount: totalAmount,
                currency: 'PKR',
                components: { baseFare, distanceFare, weightSurcharge, totalDistanceKm },
                expiresAt,
            }
        });
    }
    async validateQuote(shipmentId) {
        const quote = await this.prisma.priceQuote.findUnique({ where: { shipmentId } });
        if (!quote)
            return false;
        if (new Date() > quote.expiresAt) {
            return false;
        }
        return true;
    }
};
PricingService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [PrismaService])
], PricingService);
export { PricingService };
//# sourceMappingURL=pricing.service.js.map