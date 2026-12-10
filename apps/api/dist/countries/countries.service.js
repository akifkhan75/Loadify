var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { Role } from '@prisma/client';
let CountriesService = class CountriesService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async createCountry(adminId, role, data) {
        if (role !== Role.ADMIN)
            throw new ForbiddenException('Only admins can configure countries');
        return this.prisma.countryConfig.create({
            data,
        });
    }
    async updateCountry(adminId, role, id, data) {
        if (role !== Role.ADMIN)
            throw new ForbiddenException('Only admins can configure countries');
        const exists = await this.prisma.countryConfig.findUnique({ where: { id } });
        if (!exists)
            throw new NotFoundException('Country config not found');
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
    async getCountryByCode(code) {
        const country = await this.prisma.countryConfig.findUnique({
            where: { code },
            include: { serviceAreas: true }
        });
        if (!country)
            throw new NotFoundException('Country not found');
        return country;
    }
};
CountriesService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [PrismaService])
], CountriesService);
export { CountriesService };
//# sourceMappingURL=countries.service.js.map