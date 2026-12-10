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
import { OffersService } from './offers.service.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
let OffersController = class OffersController {
    offersService;
    constructor(offersService) {
        this.offersService = offersService;
    }
    async getDriverOffers(user) {
        return this.offersService.getDriverOffers(user.id);
    }
    async driverCounterOffer(user, id, body) {
        return this.offersService.driverCounterOffer(user.id, id, body.amount, body.terms);
    }
    async driverAcceptOffer(user, id) {
        return this.offersService.driverAcceptOffer(user.id, id);
    }
    async userAcceptOffer(user, id) {
        return this.offersService.userAcceptOffer(user.id, id);
    }
};
__decorate([
    Get('driver'),
    __param(0, CurrentUser()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], OffersController.prototype, "getDriverOffers", null);
__decorate([
    Post(':id/driver-counter'),
    __param(0, CurrentUser()),
    __param(1, Param('id')),
    __param(2, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], OffersController.prototype, "driverCounterOffer", null);
__decorate([
    Post(':id/driver-accept'),
    __param(0, CurrentUser()),
    __param(1, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], OffersController.prototype, "driverAcceptOffer", null);
__decorate([
    Post(':id/user-accept'),
    __param(0, CurrentUser()),
    __param(1, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], OffersController.prototype, "userAcceptOffer", null);
OffersController = __decorate([
    UseGuards(JwtAuthGuard),
    Controller('v1/offers'),
    __metadata("design:paramtypes", [OffersService])
], OffersController);
export { OffersController };
//# sourceMappingURL=offers.controller.js.map