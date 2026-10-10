import { PrismaService } from '../prisma/prisma.service.js';
import { PricingService } from '../pricing/pricing.service.js';
export declare class ShipmentsService {
    private prisma;
    private pricingService;
    constructor(prisma: PrismaService, pricingService: PricingService);
    createShipment(userId: string, data: any): Promise<{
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
    requestQuote(userId: string, shipmentId: string): Promise<{
        id: string;
        createdAt: Date;
        expiresAt: Date;
        shipmentId: string;
        amount: number;
        currency: string;
        components: import("@prisma/client/runtime/library").JsonValue;
    }>;
    confirmShipment(userId: string, shipmentId: string): Promise<{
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
    saveLocation(userId: string, data: any): Promise<{
        id: string;
        createdAt: Date;
        name: string;
        userId: string;
        lat: number;
        lng: number;
        address: string | null;
    }>;
}
