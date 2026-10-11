import { PrismaService } from '../prisma/prisma.service.js';
import { ShipmentStatus, Role } from '@prisma/client';
export declare class BookingsService {
    private prisma;
    constructor(prisma: PrismaService);
    private getAllowedTransitions;
    transition(bookingId: string, accountId: string, role: Role, newStatus: ShipmentStatus, reason?: string): Promise<{
        id: string;
        createdAt: Date;
        updatedAt: Date;
        userId: string;
        vehicleId: string | null;
        serviceLevel: import("@prisma/client").$Enums.ServiceLevel;
        pickupTime: Date | null;
        pickupLat: number | null;
        pickupLng: number | null;
        dropoffLat: number | null;
        dropoffLng: number | null;
        status: import("@prisma/client").$Enums.ShipmentStatus;
        driverId: string | null;
        otpPickup: string | null;
        otpDelivery: string | null;
    }>;
    getEvents(bookingId: string, accountId: string, role: Role): Promise<{
        id: string;
        createdAt: Date;
        status: import("@prisma/client").$Enums.ShipmentStatus;
        shipmentId: string;
        actorId: string;
        actorRole: import("@prisma/client").$Enums.Role;
        reason: string | null;
        notes: string | null;
    }[]>;
}
