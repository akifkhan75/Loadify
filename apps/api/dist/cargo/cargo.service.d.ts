import { PrismaService } from '../prisma/prisma.service.js';
export declare class CargoService {
    private prisma;
    constructor(prisma: PrismaService);
    createCargoProfile(userId: string, rideRequestId: string, data: any): Promise<{
        id: string;
        length: number | null;
        rideRequestId: string;
        weight: number;
        width: number | null;
        height: number | null;
        cargoType: import("@prisma/client").$Enums.CargoType;
        description: string | null;
    }>;
    checkCompatibility(cargoProfileId: string, vehicleCategoryId: string): Promise<{
        compatible: boolean;
        reason: string;
    } | {
        compatible: boolean;
        reason?: undefined;
    }>;
}
