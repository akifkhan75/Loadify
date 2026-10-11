var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { Injectable, BadRequestException, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { PaymentMethod, PaymentStatus, LedgerEntryType, OfferStatus, ShipmentStatus } from '@prisma/client';
import crypto from 'node:crypto';
let PaymentsService = class PaymentsService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    verifyWebhookSignature(payload, signature) {
        if (!signature)
            return false;
        const secret = process.env.STRIPE_WEBHOOK_SECRET || process.env.WEBHOOK_SECRET || 'whsec_loadify_test_secret_pakistan_2026';
        const payloadStr = typeof payload === 'string' ? payload : JSON.stringify(payload);
        if (signature.includes('v1=')) {
            const parts = signature.split(',').reduce((acc, item) => {
                const [k, v] = item.split('=');
                if (k && v)
                    acc[k.trim()] = v.trim();
                return acc;
            }, {});
            const v1 = parts['v1'];
            const timestamp = parts['t'];
            if (!v1)
                return false;
            if (timestamp) {
                const hmacWithTimestamp = crypto.createHmac('sha256', secret).update(`${timestamp}.${payloadStr}`).digest('hex');
                if (this.safeCompare(v1, hmacWithTimestamp))
                    return true;
            }
            const hmacPure = crypto.createHmac('sha256', secret).update(payloadStr).digest('hex');
            if (this.safeCompare(v1, hmacPure))
                return true;
        }
        const cleanSig = signature.startsWith('sha256=') ? signature.slice(7) : signature;
        const expected = crypto.createHmac('sha256', secret).update(payloadStr).digest('hex');
        return this.safeCompare(cleanSig, expected);
    }
    safeCompare(a, b) {
        if (!a || !b)
            return false;
        const bufA = Buffer.from(a, 'utf8');
        const bufB = Buffer.from(b, 'utf8');
        if (bufA.length !== bufB.length)
            return false;
        return crypto.timingSafeEqual(bufA, bufB);
    }
    async createPaymentIntent(userId, shipmentId, method, clientAmount) {
        const shipment = await this.prisma.shipment.findUnique({
            where: { id: shipmentId },
            include: {
                user: true,
                quote: true,
                offers: {
                    where: { status: OfferStatus.ACCEPTED },
                    include: {
                        versions: {
                            where: { isAccepted: true },
                        },
                    },
                },
            },
        });
        if (!shipment) {
            throw new NotFoundException('Shipment not found');
        }
        if (shipment.user.accountId !== userId) {
            throw new ForbiddenException('Not authorized for this shipment payment');
        }
        let authoritativeFare = null;
        const winningOffer = shipment.offers.find((o) => o.status === OfferStatus.ACCEPTED);
        const winningVersion = winningOffer?.versions.find((v) => v.isAccepted);
        if (winningVersion) {
            authoritativeFare = winningVersion.amount;
        }
        else if (shipment.quote) {
            authoritativeFare = shipment.quote.amount;
        }
        if (authoritativeFare !== null) {
            if (clientAmount !== undefined && clientAmount !== null && clientAmount !== authoritativeFare) {
                throw new BadRequestException(`Payment amount (${clientAmount}) does not match verified shipment fare (${authoritativeFare})`);
            }
        }
        else {
            if (!clientAmount || clientAmount <= 0) {
                throw new BadRequestException('Authoritative shipment fare could not be determined');
            }
            authoritativeFare = clientAmount;
        }
        const finalAmount = authoritativeFare;
        const existing = await this.prisma.payment.findUnique({ where: { shipmentId } });
        if (existing) {
            if (existing.status === PaymentStatus.CAPTURED)
                throw new BadRequestException('Payment already captured');
            return existing;
        }
        return this.prisma.payment.create({
            data: {
                shipmentId,
                method,
                amount: finalAmount,
                currency: 'PKR',
                providerId: method === PaymentMethod.ONLINE ? `pi_${Date.now()}` : null,
                clientSecret: method === PaymentMethod.ONLINE ? `sec_${Date.now()}` : null,
            },
        });
    }
    async handleWebhook(provider, payload, signature) {
        if (!signature)
            throw new BadRequestException('Missing signature');
        const isValid = this.verifyWebhookSignature(payload, signature);
        if (!isValid) {
            throw new BadRequestException('Invalid webhook signature');
        }
        const webhookId = payload.id;
        const existingWebhook = await this.prisma.webhookEvent.findUnique({ where: { id: webhookId } });
        if (existingWebhook)
            return { message: 'Already processed' };
        await this.prisma.webhookEvent.create({
            data: { id: webhookId, provider, type: payload.type, payload }
        });
        if (payload.type === 'payment_intent.succeeded') {
            const providerId = payload.data.object.id;
            const payment = await this.prisma.payment.findFirst({ where: { providerId } });
            if (!payment)
                throw new NotFoundException('Payment not found');
            if (payment.status !== PaymentStatus.CAPTURED) {
                await this.prisma.$transaction(async (tx) => {
                    await tx.payment.update({
                        where: { id: payment.id },
                        data: { status: PaymentStatus.CAPTURED }
                    });
                    await tx.ledgerEntry.create({
                        data: {
                            paymentId: payment.id,
                            type: LedgerEntryType.CHARGE,
                            amount: payment.amount,
                            description: 'Online payment capture'
                        }
                    });
                    const commission = Math.round(payment.amount * 0.2);
                    await tx.ledgerEntry.create({
                        data: {
                            paymentId: payment.id,
                            type: LedgerEntryType.COMMISSION,
                            amount: commission,
                            description: 'Platform commission'
                        }
                    });
                    const shipment = await tx.shipment.findUnique({ where: { id: payment.shipmentId }, include: { driver: true } });
                    if (shipment && shipment.driver) {
                        await tx.ledgerEntry.create({
                            data: {
                                accountId: shipment.driver.accountId,
                                paymentId: payment.id,
                                type: LedgerEntryType.DRIVER_EARNING,
                                amount: payment.amount - commission,
                                description: 'Driver online earning'
                            }
                        });
                    }
                });
            }
        }
        await this.prisma.webhookEvent.update({
            where: { id: webhookId },
            data: { processed: true }
        });
        return { received: true };
    }
    async recordCashCollection(shipmentId, driverAccountId) {
        const payment = await this.prisma.payment.findUnique({ where: { shipmentId } });
        if (!payment)
            throw new NotFoundException('Payment not found');
        if (payment.method !== PaymentMethod.CASH)
            throw new BadRequestException('Not a cash payment');
        if (payment.status === PaymentStatus.CAPTURED)
            throw new BadRequestException('Already captured');
        const shipment = await this.prisma.shipment.findUnique({ where: { id: shipmentId }, include: { driver: true } });
        if (!shipment || shipment.driver?.accountId !== driverAccountId)
            throw new BadRequestException('Unauthorized driver');
        if (shipment.status !== ShipmentStatus.DELIVERED) {
            throw new BadRequestException('Cash payment can only be collected after shipment is delivered');
        }
        return this.prisma.$transaction(async (tx) => {
            const updated = await tx.payment.update({
                where: { id: payment.id },
                data: { status: PaymentStatus.CAPTURED }
            });
            const commission = Math.round(payment.amount * 0.2);
            await tx.ledgerEntry.create({
                data: {
                    accountId: driverAccountId,
                    paymentId: payment.id,
                    type: LedgerEntryType.COMMISSION,
                    amount: -commission,
                    description: 'Platform commission deduction for cash job'
                }
            });
            return updated;
        });
    }
    async getLedgerBalance(accountId) {
        const entries = await this.prisma.ledgerEntry.findMany({
            where: { accountId }
        });
        return entries.reduce((acc, entry) => acc + entry.amount, 0);
    }
};
PaymentsService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [PrismaService])
], PaymentsService);
export { PaymentsService };
//# sourceMappingURL=payments.service.js.map