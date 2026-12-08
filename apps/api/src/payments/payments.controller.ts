import { Controller, Post, Get, Param, Body, UseGuards, Headers, Req, BadRequestException, RawBodyRequest } from '@nestjs/common';
import { PaymentsService } from './payments.service.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { PaymentMethod } from '@prisma/client';
import type { Request } from 'express';

@Controller('v1/payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @UseGuards(JwtAuthGuard)
  @Post('intent')
  async createIntent(
    @CurrentUser() user: any,
    @Body() body: { shipmentId: string; method: PaymentMethod; amount?: number }
  ) {
    return this.paymentsService.createPaymentIntent(user.id, body.shipmentId, body.method, body.amount);
  }

  @Post('webhook/:provider')
  async handleWebhook(
    @Param('provider') provider: string,
    @Headers('stripe-signature') stripeSig?: string,
    @Headers('x-signature') xSig?: string,
    @Req() req?: RawBodyRequest<Request>,
    @Body() parsedPayload?: any,
  ) {
    const signature = stripeSig || xSig;
    if (!signature) {
      throw new BadRequestException('Missing signature');
    }
    // Use rawBody for signature verification (critical for Stripe HMAC),
    // fall back to parsed body for non-Stripe providers.
    const rawBody = req?.rawBody;
    return this.paymentsService.handleWebhook(provider, parsedPayload, signature, rawBody);
  }

  @UseGuards(JwtAuthGuard)
  @Post('cash-collect')
  async collectCash(
    @CurrentUser() user: any,
    @Body() body: { shipmentId: string }
  ) {
    return this.paymentsService.recordCashCollection(body.shipmentId, user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Get('ledger')
  async getLedgerBalance(@CurrentUser() user: any) {
    const balance = await this.paymentsService.getLedgerBalance(user.id);
    return { balance };
  }
}
