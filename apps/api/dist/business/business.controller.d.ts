import { BusinessService } from './business.service.js';
export declare class BusinessController {
    private readonly businessService;
    constructor(businessService: BusinessService);
    uploadCsv(orgId: string, user: any, body: {
        rows: any[];
    }): Promise<{
        id: string;
        createdAt: Date;
        updatedAt: Date;
        status: import("@prisma/client").$Enums.ImportStatus;
        totalRows: number;
        successfulRows: number;
        failedRows: number;
        orgId: string;
        uploadedBy: string;
    }>;
    getImports(orgId: string, user: any): Promise<{
        id: string;
        createdAt: Date;
        updatedAt: Date;
        status: import("@prisma/client").$Enums.ImportStatus;
        totalRows: number;
        successfulRows: number;
        failedRows: number;
        orgId: string;
        uploadedBy: string;
    }[]>;
    createRecurring(orgId: string, user: any, body: {
        cronExpression: string;
        payloadTemplate: any;
    }): Promise<{
        id: string;
        createdAt: Date;
        updatedAt: Date;
        isActive: boolean;
        orgId: string;
        cronExpression: string;
        payloadTemplate: import("@prisma/client/runtime/library").JsonValue;
        nextRunAt: Date | null;
        createdById: string;
    }>;
    getRecurring(orgId: string, user: any): Promise<{
        id: string;
        createdAt: Date;
        updatedAt: Date;
        isActive: boolean;
        orgId: string;
        cronExpression: string;
        payloadTemplate: import("@prisma/client/runtime/library").JsonValue;
        nextRunAt: Date | null;
        createdById: string;
    }[]>;
    getShipments(orgId: string, user: any): Promise<{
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
    }[]>;
}
