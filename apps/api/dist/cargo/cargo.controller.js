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
import { Controller, Post, Body, Param, UseGuards, Get } from '@nestjs/common';
import { CargoService } from './cargo.service.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
let CargoController = class CargoController {
    cargoService;
    constructor(cargoService) {
        this.cargoService = cargoService;
    }
    async createCargoProfile(user, rideRequestId, body) {
        return this.cargoService.createCargoProfile(user.id, rideRequestId, body);
    }
    async checkCompatibility(id, categoryId) {
        return this.cargoService.checkCompatibility(id, categoryId);
    }
};
__decorate([
    Post(':rideRequestId'),
    __param(0, CurrentUser()),
    __param(1, Param('rideRequestId')),
    __param(2, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], CargoController.prototype, "createCargoProfile", null);
__decorate([
    Get(':id/compatibility/:categoryId'),
    __param(0, Param('id')),
    __param(1, Param('categoryId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], CargoController.prototype, "checkCompatibility", null);
CargoController = __decorate([
    UseGuards(JwtAuthGuard),
    Controller('v1/cargo'),
    __metadata("design:paramtypes", [CargoService])
], CargoController);
export { CargoController };
//# sourceMappingURL=cargo.controller.js.map