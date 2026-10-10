var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CargoType } from '@prisma/client';
let CargoService = class CargoService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async createCargoProfile(userId, shipmentId, data) {
        const shipment = await this.prisma.shipment.findUnique({
            where: { id: shipmentId },
            include: { user: true }
        });
        if (!shipment)
            throw new NotFoundException('Shipment not found');
        if (shipment.user.accountId !== userId)
            throw new ForbiddenException('Not authorized to add cargo to this shipment');
        return this.prisma.cargoProfile.create({
            data: {
                shipmentId,
                weight: data.weight,
                length: data.length,
                width: data.width,
                height: data.height,
                cargoType: data.cargoType || CargoType.GENERAL,
                description: data.description,
            },
        });
    }
    async checkCompatibility(cargoProfileId, vehicleCategoryId) {
        const cargo = await this.prisma.cargoProfile.findUnique({ where: { id: cargoProfileId } });
        const category = await this.prisma.vehicleCategory.findUnique({ where: { id: vehicleCategoryId } });
        if (!cargo || !category)
            throw new NotFoundException();
        if (cargo.weight > category.maxPayloadCapacity) {
            return { compatible: false, reason: 'Weight exceeds maximum capacity' };
        }
        if (cargo.length && category.dimensionLength && cargo.length > category.dimensionLength) {
            return { compatible: false, reason: 'Cargo length exceeds vehicle capacity' };
        }
        return { compatible: true };
    }
};
CargoService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [PrismaService])
], CargoService);
export { CargoService };
//# sourceMappingURL=cargo.service.js.map