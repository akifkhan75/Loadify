import { ShipmentsService } from './shipments.service.js';
export declare class ShipmentsController {
    private readonly shipmentsService;
    constructor(shipmentsService: ShipmentsService);
    createShipment(user: any, body: any): Promise<{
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
    requestQuote(user: any, id: string): Promise<{
        id: string;
        createdAt: Date;
        expiresAt: Date;
        shipmentId: string;
        amount: number;
        currency: string;
        components: import("@prisma/client/runtime/library").JsonValue;
    }>;
    confirmShipment(user: any, id: string): Promise<{
        quote: {
            id: string;
            createdAt: Date;
            expiresAt: Date;
            shipmentId: string;
            amount: number;
            currency: string;
            components: import("@prisma/client/runtime/library").JsonValue;
        } | null;
    } & {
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
    saveLocation(user: any, body: any): Promise<{
        id: string;
        createdAt: Date;
        name: string;
        userId: string;
        lat: number;
        lng: number;
        address: string | null;
    }>;
}
