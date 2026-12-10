import { PrismaService } from '../prisma/prisma.service.js';
export declare class BusinessService {
    private prisma;
    constructor(prisma: PrismaService);
    checkOrgAccess(orgId: string, accountId: string): Promise<{
        role: import("@prisma/client").$Enums.OrgRole;
        id: string;
        createdAt: Date;
        updatedAt: Date;
        accountId: string;
        organizationId: string;
    }>;
    uploadShipmentsCsv(orgId: string, accountId: string, rows: any[]): Promise<{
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
    getImportBatches(orgId: string, accountId: string): Promise<{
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
    createRecurringTemplate(orgId: string, accountId: string, cronExpression: string, payloadTemplate: any): Promise<{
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
    getRecurringTemplates(orgId: string, accountId: string): Promise<{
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
    getOrgShipments(orgId: string, accountId: string): Promise<{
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
