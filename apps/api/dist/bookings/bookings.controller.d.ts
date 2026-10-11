import { BookingsService } from './bookings.service.js';
import { ShipmentStatus } from '@prisma/client';
export declare class BookingsController {
    private readonly bookingsService;
    constructor(bookingsService: BookingsService);
    transition(user: any, id: string, body: {
        status: ShipmentStatus;
        reason?: string;
    }): Promise<{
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
    getEvents(user: any, id: string): Promise<{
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
