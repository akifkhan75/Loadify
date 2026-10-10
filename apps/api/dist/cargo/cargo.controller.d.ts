import { CargoService } from './cargo.service.js';
export declare class CargoController {
    private readonly cargoService;
    constructor(cargoService: CargoService);
    createCargoProfile(user: any, rideRequestId: string, body: any): Promise<{
        id: string;
        length: number | null;
        rideRequestId: string;
        weight: number;
        width: number | null;
        height: number | null;
        cargoType: import("@prisma/client").$Enums.CargoType;
        description: string | null;
    }>;
    checkCompatibility(id: string, categoryId: string): Promise<{
        compatible: boolean;
        reason: string;
    } | {
        compatible: boolean;
        reason?: undefined;
    }>;
}
