import { OrganizationsService } from './organizations.service.js';
import { OrgRole } from '@prisma/client';
export declare class OrganizationsController {
    private readonly organizationsService;
    constructor(organizationsService: OrganizationsService);
    createOrg(user: any, body: {
        name: string;
        taxId?: string;
    }): Promise<{
        members: {
            role: import("@prisma/client").$Enums.OrgRole;
            id: string;
            createdAt: Date;
            updatedAt: Date;
            accountId: string;
            organizationId: string;
        }[];
    } & {
        id: string;
        createdAt: Date;
        updatedAt: Date;
        name: string;
        taxId: string | null;
        isVerified: boolean;
    }>;
    getOrg(user: any, id: string): Promise<({
        members: ({
            account: {
                role: import("@prisma/client").$Enums.Role;
                firstName: string | null;
                lastName: string | null;
                id: string;
            };
        } & {
            role: import("@prisma/client").$Enums.OrgRole;
            id: string;
            createdAt: Date;
            updatedAt: Date;
            accountId: string;
            organizationId: string;
        })[];
    } & {
        id: string;
        createdAt: Date;
        updatedAt: Date;
        name: string;
        taxId: string | null;
        isVerified: boolean;
    }) | null>;
    addMember(user: any, id: string, body: {
        accountId: string;
        role?: OrgRole;
    }): Promise<{
        role: import("@prisma/client").$Enums.OrgRole;
        id: string;
        createdAt: Date;
        updatedAt: Date;
        accountId: string;
        organizationId: string;
    }>;
}
