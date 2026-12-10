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
import { Controller, Post, Get, Param, Body, UseGuards, Headers, BadRequestException } from '@nestjs/common';
import { PaymentsService } from './payments.service.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
let PaymentsController = class PaymentsController {
    paymentsService;
    constructor(paymentsService) {
        this.paymentsService = paymentsService;
    }
    async createIntent(user, body) {
        return this.paymentsService.createPaymentIntent(user.id, body.shipmentId, body.method, body.amount);
    }
    async handleWebhook(provider, stripeSig, xSig, payload) {
        const signature = stripeSig || xSig;
        if (!signature) {
            throw new BadRequestException('Missing signature');
        }
        return this.paymentsService.handleWebhook(provider, payload, signature);
    }
    async collectCash(user, body) {
        return this.paymentsService.recordCashCollection(body.shipmentId, user.id);
    }
    async getLedgerBalance(user) {
        const balance = await this.paymentsService.getLedgerBalance(user.id);
        return { balance };
    }
};
__decorate([
    UseGuards(JwtAuthGuard),
    Post('intent'),
    __param(0, CurrentUser()),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], PaymentsController.prototype, "createIntent", null);
__decorate([
    Post('webhook/:provider'),
    __param(0, Param('provider')),
    __param(1, Headers('stripe-signature')),
    __param(2, Headers('x-signature')),
    __param(3, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, Object]),
    __metadata("design:returntype", Promise)
], PaymentsController.prototype, "handleWebhook", null);
__decorate([
    UseGuards(JwtAuthGuard),
    Post('cash-collect'),
    __param(0, CurrentUser()),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], PaymentsController.prototype, "collectCash", null);
__decorate([
    UseGuards(JwtAuthGuard),
    Get('ledger'),
    __param(0, CurrentUser()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], PaymentsController.prototype, "getLedgerBalance", null);
PaymentsController = __decorate([
    Controller('v1/payments'),
    __metadata("design:paramtypes", [PaymentsService])
], PaymentsController);
export { PaymentsController };
//# sourceMappingURL=payments.controller.js.map