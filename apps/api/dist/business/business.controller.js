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
import { Controller, Post, Get, Param, Body, UseGuards } from '@nestjs/common';
import { BusinessService } from './business.service.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
let BusinessController = class BusinessController {
    businessService;
    constructor(businessService) {
        this.businessService = businessService;
    }
    async uploadCsv(orgId, user, body) {
        return this.businessService.uploadShipmentsCsv(orgId, user.id, body.rows);
    }
    async getImports(orgId, user) {
        return this.businessService.getImportBatches(orgId, user.id);
    }
    async createRecurring(orgId, user, body) {
        return this.businessService.createRecurringTemplate(orgId, user.id, body.cronExpression, body.payloadTemplate);
    }
    async getRecurring(orgId, user) {
        return this.businessService.getRecurringTemplates(orgId, user.id);
    }
    async getShipments(orgId, user) {
        return this.businessService.getOrgShipments(orgId, user.id);
    }
};
__decorate([
    Post(':orgId/imports'),
    __param(0, Param('orgId')),
    __param(1, CurrentUser()),
    __param(2, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", Promise)
], BusinessController.prototype, "uploadCsv", null);
__decorate([
    Get(':orgId/imports'),
    __param(0, Param('orgId')),
    __param(1, CurrentUser()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], BusinessController.prototype, "getImports", null);
__decorate([
    Post(':orgId/recurring'),
    __param(0, Param('orgId')),
    __param(1, CurrentUser()),
    __param(2, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", Promise)
], BusinessController.prototype, "createRecurring", null);
__decorate([
    Get(':orgId/recurring'),
    __param(0, Param('orgId')),
    __param(1, CurrentUser()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], BusinessController.prototype, "getRecurring", null);
__decorate([
    Get(':orgId/shipments'),
    __param(0, Param('orgId')),
    __param(1, CurrentUser()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], BusinessController.prototype, "getShipments", null);
BusinessController = __decorate([
    Controller('v1/business'),
    UseGuards(JwtAuthGuard),
    __metadata("design:paramtypes", [BusinessService])
], BusinessController);
export { BusinessController };
//# sourceMappingURL=business.controller.js.map