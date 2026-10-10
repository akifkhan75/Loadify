import { PrismaService } from '../prisma/prisma.service.js';
export declare class TrackingService {
    private prisma;
    constructor(prisma: PrismaService);
    saveLocation(driverId: string, shipmentId: string, location: any): Promise<{
        id: string;
        driverId: string;
        shipmentId: string;
        lat: number;
        lng: number;
        heading: number | null;
        speed: number | null;
        accuracy: number | null;
        timestamp: Date;
    } | null>;
    getLatestLocation(userId: string, shipmentId: string): Promise<{
        id: string;
        driverId: string;
        shipmentId: string;
        lat: number;
        lng: number;
        heading: number | null;
        speed: number | null;
        accuracy: number | null;
        timestamp: Date;
    } | null>;
    submitProofOfPickup(driverAccountId: string, shipmentId: string, data: {
        otpProvided?: string;
        photos?: string[];
        notes?: string;
    }): Promise<{
        id: string;
        shipmentId: string;
        notes: string | null;
        timestamp: Date;
        otpUsed: boolean;
        otpProvided: string | null;
        photos: string[];
    }>;
    submitProofOfDelivery(driverAccountId: string, shipmentId: string, data: {
        otpProvided?: string;
        photos?: string[];
        signatureUrl?: string;
        notes?: string;
    }): Promise<{
        id: string;
        shipmentId: string;
        notes: string | null;
        timestamp: Date;
        otpUsed: boolean;
        otpProvided: string | null;
        photos: string[];
        signatureUrl: string | null;
    }>;
}
