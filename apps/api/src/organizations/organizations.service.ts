import { Injectable, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { OrgRole } from '@prisma/client';

@Injectable()
export class OrganizationsService {
  constructor(private prisma: PrismaService) {}

  async createOrganization(userId: string, name: string, taxId?: string) {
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

  /** The caller's own memberships; never accepts an account id from the client. */
  async listMyOrganizations(userId: string) {
    const memberships = await this.prisma.organizationMembership.findMany({
      where: { accountId: userId },
      include: { organization: { select: { id: true, name: true, taxId: true } } },
      orderBy: { createdAt: 'asc' },
    });
    return memberships.map((m) => ({
      id: m.organization.id,
      name: m.organization.name,
      taxId: m.organization.taxId ?? undefined,
      role: m.role,
    }));
  }

  async getOrganization(orgId: string, userId: string) {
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

  async addMember(orgId: string, ownerId: string, newMemberId: string, role: OrgRole = OrgRole.MEMBER) {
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

    if (role === OrgRole.OWNER && ownerMembership.role !== OrgRole.OWNER) {
      throw new ForbiddenException('Only owners can grant the owner role');
    }

    return this.prisma.organizationMembership.create({
      data: {
        organizationId: orgId,
        accountId: newMemberId,
        role,
      },
    });
  }
}
