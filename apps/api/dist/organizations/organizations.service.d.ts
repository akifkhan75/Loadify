import { PrismaService } from '../prisma/prisma.service.js';
import { OrgRole } from '@prisma/client';
export declare class OrganizationsService {
    private prisma;
    constructor(prisma: PrismaService);
    createOrganization(userId: string, name: string, taxId?: string): Promise<{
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
    getOrganization(orgId: string, userId: string): Promise<({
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
    addMember(orgId: string, ownerId: string, newMemberId: string, role?: OrgRole): Promise<{
        role: import("@prisma/client").$Enums.OrgRole;
        id: string;
        createdAt: Date;
        updatedAt: Date;
        accountId: string;
        organizationId: string;
    }>;
}
