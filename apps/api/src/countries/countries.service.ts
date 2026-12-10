import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { Role } from '@prisma/client';

@Injectable()
export class CountriesService {
  constructor(private prisma: PrismaService) {}

  async createCountry(adminId: string, role: Role, data: any) {
    if (role !== Role.ADMIN) throw new ForbiddenException('Only admins can configure countries');
    
    const created = await this.prisma.countryConfig.create({
      data,
    });

    await this.prisma.auditLog.create({
      data: {
        actorId: adminId,
        action: 'CREATE_COUNTRY_CONFIG',
        entityId: created.id,
        entityType: 'CountryConfig',
        details: { code: created.code },
      },
    });

    return created;
  }

  async updateCountry(adminId: string, role: Role, id: string, data: any) {
    if (role !== Role.ADMIN) throw new ForbiddenException('Only admins can configure countries');

    const exists = await this.prisma.countryConfig.findUnique({ where: { id } });
    if (!exists) throw new NotFoundException('Country config not found');

    const updated = await this.prisma.countryConfig.update({
      where: { id },
      data,
    });

    await this.prisma.auditLog.create({
      data: {
        actorId: adminId,
        action: 'UPDATE_COUNTRY_CONFIG',
        entityId: id,
        entityType: 'CountryConfig',
        details: { code: updated.code, changes: data }
      }
    });

    return updated;
  }

  async getActiveCountries() {
    return this.prisma.countryConfig.findMany({
      where: { isActive: true },
      include: { serviceAreas: true }
    });
  }

  async getCountryByCode(code: string) {
    const country = await this.prisma.countryConfig.findUnique({
      where: { code },
      include: { serviceAreas: true }
    });
    if (!country) throw new NotFoundException('Country not found');
    return country;
  }
}
