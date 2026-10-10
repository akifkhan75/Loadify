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
import { Controller, Post, Get, Patch, Param, Body, UseGuards } from '@nestjs/common';
import { SupportService } from './support.service.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
let SupportController = class SupportController {
    supportService;
    constructor(supportService) {
        this.supportService = supportService;
    }
    async createCase(user, body) {
        return this.supportService.createCase(user.id, body);
    }
    async getCases(user) {
        return this.supportService.getCases(user.id, user.role);
    }
    async updateCase(caseId, user, body) {
        return this.supportService.updateCase(user.id, user.role, caseId, body);
    }
    async createReview(user, body) {
        return this.supportService.createReview(user.id, body);
    }
    async moderateReview(reviewId, user, body) {
        return this.supportService.moderateReview(user.id, user.role, reviewId, body);
    }
};
__decorate([
    Post('cases'),
    __param(0, CurrentUser()),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], SupportController.prototype, "createCase", null);
__decorate([
    Get('cases'),
    __param(0, CurrentUser()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], SupportController.prototype, "getCases", null);
__decorate([
    Patch('cases/:id'),
    __param(0, Param('id')),
    __param(1, CurrentUser()),
    __param(2, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", Promise)
], SupportController.prototype, "updateCase", null);
__decorate([
    Post('reviews'),
    __param(0, CurrentUser()),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], SupportController.prototype, "createReview", null);
__decorate([
    Patch('reviews/:id/moderate'),
    __param(0, Param('id')),
    __param(1, CurrentUser()),
    __param(2, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", Promise)
], SupportController.prototype, "moderateReview", null);
SupportController = __decorate([
    Controller('v1/support'),
    UseGuards(JwtAuthGuard),
    __metadata("design:paramtypes", [SupportService])
], SupportController);
export { SupportController };
//# sourceMappingURL=support.controller.js.map