import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class ServiceAreasService {
  constructor(private prisma: PrismaService) {}

  async getActiveServiceAreas() {
    return this.prisma.serviceArea.findMany({
      where: { isActive: true },
    });
  }

  async createServiceArea(name: string, polygon?: any) {
    return this.prisma.serviceArea.create({
      data: {
        name,
        polygon,
      },
    });
  }
}
