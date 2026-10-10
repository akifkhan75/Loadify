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
import { Controller, Post, Body, Param, UseGuards } from '@nestjs/common';
import { ShipmentsService } from './shipments.service.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
let ShipmentsController = class ShipmentsController {
    shipmentsService;
    constructor(shipmentsService) {
        this.shipmentsService = shipmentsService;
    }
    async createShipment(user, body) {
        return this.shipmentsService.createShipment(user.id, body);
    }
    async requestQuote(user, id) {
        return this.shipmentsService.requestQuote(user.id, id);
    }
    async confirmShipment(user, id) {
        return this.shipmentsService.confirmShipment(user.id, id);
    }
    async saveLocation(user, body) {
        return this.shipmentsService.saveLocation(user.id, body);
    }
};
__decorate([
    Post(),
    __param(0, CurrentUser()),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], ShipmentsController.prototype, "createShipment", null);
__decorate([
    Post(':id/quote'),
    __param(0, CurrentUser()),
    __param(1, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], ShipmentsController.prototype, "requestQuote", null);
__decorate([
    Post(':id/confirm'),
    __param(0, CurrentUser()),
    __param(1, Param('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], ShipmentsController.prototype, "confirmShipment", null);
__decorate([
    Post('locations'),
    __param(0, CurrentUser()),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], ShipmentsController.prototype, "saveLocation", null);
ShipmentsController = __decorate([
    UseGuards(JwtAuthGuard),
    Controller('v1/shipments'),
    __metadata("design:paramtypes", [ShipmentsService])
], ShipmentsController);
export { ShipmentsController };
//# sourceMappingURL=shipments.controller.js.map