var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
import { Controller, Get, Post, Body, UseGuards } from '@nestjs/common';
import { ServiceAreasService } from './service-areas.service.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { Role } from '@prisma/client';
let ServiceAreasController = class ServiceAreasController {
    serviceAreasService;
    constructor(serviceAreasService) {
        this.serviceAreasService = serviceAreasService;
    }
    async getActiveServiceAreas() {
        return this.serviceAreasService.getActiveServiceAreas();
    }
    async createServiceArea(body) {
        return this.serviceAreasService.createServiceArea(body.name, body.polygon);
    }
};
__decorate([
    Get(),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], ServiceAreasController.prototype, "getActiveServiceAreas", null);
__decorate([
    UseGuards(JwtAuthGuard, RolesGuard),
    Roles(Role.ADMIN),
    Post(),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], ServiceAreasController.prototype, "createServiceArea", null);
ServiceAreasController = __decorate([
    Controller('v1/service-areas'),
    __metadata("design:paramtypes", [ServiceAreasService])
], ServiceAreasController);
export { ServiceAreasController };
//# sourceMappingURL=service-areas.controller.js.map