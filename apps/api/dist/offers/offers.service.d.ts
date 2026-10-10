import { PrismaService } from '../prisma/prisma.service.js';
export declare class OffersService {
    private prisma;
    constructor(prisma: PrismaService);
    getDriverOffers(accountId: string): Promise<({
        shipment: {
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
        };
        versions: {
            id: string;
            createdAt: Date;
            expiresAt: Date;
            amount: number;
            currency: string;
            terms: string | null;
            proposedBy: import("@prisma/client").$Enums.Role;
            isAccepted: boolean;
            offerId: string;
        }[];
    } & {
        id: string;
        createdAt: Date;
        updatedAt: Date;
        vehicleId: string;
        status: import("@prisma/client").$Enums.OfferStatus;
        driverId: string;
        shipmentId: string;
    })[]>;
    driverCounterOffer(accountId: string, offerId: string, amount: number, terms?: string): Promise<{
        id: string;
        createdAt: Date;
        expiresAt: Date;
        amount: number;
        currency: string;
        terms: string | null;
        proposedBy: import("@prisma/client").$Enums.Role;
        isAccepted: boolean;
        offerId: string;
    }>;
    driverAcceptOffer(accountId: string, offerId: string): Promise<{
        id: string;
        createdAt: Date;
        updatedAt: Date;
        vehicleId: string;
        status: import("@prisma/client").$Enums.OfferStatus;
        driverId: string;
        shipmentId: string;
    }>;
    userAcceptOffer(userId: string, offerId: string): Promise<{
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
}
