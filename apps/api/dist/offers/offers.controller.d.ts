import { OffersService } from './offers.service.js';
export declare class OffersController {
    private readonly offersService;
    constructor(offersService: OffersService);
    getDriverOffers(user: any): Promise<({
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
    driverCounterOffer(user: any, id: string, body: {
        amount: number;
        terms?: string;
    }): Promise<{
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
    driverAcceptOffer(user: any, id: string): Promise<{
        id: string;
        createdAt: Date;
        updatedAt: Date;
        vehicleId: string;
        status: import("@prisma/client").$Enums.OfferStatus;
        driverId: string;
        shipmentId: string;
    }>;
    userAcceptOffer(user: any, id: string): Promise<{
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
