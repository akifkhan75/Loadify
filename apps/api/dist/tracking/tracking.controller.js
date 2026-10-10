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
import { Controller, Get, Post, Param, Body, UseGuards } from '@nestjs/common';
import { TrackingService } from './tracking.service.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
let TrackingController = class TrackingController {
    trackingService;
    constructor(trackingService) {
        this.trackingService = trackingService;
    }
    async getLatestLocation(user, id) {
        return this.trackingService.getLatestLocation(user.id, id);
    }
    async submitProofOfPickup(user, id, body) {
        return this.trackingService.submitProofOfPickup(user.id, id, body);
    }
    async submitProofOfDelivery(user, id, body) {
        return this.trackingService.submitProofOfDelivery(user.id, id, body);
    }
};
__decorate([
    Get('shipment/:id/location'),
    __param(0, CurrentUser()),
    __param(1, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], TrackingController.prototype, "getLatestLocation", null);
__decorate([
    Post('shipment/:id/pod/pickup'),
    __param(0, CurrentUser()),
    __param(1, Param('id')),
    __param(2, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], TrackingController.prototype, "submitProofOfPickup", null);
__decorate([
    Post('shipment/:id/pod/delivery'),
    __param(0, CurrentUser()),
    __param(1, Param('id')),
    __param(2, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], TrackingController.prototype, "submitProofOfDelivery", null);
TrackingController = __decorate([
    UseGuards(JwtAuthGuard),
    Controller('v1/tracking'),
    __metadata("design:paramtypes", [TrackingService])
], TrackingController);
export { TrackingController };
//# sourceMappingURL=tracking.controller.js.map