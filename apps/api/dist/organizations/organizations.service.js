var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { Injectable, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { OrgRole } from '@prisma/client';
let OrganizationsService = class OrganizationsService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async createOrganization(userId, name, taxId) {
        return this.prisma.organization.create({
            data: {
                name,
                taxId,
                members: {
                    create: {
                        accountId: userId,
                        role: OrgRole.OWNER,
                    },
                },
            },
            include: {
                members: true,
            },
        });
    }
    async getOrganization(orgId, userId) {
        const membership = await this.prisma.organizationMembership.findUnique({
            where: {
                organizationId_accountId: {
                    organizationId: orgId,
                    accountId: userId,
                },
            },
        });
        if (!membership) {
            throw new ForbiddenException('You are not a member of this organization');
        }
        return this.prisma.organization.findUnique({
            where: { id: orgId },
            include: {
                members: {
                    include: {
                        account: { select: { id: true, firstName: true, lastName: true, role: true } },
                    },
                },
            },
        });
    }
    async addMember(orgId, ownerId, newMemberId, role = OrgRole.MEMBER) {
        const ownerMembership = await this.prisma.organizationMembership.findUnique({
            where: {
                organizationId_accountId: {
                    organizationId: orgId,
                    accountId: ownerId,
                },
            },
        });
        if (!ownerMembership || (ownerMembership.role !== OrgRole.OWNER && ownerMembership.role !== OrgRole.ADMIN)) {
            throw new ForbiddenException('Only owners and admins can add members');
        }
        return this.prisma.organizationMembership.create({
            data: {
                organizationId: orgId,
                accountId: newMemberId,
                role,
            },
        });
    }
};
OrganizationsService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [PrismaService])
], OrganizationsService);
export { OrganizationsService };
//# sourceMappingURL=organizations.service.js.map