import { Controller, Post, Get, Param, Body, UseGuards, Headers, Req, BadRequestException, ParseUUIDPipe } from '@nestjs/common';
import { PaymentsService } from './payments.service.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { PermissionsGuard } from '../common/guards/permissions.guard.js';
import { AdminIpAllowlistGuard } from '../common/guards/admin-ip.guard.js';
import { MfaGuard } from '../common/guards/mfa.guard.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { RequirePermissions } from '../common/decorators/permissions.decorator.js';
import { Permissions } from '../common/permissions/permissions.js';
import { Role } from '@prisma/client';
import { CashCollectDto, CreatePaymentIntentDto } from './dto/payment.dto.js';


@Controller('v1/payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @UseGuards(JwtAuthGuard)
  @Post('intent')
  async createIntent(
    @CurrentUser() user: any,
    @Body() body: CreatePaymentIntentDto
  ) {
    return this.paymentsService.createPaymentIntent(user.id, body.shipmentId, body.method, body.amount);
  }

  @Post('webhook/:provider')
  async handleWebhook(
    @Param('provider') provider: string,
    @Headers('stripe-signature') stripeSig?: string,
    @Headers('x-signature') xSig?: string,
    @Req() req?: any,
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
    @Body() body: CashCollectDto
  ) {
    return this.paymentsService.recordCashCollection(body.shipmentId, user.id);
  }

  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard, AdminIpAllowlistGuard, MfaGuard)
  @Roles(Role.ADMIN)
  @RequirePermissions(Permissions.FINANCE_CASH_RECONCILE)
  @Post(':id/cash/reconcile')
  async reconcileCash(@CurrentUser() user: any, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.paymentsService.reconcileCashPayment(id, user.id);
  }

  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard, AdminIpAllowlistGuard, MfaGuard)
  @Roles(Role.ADMIN)
  @RequirePermissions(Permissions.FINANCE_CASH_RECONCILE)
  @Post(':id/cash/settle')
  async settleCash(@CurrentUser() user: any, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.paymentsService.settleCashPayment(id, user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Get('ledger')
  async getLedgerBalance(@CurrentUser() user: any) {
    const balance = await this.paymentsService.getLedgerBalance(user.id);
    return { balance };
  }
}
