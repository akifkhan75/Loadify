import { Controller, Post, Get, Param, Body, UseGuards, Headers, Request } from '@nestjs/common';
import { PaymentsService } from './payments.service.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { PaymentMethod } from '@prisma/client';

@Controller('v1/payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @UseGuards(JwtAuthGuard)
  @Post('intent')
  async createIntent(
    @CurrentUser() user: any,
    @Body() body: { shipmentId: string; method: PaymentMethod; amount: number }
  ) {
    return this.paymentsService.createPaymentIntent(body.shipmentId, body.method, body.amount);
  }

  @Post('webhook/:provider')
  async handleWebhook(
    @Param('provider') provider: string,
    @Headers('stripe-signature') signature: string, // example sig header
    @Body() payload: any
  ) {
    // Note: in a real app you'd use raw body.
    return this.paymentsService.handleWebhook(provider, payload, signature || 'test-sig');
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
