import { CountriesService } from './countries.service.js';
export declare class CountriesController {
    private readonly countriesService;
    constructor(countriesService: CountriesService);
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
    createCountry(user: any, body: any): Promise<{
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
    updateCountry(id: string, user: any, body: any): Promise<{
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
