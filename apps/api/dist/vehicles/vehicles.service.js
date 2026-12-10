var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { Injectable, ForbiddenException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { VehicleStatus } from '@prisma/client';
let VehiclesService = class VehiclesService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async createVehicle(userId, data) {
        if (data.organizationId) {
            const membership = await this.prisma.organizationMembership.findUnique({
                where: {
                    organizationId_accountId: {
                        organizationId: data.organizationId,
                        accountId: userId,
                    },
                },
            });
            if (!membership) {
                throw new ForbiddenException('You must be a member of the organization to add a vehicle to it');
            }
        }
        return this.prisma.vehicle.create({
            data: {
                ownerId: userId,
                organizationId: data.organizationId || null,
                categoryId: data.categoryId,
                make: data.make,
                model: data.model,
                year: data.year,
                licensePlate: data.licensePlate,
                status: VehicleStatus.PENDING,
            },
        });
    }
    async getMyVehicles(userId) {
        const memberships = await this.prisma.organizationMembership.findMany({
            where: { accountId: userId },
            select: { organizationId: true },
        });
        const orgIds = memberships.map((m) => m.organizationId);
        return this.prisma.vehicle.findMany({
            where: {
                OR: [{ ownerId: userId }, { organizationId: { in: orgIds } }],
            },
            include: { category: true, documents: true },
        });
    }
    async uploadDocument(userId, vehicleId, type, fileUrl, expiresAt) {
        const vehicle = await this.prisma.vehicle.findUnique({ where: { id: vehicleId } });
        if (!vehicle)
            throw new NotFoundException('Vehicle not found');
        if (vehicle.ownerId !== userId) {
            if (!vehicle.organizationId)
                throw new ForbiddenException();
            const membership = await this.prisma.organizationMembership.findUnique({
                where: { organizationId_accountId: { organizationId: vehicle.organizationId, accountId: userId } },
            });
            if (!membership)
                throw new ForbiddenException();
        }
        return this.prisma.vehicleDocument.create({
            data: {
                vehicleId,
                documentType: type,
                fileUrl,
                expiresAt,
            },
        });
    }
    async approveVehicle(adminId, vehicleId) {
        const vehicle = await this.prisma.vehicle.update({
            where: { id: vehicleId },
            data: { status: VehicleStatus.APPROVED },
        });
        await this.prisma.auditLog.create({
            data: {
                actorId: adminId,
                action: 'APPROVE_VEHICLE',
                entityId: vehicleId,
                entityType: 'Vehicle',
            },
        });
        return vehicle;
    }
};
VehiclesService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [PrismaService])
], VehiclesService);
export { VehiclesService };
//# sourceMappingURL=vehicles.service.js.map