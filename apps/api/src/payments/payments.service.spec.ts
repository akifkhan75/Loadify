import { Test, TestingModule } from '@nestjs/testing';
import { PaymentsService } from './payments.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { BadRequestException, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PaymentMethod, PaymentStatus, LedgerEntryType, OfferStatus, ShipmentStatus } from '@prisma/client';
import crypto from 'node:crypto';

describe('PaymentsService', () => {
  let service: PaymentsService;
  let prisma: Record<string, any>;

  const WEBHOOK_SECRET = 'ci-test-webhook-secret-value';

  const mockUserProfile = { id: 'up-1', accountId: 'acc-user-1' };
  const mockDriverProfile = { id: 'dp-1', accountId: 'acc-driver-1' };

  const mockShipment = {
    id: 'ship-1',
    userId: 'up-1',
    driverId: 'dp-1',
    status: ShipmentStatus.DELIVERED,
    user: mockUserProfile,
    driver: mockDriverProfile,
    quote: { amount: 500000, currency: 'PKR' },
    offers: [],
  };

  const mockPayment = {
    id: 'pay-1',
    shipmentId: 'ship-1',
    method: PaymentMethod.ONLINE,
    amount: 500000,
    currency: 'PKR',
    status: PaymentStatus.PENDING,
    providerId: 'pi_123',
  };

  let txMock: Record<string, any>;

  beforeEach(async () => {
    process.env.WEBHOOK_SECRET = WEBHOOK_SECRET;

    txMock = {
      payment: { update: vi.fn(), updateMany: vi.fn().mockResolvedValue({ count: 1 }), findUniqueOrThrow: vi.fn() },
      auditLog: { create: vi.fn().mockResolvedValue({}) },
      ledgerEntry: { create: vi.fn() },
      shipment: { findUnique: vi.fn() },
    };

    prisma = {
      shipment: { findUnique: vi.fn() },
      payment: {
        findUnique: vi.fn(),
        findFirst: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        updateMany: vi.fn(),
        findUniqueOrThrow: vi.fn(),
      },
      webhookEvent: {
        findUnique: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
      },
      ledgerEntry: { findMany: vi.fn() },
      auditLog: { create: vi.fn().mockResolvedValue({}) },
      $transaction: vi.fn((cb: (tx: any) => Promise<any>) => cb(txMock)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PaymentsService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<PaymentsService>(PaymentsService);
  });

  // ─── Webhook Signature Verification ──────────────────────────

  describe('verifyWebhookSignature', () => {
    it('should verify a valid HMAC sha256 signature', () => {
      const payload = JSON.stringify({ id: 'evt-1', type: 'payment_intent.succeeded' });
      const expected = crypto.createHmac('sha256', WEBHOOK_SECRET).update(payload).digest('hex');

      expect(service.verifyWebhookSignature(payload, expected)).toBe(true);
    });

    it('should verify Stripe-format t=timestamp,v1=hash signature', () => {
      const payload = JSON.stringify({ id: 'evt-1' });
      const timestamp = Math.floor(Date.now() / 1000).toString();
      const hmac = crypto.createHmac('sha256', WEBHOOK_SECRET).update(`${timestamp}.${payload}`).digest('hex');
      const sig = `t=${timestamp},v1=${hmac}`;

      expect(service.verifyWebhookSignature(payload, sig)).toBe(true);
    });

    it('should reject invalid signatures', () => {
      const payload = JSON.stringify({ id: 'evt-1' });
      expect(service.verifyWebhookSignature(payload, 'invalid_hex')).toBe(false);
    });

    it('should reject empty signatures', () => {
      expect(service.verifyWebhookSignature('', '')).toBe(false);
    });

    it('should handle sha256= prefixed signatures', () => {
      const payload = JSON.stringify({ test: true });
      const hash = crypto.createHmac('sha256', WEBHOOK_SECRET).update(payload).digest('hex');

      expect(service.verifyWebhookSignature(payload, `sha256=${hash}`)).toBe(true);
    });

    it('should use timing-safe comparison (no timing attack)', () => {
      // The method uses crypto.timingSafeEqual internally
      const payload = 'test';
      const hash = crypto.createHmac('sha256', WEBHOOK_SECRET).update(payload).digest('hex');
      // A slightly different hash should fail
      const wrongHash = hash.replace(hash[0], hash[0] === 'a' ? 'b' : 'a');
      expect(service.verifyWebhookSignature(payload, wrongHash)).toBe(false);
    });
  });

  // ─── createPaymentIntent ─────────────────────────────────────

  describe('createPaymentIntent', () => {
    it('should create a payment intent using quote fare', async () => {
      prisma.shipment.findUnique.mockResolvedValue(mockShipment);
      prisma.payment.findUnique.mockResolvedValue(null);
      prisma.payment.create.mockResolvedValue(mockPayment);

      const result = await service.createPaymentIntent('acc-user-1', 'ship-1', PaymentMethod.ONLINE);

      expect(prisma.payment.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            shipmentId: 'ship-1',
            amount: 500000,
            currency: 'PKR',
            method: PaymentMethod.ONLINE,
          }),
        }),
      );
      expect(result).toEqual(mockPayment);
    });

    it('should use accepted offer version amount over quote', async () => {
      const shipmentWithOffer = {
        ...mockShipment,
        offers: [{
          status: OfferStatus.ACCEPTED,
          versions: [{ isAccepted: true, amount: 600000 }],
        }],
      };
      prisma.shipment.findUnique.mockResolvedValue(shipmentWithOffer);
      prisma.payment.findUnique.mockResolvedValue(null);
      prisma.payment.create.mockResolvedValue({ ...mockPayment, amount: 600000 });

      await service.createPaymentIntent('acc-user-1', 'ship-1', PaymentMethod.ONLINE);

      expect(prisma.payment.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ amount: 600000 }),
        }),
      );
    });

    it('should reject client-supplied amount that differs from server fare (SEC-01)', async () => {
      prisma.shipment.findUnique.mockResolvedValue(mockShipment);

      await expect(
        service.createPaymentIntent('acc-user-1', 'ship-1', PaymentMethod.ONLINE, 999999),
      ).rejects.toThrow(BadRequestException);
    });

    it('should accept client amount matching server fare', async () => {
      prisma.shipment.findUnique.mockResolvedValue(mockShipment);
      prisma.payment.findUnique.mockResolvedValue(null);
      prisma.payment.create.mockResolvedValue(mockPayment);

      await expect(
        service.createPaymentIntent('acc-user-1', 'ship-1', PaymentMethod.ONLINE, 500000),
      ).resolves.toBeDefined();
    });

    it('should reject if no fare can be determined and no client amount', async () => {
      const noFare = { ...mockShipment, quote: null, offers: [] };
      prisma.shipment.findUnique.mockResolvedValue(noFare);

      await expect(
        service.createPaymentIntent('acc-user-1', 'ship-1', PaymentMethod.ONLINE),
      ).rejects.toThrow(BadRequestException);
    });

    it('should return existing payment if not yet captured (idempotency)', async () => {
      prisma.shipment.findUnique.mockResolvedValue(mockShipment);
      prisma.payment.findUnique.mockResolvedValue(mockPayment);

      const result = await service.createPaymentIntent('acc-user-1', 'ship-1', PaymentMethod.ONLINE);

      expect(result).toEqual(mockPayment);
      expect(prisma.payment.create).not.toHaveBeenCalled();
    });

    it('should reject if payment already captured', async () => {
      prisma.shipment.findUnique.mockResolvedValue(mockShipment);
      prisma.payment.findUnique.mockResolvedValue({ ...mockPayment, status: PaymentStatus.CAPTURED });

      await expect(
        service.createPaymentIntent('acc-user-1', 'ship-1', PaymentMethod.ONLINE),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw NotFoundException for unknown shipment', async () => {
      prisma.shipment.findUnique.mockResolvedValue(null);

      await expect(
        service.createPaymentIntent('acc-user-1', 'ship-X', PaymentMethod.ONLINE),
      ).rejects.toThrow(NotFoundException);
    });

    it('should reject payment creation by non-owner user (tenant isolation)', async () => {
      prisma.shipment.findUnique.mockResolvedValue(mockShipment);

      await expect(
        service.createPaymentIntent('acc-other', 'ship-1', PaymentMethod.ONLINE),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  // ─── handleWebhook ──────────────────────────────────────────

  describe('handleWebhook', () => {
    const validPayload = {
      id: 'evt-1',
      type: 'payment_intent.succeeded',
      data: { object: { id: 'pi_123' } },
    };

    function makeSignature(payload: any): string {
      const payloadStr = typeof payload === 'string' ? payload : JSON.stringify(payload);
      return crypto.createHmac('sha256', WEBHOOK_SECRET).update(payloadStr).digest('hex');
    }

    it('should process a valid payment_intent.succeeded webhook', async () => {
      const sig = makeSignature(validPayload);
      prisma.webhookEvent.findUnique.mockResolvedValue(null);
      prisma.webhookEvent.create.mockResolvedValue({});
      prisma.webhookEvent.update.mockResolvedValue({});
      prisma.payment.findFirst.mockResolvedValue(mockPayment);
      txMock.payment.update.mockResolvedValue({});
      txMock.ledgerEntry.create.mockResolvedValue({});
      txMock.shipment.findUnique.mockResolvedValue(mockShipment);

      const result = await service.handleWebhook('stripe', validPayload, sig);

      expect(result).toEqual({ received: true });
      expect(txMock.payment.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { status: PaymentStatus.CAPTURED },
        }),
      );
    });

    it('should create CHARGE and COMMISSION ledger entries on capture', async () => {
      const sig = makeSignature(validPayload);
      prisma.webhookEvent.findUnique.mockResolvedValue(null);
      prisma.webhookEvent.create.mockResolvedValue({});
      prisma.webhookEvent.update.mockResolvedValue({});
      prisma.payment.findFirst.mockResolvedValue(mockPayment);
      txMock.payment.update.mockResolvedValue({});
      txMock.ledgerEntry.create.mockResolvedValue({});
      txMock.shipment.findUnique.mockResolvedValue(mockShipment);

      await service.handleWebhook('stripe', validPayload, sig);

      // Should create 3 ledger entries: CHARGE, COMMISSION, DRIVER_EARNING
      expect(txMock.ledgerEntry.create).toHaveBeenCalledTimes(3);

      const calls = txMock.ledgerEntry.create.mock.calls;
      const types = calls.map((c: any) => c[0].data.type);
      expect(types).toContain(LedgerEntryType.CHARGE);
      expect(types).toContain(LedgerEntryType.COMMISSION);
      expect(types).toContain(LedgerEntryType.DRIVER_EARNING);
    });

    it('should calculate 20% commission correctly', async () => {
      const sig = makeSignature(validPayload);
      prisma.webhookEvent.findUnique.mockResolvedValue(null);
      prisma.webhookEvent.create.mockResolvedValue({});
      prisma.webhookEvent.update.mockResolvedValue({});
      prisma.payment.findFirst.mockResolvedValue(mockPayment);
      txMock.payment.update.mockResolvedValue({});
      txMock.ledgerEntry.create.mockResolvedValue({});
      txMock.shipment.findUnique.mockResolvedValue(mockShipment);

      await service.handleWebhook('stripe', validPayload, sig);

      const commissionCall = txMock.ledgerEntry.create.mock.calls.find(
        (c: any) => c[0].data.type === LedgerEntryType.COMMISSION,
      );
      // 500000 * 0.2 = 100000
      expect(commissionCall[0].data.amount).toBe(100000);

      const driverCall = txMock.ledgerEntry.create.mock.calls.find(
        (c: any) => c[0].data.type === LedgerEntryType.DRIVER_EARNING,
      );
      // 500000 - 100000 = 400000
      expect(driverCall[0].data.amount).toBe(400000);
    });

    it('should deduplicate webhook events (idempotency)', async () => {
      const sig = makeSignature(validPayload);
      prisma.webhookEvent.findUnique.mockResolvedValue({ id: 'evt-1', processed: true });
      prisma.webhookEvent.create.mockResolvedValue({});

      const result = await service.handleWebhook('stripe', validPayload, sig);

      expect(result).toEqual({ message: 'Already processed' });
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('should reject webhook with invalid signature', async () => {
      await expect(
        service.handleWebhook('stripe', validPayload, 'bad_signature'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject webhook with missing signature', async () => {
      await expect(
        service.handleWebhook('stripe', validPayload, ''),
      ).rejects.toThrow(BadRequestException);
    });
  });

  // ─── recordCashCollection ────────────────────────────────────

  describe('recordCashCollection', () => {
    const cashPayment = {
      ...mockPayment,
      method: PaymentMethod.CASH,
      status: PaymentStatus.PENDING,
    };

    it('should transition cash payment to CASH_COLLECTED for delivered shipment', async () => {
      prisma.payment.findUnique.mockResolvedValue(cashPayment);
      prisma.shipment.findUnique.mockResolvedValue(mockShipment);
      prisma.payment.update.mockResolvedValue({ ...cashPayment, status: PaymentStatus.CASH_COLLECTED });

      const result = await service.recordCashCollection('ship-1', 'acc-driver-1');

      expect(result.status).toBe(PaymentStatus.CASH_COLLECTED);
      expect(prisma.payment.update).toHaveBeenCalledWith({
        where: { id: 'pay-1' },
        data: { status: PaymentStatus.CASH_COLLECTED },
      });
    });

    it('should reject cash collection before delivery (SEC-06)', async () => {
      const inTransitShipment = { ...mockShipment, status: ShipmentStatus.IN_TRANSIT };
      prisma.payment.findUnique.mockResolvedValue(cashPayment);
      prisma.shipment.findUnique.mockResolvedValue(inTransitShipment);

      await expect(
        service.recordCashCollection('ship-1', 'acc-driver-1'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject cash collection by unauthorized driver', async () => {
      prisma.payment.findUnique.mockResolvedValue(cashPayment);
      prisma.shipment.findUnique.mockResolvedValue(mockShipment);

      await expect(
        service.recordCashCollection('ship-1', 'acc-other-driver'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject if payment is not CASH method', async () => {
      prisma.payment.findUnique.mockResolvedValue(mockPayment); // ONLINE

      await expect(
        service.recordCashCollection('ship-1', 'acc-driver-1'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject collection if not in PENDING status', async () => {
      prisma.payment.findUnique.mockResolvedValue({
        ...cashPayment,
        status: PaymentStatus.CASH_COLLECTED,
      });

      await expect(
        service.recordCashCollection('ship-1', 'acc-driver-1'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject CAPTURED status (already past collection)', async () => {
      prisma.payment.findUnique.mockResolvedValue({
        ...cashPayment,
        status: PaymentStatus.CAPTURED,
      });

      await expect(
        service.recordCashCollection('ship-1', 'acc-driver-1'),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('reconcileCashPayment', () => {
    const collectedPayment = {
      ...mockPayment,
      method: PaymentMethod.CASH,
      status: PaymentStatus.CASH_COLLECTED,
      shipment: { ...mockShipment, driver: mockDriverProfile },
    };

    it('should transition to RECONCILED and create commission ledger entry', async () => {
      prisma.payment.findUnique.mockResolvedValue(collectedPayment);
      prisma.countryConfig = { findFirst: vi.fn().mockResolvedValue({ taxRatePercent: 20 }) };
      txMock.payment.findUniqueOrThrow.mockResolvedValue({ ...collectedPayment, status: PaymentStatus.RECONCILED });
      txMock.ledgerEntry.create.mockResolvedValue({});

      const result = await service.reconcileCashPayment('pay-1', 'adm');

      expect(result.status).toBe(PaymentStatus.RECONCILED);
      expect(txMock.ledgerEntry.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            type: LedgerEntryType.COMMISSION,
            amount: -100000,
          }),
        }),
      );
    });

    it('should reject reconciliation from wrong status', async () => {
      prisma.payment.findUnique.mockResolvedValue({
        ...collectedPayment,
        status: PaymentStatus.PENDING,
      });

      await expect(
        service.reconcileCashPayment('pay-1', 'adm'),
      ).rejects.toThrow(BadRequestException);
    });
  });

  // ─── getLedgerBalance ────────────────────────────────────────

  describe('getLedgerBalance', () => {
    it('should sum all ledger entries for an account', async () => {
      prisma.ledgerEntry.findMany.mockResolvedValue([
        { amount: 400000 },
        { amount: -100000 },
        { amount: 300000 },
      ]);

      const balance = await service.getLedgerBalance('acc-driver-1');

      expect(balance).toBe(600000);
    });

    it('should return 0 for no entries', async () => {
      prisma.ledgerEntry.findMany.mockResolvedValue([]);

      const balance = await service.getLedgerBalance('acc-driver-1');

      expect(balance).toBe(0);
    });
  });
});
