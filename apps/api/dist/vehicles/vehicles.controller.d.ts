import { VehiclesService } from './vehicles.service.js';
import { DocumentType } from '@prisma/client';
export declare class VehiclesController {
    private readonly vehiclesService;
    constructor(vehiclesService: VehiclesService);
    createVehicle(user: any, body: any): Promise<{
        id: string;
        createdAt: Date;
        updatedAt: Date;
        year: number;
        status: import("@prisma/client").$Enums.VehicleStatus;
        organizationId: string | null;
        make: string;
        model: string;
        licensePlate: string;
        ownerId: string;
        categoryId: string;
    }>;
    getMyVehicles(user: any): Promise<({
        category: {
            id: string;
            createdAt: Date;
            updatedAt: Date;
            name: string;
            minPayloadCapacity: number;
            maxPayloadCapacity: number;
            dimensionLength: number | null;
            dimensionWidth: number | null;
            dimensionHeight: number | null;
            isActive: boolean;
        };
        documents: {
            id: string;
            expiresAt: Date | null;
            status: import("@prisma/client").$Enums.VerificationStatus;
            documentType: import("@prisma/client").$Enums.DocumentType;
            fileUrl: string;
            rejectionReason: string | null;
            uploadedAt: Date;
            reviewedAt: Date | null;
            reviewedById: string | null;
            vehicleId: string;
        }[];
    } & {
        id: string;
        createdAt: Date;
        updatedAt: Date;
        year: number;
        status: import("@prisma/client").$Enums.VehicleStatus;
        organizationId: string | null;
        make: string;
        model: string;
        licensePlate: string;
        ownerId: string;
        categoryId: string;
    })[]>;
    uploadDocument(user: any, id: string, body: {
        type: DocumentType;
        fileUrl: string;
        expiresAt: string;
    }): Promise<{
        id: string;
        expiresAt: Date | null;
        status: import("@prisma/client").$Enums.VerificationStatus;
        documentType: import("@prisma/client").$Enums.DocumentType;
        fileUrl: string;
        rejectionReason: string | null;
        uploadedAt: Date;
        reviewedAt: Date | null;
        reviewedById: string | null;
        vehicleId: string;
    }>;
    approveVehicle(admin: any, id: string): Promise<{
        id: string;
        createdAt: Date;
        updatedAt: Date;
        year: number;
        status: import("@prisma/client").$Enums.VehicleStatus;
        organizationId: string | null;
        make: string;
        model: string;
        licensePlate: string;
        ownerId: string;
        categoryId: string;
    }>;
}
