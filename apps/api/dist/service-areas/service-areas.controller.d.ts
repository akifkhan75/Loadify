import { ServiceAreasService } from './service-areas.service.js';
export declare class ServiceAreasController {
    private readonly serviceAreasService;
    constructor(serviceAreasService: ServiceAreasService);
    getActiveServiceAreas(): Promise<{
        id: string;
        createdAt: Date;
        updatedAt: Date;
        name: string;
        isActive: boolean;
        polygon: import("@prisma/client/runtime/library").JsonValue | null;
        countryId: string | null;
    }[]>;
    createServiceArea(body: {
        name: string;
        polygon?: any;
    }): Promise<{
        id: string;
        createdAt: Date;
        updatedAt: Date;
        name: string;
        isActive: boolean;
        polygon: import("@prisma/client/runtime/library").JsonValue | null;
        countryId: string | null;
    }>;
}
