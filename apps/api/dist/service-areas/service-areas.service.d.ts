import { PrismaService } from '../prisma/prisma.service.js';
export declare class ServiceAreasService {
    private prisma;
    constructor(prisma: PrismaService);
    getActiveServiceAreas(): Promise<{
        id: string;
        createdAt: Date;
        updatedAt: Date;
        name: string;
        isActive: boolean;
        polygon: import("@prisma/client/runtime/library").JsonValue | null;
        countryId: string | null;
    }[]>;
    createServiceArea(name: string, polygon?: any): Promise<{
        id: string;
        createdAt: Date;
        updatedAt: Date;
        name: string;
        isActive: boolean;
        polygon: import("@prisma/client/runtime/library").JsonValue | null;
        countryId: string | null;
    }>;
}
