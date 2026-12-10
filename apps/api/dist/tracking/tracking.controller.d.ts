import { TrackingService } from './tracking.service.js';
export declare class TrackingController {
    private readonly trackingService;
    constructor(trackingService: TrackingService);
    getLatestLocation(user: any, id: string): Promise<{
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
    submitProofOfPickup(user: any, id: string, body: any): Promise<{
        id: string;
        shipmentId: string;
        notes: string | null;
        timestamp: Date;
        otpUsed: boolean;
        otpProvided: string | null;
        photos: string[];
    }>;
    submitProofOfDelivery(user: any, id: string, body: any): Promise<{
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
