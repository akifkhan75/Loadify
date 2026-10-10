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
import { Controller, Post, Get, Body, Param, UseGuards } from '@nestjs/common';
import { VerificationsService } from './verifications.service.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { Role } from '@prisma/client';
let VerificationsController = class VerificationsController {
    verificationsService;
    constructor(verificationsService) {
        this.verificationsService = verificationsService;
    }
    async submitDocument(user, body) {
        return this.verificationsService.submitDocument(user.id, body.documentType, body.fileUrl);
    }
    async getMyDocuments(user) {
        return this.verificationsService.getMyDocuments(user.id);
    }
    async reviewDocument(admin, id, body) {
        return this.verificationsService.reviewDocument(admin.id, id, body.status, body.reason);
    }
};
__decorate([
    Post(),
    __param(0, CurrentUser()),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], VerificationsController.prototype, "submitDocument", null);
__decorate([
    Get('me'),
    __param(0, CurrentUser()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], VerificationsController.prototype, "getMyDocuments", null);
__decorate([
    Roles(Role.ADMIN),
    Post(':id/review'),
    __param(0, CurrentUser()),
    __param(1, Param('id')),
    __param(2, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], VerificationsController.prototype, "reviewDocument", null);
VerificationsController = __decorate([
    UseGuards(JwtAuthGuard, RolesGuard),
    Controller('v1/verifications'),
    __metadata("design:paramtypes", [VerificationsService])
], VerificationsController);
export { VerificationsController };
//# sourceMappingURL=verifications.controller.js.map