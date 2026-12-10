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
import { ShipmentStatus, Role } from '@prisma/client';
let BookingsService = class BookingsService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    getAllowedTransitions(current) {
        switch (current) {
            case ShipmentStatus.ACCEPTED:
                return [ShipmentStatus.DISPATCHED, ShipmentStatus.CANCELLED];
            case ShipmentStatus.DISPATCHED:
                return [ShipmentStatus.ARRIVED, ShipmentStatus.CANCELLED, ShipmentStatus.FAILED];
            case ShipmentStatus.ARRIVED:
                return [ShipmentStatus.LOADING, ShipmentStatus.CANCELLED, ShipmentStatus.FAILED];
            case ShipmentStatus.LOADING:
                return [ShipmentStatus.IN_TRANSIT, ShipmentStatus.CANCELLED, ShipmentStatus.FAILED];
            case ShipmentStatus.IN_TRANSIT:
                return [ShipmentStatus.DELIVERED, ShipmentStatus.FAILED];
            default:
                return [];
        }
    }
    async transition(bookingId, accountId, role, newStatus, reason) {
        const booking = await this.prisma.shipment.findUnique({
            where: { id: bookingId },
            include: { user: true, driver: true }
        });
        if (!booking)
            throw new NotFoundException('Booking not found');
        if (role === Role.DRIVER && booking.driver?.accountId !== accountId)
            throw new ForbiddenException('Not authorized for this booking');
        if (role === Role.USER && booking.user.accountId !== accountId)
            throw new ForbiddenException('Not authorized for this booking');
        const allowed = this.getAllowedTransitions(booking.status);
        if (!allowed.includes(newStatus)) {
            throw new BadRequestException(`Cannot transition from ${booking.status} to ${newStatus}`);
        }
        return this.prisma.$transaction(async (tx) => {
            const updated = await tx.shipment.update({
                where: { id: bookingId },
                data: { status: newStatus }
            });
            await tx.shipmentEvent.create({
                data: {
                    shipmentId: bookingId,
                    status: newStatus,
                    actorId: accountId,
                    actorRole: role,
                    reason
                }
            });
            const recipientId = role === Role.DRIVER ? booking.user.accountId : booking.driver?.accountId;
            if (recipientId) {
                await tx.outboxEvent.create({
                    data: {
                        type: 'NOTIFICATION_SEND',
                        payload: {
                            userId: recipientId,
                            title: `Booking Update: ${newStatus}`,
                            body: `Booking status changed to ${newStatus}.`,
                            bookingId
                        }
                    }
                });
            }
            return updated;
        });
    }
    async getEvents(bookingId, accountId, role) {
        const booking = await this.prisma.shipment.findUnique({
            where: { id: bookingId },
            include: { user: true, driver: true }
        });
        if (!booking)
            throw new NotFoundException('Booking not found');
        const isOwner = booking.user.accountId === accountId;
        const isAssignedDriver = booking.driver?.accountId === accountId;
        const isAdmin = role === Role.ADMIN;
        if (!isOwner && !isAssignedDriver && !isAdmin) {
            throw new ForbiddenException('Not authorized to view booking events');
        }
        return this.prisma.shipmentEvent.findMany({
            where: { shipmentId: bookingId },
            orderBy: { createdAt: 'asc' }
        });
    }
};
BookingsService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [PrismaService])
], BookingsService);
export { BookingsService };
//# sourceMappingURL=bookings.service.js.map