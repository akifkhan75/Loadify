import { Injectable, BadRequestException, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { PaymentMethod, PaymentStatus, LedgerEntryType, OfferStatus, ShipmentStatus } from '@prisma/client';
import crypto from 'node:crypto';
import { createPaymentProvider, type PaymentProvider } from './providers/payment-provider.js';

@Injectable()
export class PaymentsService {
  private readonly provider: PaymentProvider = createPaymentProvider();

  constructor(private prisma: PrismaService) {}

  /** Maximum webhook timestamp age in seconds (5 minutes). */
  private static readonly WEBHOOK_TIMESTAMP_TOLERANCE_SEC = 300;

  verifyWebhookSignature(payloadBytes: string | Buffer, signature: string): boolean {
    if (!signature) return false;
    const secret = process.env.STRIPE_WEBHOOK_SECRET || process.env.WEBHOOK_SECRET;
    if (!secret) {
      throw new BadRequestException('Webhook secret is not configured');
    }
    // payloadBytes MUST be the raw HTTP body (string or Buffer), not a re-serialized object.
    const payloadStr = typeof payloadBytes === 'string' ? payloadBytes : payloadBytes.toString('utf8');

    // Support Stripe format: t=timestamp,v1=hash
    if (signature.includes('v1=')) {
      const parts = signature.split(',').reduce<Record<string, string>>((acc, item) => {
        const [k, v] = item.split('=');
        if (k && v) acc[k.trim()] = v.trim();
        return acc;
      }, {});

      const v1 = parts['v1'];
      const timestamp = parts['t'];
      if (!v1) return false;

      if (timestamp) {
        // Enforce timestamp tolerance to prevent replay attacks
        const ts = parseInt(timestamp, 10);
        const now = Math.floor(Date.now() / 1000);
        if (isNaN(ts) || Math.abs(now - ts) > PaymentsService.WEBHOOK_TIMESTAMP_TOLERANCE_SEC) {
          return false;
        }
        const hmacWithTimestamp = crypto.createHmac('sha256', secret).update(`${timestamp}.${payloadStr}`).digest('hex');
        if (this.safeCompare(v1, hmacWithTimestamp)) return true;
      }

      // If no timestamp provided in Stripe format, reject (timestamp is mandatory for Stripe).
      return false;
    }

    const cleanSig = signature.startsWith('sha256=') ? signature.slice(7) : signature;
    const expected = crypto.createHmac('sha256', secret).update(payloadStr).digest('hex');
    return this.safeCompare(cleanSig, expected);
  }

  private safeCompare(a: string, b: string): boolean {
    if (!a || !b) return false;
    const bufA = Buffer.from(a, 'utf8');
    const bufB = Buffer.from(b, 'utf8');
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  }

  async createPaymentIntent(
    userId: string,
    shipmentId: string,
    method: PaymentMethod,
    clientAmount?: number,
  ) {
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

    // Role / Tenant authorization: only booking creator can create payment intent
    if (shipment.user.accountId !== userId) {
      throw new ForbiddenException('Not authorized for this shipment payment');
    }

    // Determine authoritative fare
    let authoritativeFare: number | null = null;
    const winningOffer = shipment.offers.find((o) => o.status === OfferStatus.ACCEPTED);
    const winningVersion = winningOffer?.versions.find((v) => v.isAccepted);

    if (winningVersion) {
      authoritativeFare = winningVersion.amount;
    } else if (shipment.quote) {
      authoritativeFare = shipment.quote.amount;
    }

    if (authoritativeFare !== null) {
      if (clientAmount !== undefined && clientAmount !== null && clientAmount !== authoritativeFare) {
        throw new BadRequestException(
          `Payment amount (${clientAmount}) does not match verified shipment fare (${authoritativeFare})`
        );
      }
    } else {
      // INVARIANT: Never trust a client-supplied fare as the authoritative amount.
      // If no quote or accepted offer exists, the shipment is not ready for payment.
      throw new BadRequestException(
        'Authoritative shipment fare could not be determined — a quote or accepted offer is required before payment',
      );
    }

    const finalAmount = authoritativeFare;

    const existing = await this.prisma.payment.findUnique({ where: { shipmentId } });
    if (existing) {
      if (existing.status === PaymentStatus.CAPTURED) throw new BadRequestException('Payment already captured');
      return existing;
    }

    // Derive currency from the quote or accepted offer — never hardcode
    const currency = shipment.quote?.currency
      || winningVersion?.currency
      || (await this.getDefaultCurrency());

    let providerId: string | null = null;
    let clientSecret: string | null = null;
    if (method === PaymentMethod.ONLINE) {
      const intent = await this.provider.createIntent({
        amount: finalAmount,
        currency,
        shipmentId,
      });
      providerId = intent.providerId;
      clientSecret = intent.clientSecret;
    }

    let payment;
    try {
      payment = await this.prisma.payment.create({
        data: {
          shipmentId,
          method,
          amount: finalAmount,
          currency,
          providerId,
          clientSecret,
        },
      });
    } catch (err: any) {
      // Concurrent request created it first (shipmentId is unique): behave idempotently.
      if (err?.code === 'P2002') {
        const winner = await this.prisma.payment.findUnique({ where: { shipmentId } });
        if (winner) return winner;
      }
      throw err;
    }

    await this.prisma.auditLog.create({
      data: {
        actorId: userId,
        action: 'PAYMENT_INTENT_CREATED',
        entityId: payment.id,
        entityType: 'Payment',
        details: { method, amount: finalAmount, provider: this.provider.name },
      },
    });

    return payment;
  }

  async handleWebhook(provider: string, parsedPayload: any, signature: string, rawBody?: Buffer) {
    if (!signature) throw new BadRequestException('Missing signature');

    // Use raw body for HMAC verification; fall back to parsed payload only for non-Stripe
    const bodyForVerification = rawBody || (typeof parsedPayload === 'string' ? parsedPayload : JSON.stringify(parsedPayload));
    const isValid = this.verifyWebhookSignature(bodyForVerification, signature);
    if (!isValid) {
      throw new BadRequestException('Invalid webhook signature');
    }

    const webhookId = parsedPayload.id;
    if (!webhookId) throw new BadRequestException('Missing webhook event id');

    const existingWebhook = await this.prisma.webhookEvent.findUnique({ where: { id: webhookId } });
    if (existingWebhook?.processed) return { message: 'Already processed' };

    // Create webhook record as UNPROCESSED (or skip if already created but not processed — retry case)
    if (!existingWebhook) {
      try {
        await this.prisma.webhookEvent.create({
          data: { id: webhookId, provider, type: parsedPayload.type, payload: parsedPayload, processed: false }
        });
      } catch (err: any) {
        // A concurrent delivery of the same event inserted it first; capture below is itself idempotent.
        if (err?.code !== 'P2002') throw err;
      }
    }

    // Process FIRST, mark AFTER — so retries can re-process on failure
    if (parsedPayload.type === 'payment_intent.succeeded') {
      const providerId = parsedPayload.data?.object?.id;
      if (!providerId) throw new BadRequestException('Missing provider payment id in webhook payload');

      const payment = await this.prisma.payment.findFirst({ where: { providerId } });
      if (!payment) throw new NotFoundException('Payment not found for provider id');

      if (payment.status !== PaymentStatus.CAPTURED) {
        // Look up commission rate from CountryConfig via shipment's currency
        const commissionRate = await this.getCommissionRate(payment.shipmentId);

        await this.prisma.$transaction(async (tx) => {
          // Single winner: a concurrent delivery (even with a different event id) must not double-post the ledger.
          const claimed = await tx.payment.updateMany({
            where: { id: payment.id, status: { not: PaymentStatus.CAPTURED } },
            data: { status: PaymentStatus.CAPTURED },
          });
          if (claimed.count === 0) return;

          await tx.ledgerEntry.create({
            data: {
              paymentId: payment.id,
              type: LedgerEntryType.CHARGE,
              amount: payment.amount,
              description: 'Online payment capture'
            }
          });

          const commission = Math.round(payment.amount * commissionRate);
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

    // Mark as processed AFTER successful processing
    await this.prisma.webhookEvent.update({
      where: { id: webhookId },
      data: { processed: true }
    });

    return { received: true };
  }

  async recordCashCollection(shipmentId: string, driverAccountId: string) {
    const payment = await this.prisma.payment.findUnique({ where: { shipmentId } });
    if (!payment) throw new NotFoundException('Payment not found');
    if (payment.method !== PaymentMethod.CASH) throw new BadRequestException('Not a cash payment');
    if (payment.status !== PaymentStatus.PENDING) {
      throw new BadRequestException(`Cash collection not allowed in status: ${payment.status}`);
    }

    const shipment = await this.prisma.shipment.findUnique({ where: { id: shipmentId }, include: { driver: true } });
    if (!shipment || shipment.driver?.accountId !== driverAccountId) throw new BadRequestException('Unauthorized driver');

    if (shipment.status !== ShipmentStatus.DELIVERED) {
      throw new BadRequestException('Cash payment can only be collected after shipment is delivered');
    }

    return this.prisma.payment.update({
      where: { id: payment.id },
      data: { status: PaymentStatus.CASH_COLLECTED },
    });
  }

  async reconcileCashPayment(paymentId: string, actorId: string) {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: { shipment: { include: { driver: true } } },
    });
    if (!payment) throw new NotFoundException('Payment not found');
    if (payment.method !== PaymentMethod.CASH) throw new BadRequestException('Not a cash payment');
    if (payment.status !== PaymentStatus.CASH_COLLECTED) {
      throw new BadRequestException(`Reconciliation requires CASH_COLLECTED status, got: ${payment.status}`);
    }

    const driverAccountId = payment.shipment?.driver?.accountId;
    if (!driverAccountId) {
      throw new BadRequestException('Cannot reconcile a cash payment without an assigned driver');
    }

    const commissionRate = await this.getCommissionRate(payment.shipmentId);
    const commission = Math.round(payment.amount * commissionRate);

    return this.prisma.$transaction(async (tx) => {
      const claimed = await tx.payment.updateMany({
        where: { id: payment.id, status: PaymentStatus.CASH_COLLECTED },
        data: { status: PaymentStatus.RECONCILED },
      });
      if (claimed.count === 0) {
        throw new BadRequestException('Payment was already reconciled or changed state');
      }

      await tx.ledgerEntry.create({
        data: {
          accountId: driverAccountId,
          paymentId: payment.id,
          type: LedgerEntryType.COMMISSION,
          amount: -commission,
          description: 'Platform commission deduction for cash job',
        },
      });

      await tx.auditLog.create({
        data: {
          actorId,
          action: 'CASH_PAYMENT_RECONCILED',
          entityId: payment.id,
          entityType: 'Payment',
          details: { amount: payment.amount, commission, driverAccountId },
        },
      });

      return tx.payment.findUniqueOrThrow({ where: { id: payment.id } });
    });
  }

  async settleCashPayment(paymentId: string, actorId: string) {
    const payment = await this.prisma.payment.findUnique({ where: { id: paymentId } });
    if (!payment) throw new NotFoundException('Payment not found');
    if (payment.status !== PaymentStatus.RECONCILED) {
      throw new BadRequestException(`Settlement requires RECONCILED status, got: ${payment.status}`);
    }

    const claimed = await this.prisma.payment.updateMany({
      where: { id: paymentId, status: PaymentStatus.RECONCILED },
      data: { status: PaymentStatus.SETTLED },
    });
    if (claimed.count === 0) {
      throw new BadRequestException('Payment was already settled or changed state');
    }
    await this.prisma.auditLog.create({
      data: {
        actorId,
        action: 'CASH_PAYMENT_SETTLED',
        entityId: paymentId,
        entityType: 'Payment',
        details: { amount: payment.amount },
      },
    });
    return this.prisma.payment.findUniqueOrThrow({ where: { id: paymentId } });
  }

  async getLedgerBalance(accountId: string) {
    const entries = await this.prisma.ledgerEntry.findMany({
      where: { accountId }
    });

    return entries.reduce((acc, entry) => acc + entry.amount, 0);
  }

  /**
   * Look up the default currency from the first active CountryConfig.
   * Falls back to 'PKR' only as a last resort when no config exists.
   */
  private async getDefaultCurrency(): Promise<string> {
    const config = await this.prisma.countryConfig.findFirst({
      where: { isActive: true },
      select: { currencyCode: true },
    });
    return config?.currencyCode ?? 'PKR';
  }

  /**
   * Derive the commission rate for a shipment from its service area's
   * CountryConfig taxRatePercent field. Falls back to 20% when unconfigured.
   *
   * TODO: Replace taxRatePercent with a dedicated commissionPercent field
   * on CountryConfig or a separate CommissionConfig model.
   */
  private async getCommissionRate(shipmentId: string): Promise<number> {
    const shipment = await this.prisma.shipment.findUnique({
      where: { id: shipmentId },
      select: { quote: { select: { currency: true } } },
    });
    if (shipment?.quote?.currency) {
      const config = await this.prisma.countryConfig.findFirst({
        where: { currencyCode: shipment.quote.currency, isActive: true },
      });
      if (config) {
        // taxRatePercent is a percentage (e.g. 20 for 20%); convert to fraction
        return config.taxRatePercent / 100;
      }
    }
    return 0.2; // Fallback — should be replaced with explicit config requirement
  }
}
