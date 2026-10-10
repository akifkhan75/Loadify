import { PrismaService } from '../prisma/prisma.service.js';
import { Role } from '@prisma/client';
export declare class CountriesService {
    private prisma;
    constructor(prisma: PrismaService);
    createCountry(adminId: string, role: Role, data: any): Promise<{
        id: string;
        createdAt: Date;
        updatedAt: Date;
        name: string;
        isActive: boolean;
        code: string;
        currencyCode: string;
        currencySymbol: string;
        timezone: string;
        locale: string;
        distanceUnit: string;
        supportEmail: string | null;
        taxRatePercent: number;
    }>;
    updateCountry(adminId: string, role: Role, id: string, data: any): Promise<{
        id: string;
        createdAt: Date;
        updatedAt: Date;
        name: string;
        isActive: boolean;
        code: string;
        currencyCode: string;
        currencySymbol: string;
        timezone: string;
        locale: string;
        distanceUnit: string;
        supportEmail: string | null;
        taxRatePercent: number;
    }>;
    getActiveCountries(): Promise<({
        serviceAreas: {
            id: string;
            createdAt: Date;
            updatedAt: Date;
            name: string;
            isActive: boolean;
            polygon: import("@prisma/client/runtime/library").JsonValue | null;
            countryId: string | null;
        }[];
    } & {
        id: string;
        createdAt: Date;
        updatedAt: Date;
        name: string;
        isActive: boolean;
        code: string;
        currencyCode: string;
        currencySymbol: string;
        timezone: string;
        locale: string;
        distanceUnit: string;
        supportEmail: string | null;
        taxRatePercent: number;
    })[]>;
    getCountryByCode(code: string): Promise<{
        serviceAreas: {
            id: string;
            createdAt: Date;
            updatedAt: Date;
            name: string;
            isActive: boolean;
            polygon: import("@prisma/client/runtime/library").JsonValue | null;
            countryId: string | null;
        }[];
    } & {
        id: string;
        createdAt: Date;
        updatedAt: Date;
        name: string;
        isActive: boolean;
        code: string;
        currencyCode: string;
        currencySymbol: string;
        timezone: string;
        locale: string;
        distanceUnit: string;
        supportEmail: string | null;
        taxRatePercent: number;
    }>;
}
