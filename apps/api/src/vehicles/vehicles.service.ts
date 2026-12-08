import { Injectable, ForbiddenException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { VehicleStatus, DocumentType } from '@prisma/client';
import { assertStoredFileUrl } from '../common/security/url-safety.js';

@Injectable()
export class VehiclesService {
  constructor(private prisma: PrismaService) {}

  async createVehicle(userId: string, data: any) {
    // If organizationId is provided, check if user is a member
    if (data.organizationId) {
      const membership = await this.prisma.organizationMembership.findUnique({
        where: {
          organizationId_accountId: {
            organizationId: data.organizationId,
            accountId: userId,
          },
        },
      });
      if (!membership) {
        throw new ForbiddenException('You must be a member of the organization to add a vehicle to it');
      }
    }

    return this.prisma.vehicle.create({
      data: {
        ownerId: userId,
        organizationId: data.organizationId || null,
        categoryId: data.categoryId,
        make: data.make,
        model: data.model,
        year: data.year,
        licensePlate: data.licensePlate,
        status: VehicleStatus.PENDING, // Prevent client from marking approved
      },
    });
  }

  async getMyVehicles(userId: string) {
    // Return vehicles owned by user or their organizations
    const memberships = await this.prisma.organizationMembership.findMany({
      where: { accountId: userId },
      select: { organizationId: true },
    });
    const orgIds = memberships.map((m) => m.organizationId);

    return this.prisma.vehicle.findMany({
      where: {
        OR: [{ ownerId: userId }, { organizationId: { in: orgIds } }],
      },
      include: { category: true, documents: true },
    });
  }

  async uploadDocument(userId: string, vehicleId: string, type: DocumentType, fileUrl: string, expiresAt: Date) {
    const safeFileUrl = assertStoredFileUrl(fileUrl);
    const vehicle = await this.prisma.vehicle.findUnique({ where: { id: vehicleId } });
    if (!vehicle) throw new NotFoundException('Vehicle not found');

    if (vehicle.ownerId !== userId) {
      // Check org membership
      if (!vehicle.organizationId) throw new ForbiddenException();
      const membership = await this.prisma.organizationMembership.findUnique({
        where: { organizationId_accountId: { organizationId: vehicle.organizationId, accountId: userId } },
      });
      if (!membership) throw new ForbiddenException();
    }

    return this.prisma.vehicleDocument.create({
      data: {
        vehicleId,
        documentType: type,
        fileUrl: safeFileUrl,
        expiresAt,
      },
    });
  }

  async approveVehicle(adminId: string, vehicleId: string) {
    // Overrides audited
    const vehicle = await this.prisma.vehicle.update({
      where: { id: vehicleId },
      data: { status: VehicleStatus.APPROVED },
    });

    await this.prisma.auditLog.create({
      data: {
        actorId: adminId,
        action: 'APPROVE_VEHICLE',
        entityId: vehicleId,
        entityType: 'Vehicle',
      },
    });

    return vehicle;
  }
}
