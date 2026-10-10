import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CargoType } from '@prisma/client';

@Injectable()
export class CargoService {
  constructor(private prisma: PrismaService) {}

  async createCargoProfile(userId: string, rideRequestId: string, data: any) {
    const ride = await this.prisma.rideRequest.findUnique({ 
      where: { id: rideRequestId },
      include: { user: true }
    });
    if (!ride) throw new NotFoundException('Ride request not found');
    if (ride.user.accountId !== userId) throw new ForbiddenException('Not authorized to add cargo to this ride');

    return this.prisma.cargoProfile.create({
      data: {
        rideRequestId,
        weight: data.weight,
        length: data.length,
        width: data.width,
        height: data.height,
        cargoType: data.cargoType || CargoType.GENERAL,
        description: data.description,
      },
    });
  }

  async checkCompatibility(cargoProfileId: string, vehicleCategoryId: string) {
    const cargo = await this.prisma.cargoProfile.findUnique({ where: { id: cargoProfileId } });
    const category = await this.prisma.vehicleCategory.findUnique({ where: { id: vehicleCategoryId } });

    if (!cargo || !category) throw new NotFoundException();

    // Check payload bounds
    if (cargo.weight > category.maxPayloadCapacity) {
      return { compatible: false, reason: 'Weight exceeds maximum capacity' };
    }
    
    // Dimension checks (if dimensions exist on both)
    if (cargo.length && category.dimensionLength && cargo.length > category.dimensionLength) {
      return { compatible: false, reason: 'Cargo length exceeds vehicle capacity' };
    }

    return { compatible: true };
  }
}
