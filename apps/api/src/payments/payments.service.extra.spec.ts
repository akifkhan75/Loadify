import { BadRequestException, NotFoundException } from '@nestjs/common';
import crypto from 'node:crypto';
import { PaymentsService } from './payments.service.js';
import { MockPaymentProvider, StripePaymentProvider, createPaymentProvider } from './providers/payment-provider.js';

const SECRET = 'extra-spec-secret';
const sign = (body: string) => crypto.createHmac('sha256', SECRET).update(body).digest('hex');
const stripeSig = (body: string, t: number, secret = SECRET) =>
  `t=${t},v1=${crypto.createHmac('sha256', secret).update(`${t}.${body}`).digest('hex')}`;

describe('PaymentsService (concurrency, edge cases)', () => {
  let prisma: any;
  let tx: any;
  let service: PaymentsService;
  const saved = { w: process.env.WEBHOOK_SECRET, s: process.env.STRIPE_WEBHOOK_SECRET };

  beforeEach(() => {
    process.env.WEBHOOK_SECRET = SECRET;
    delete process.env.STRIPE_WEBHOOK_SECRET;
    tx = {
      payment: { updateMany: vi.fn().mockResolvedValue({ count: 1 }), findUniqueOrThrow: vi.fn() },
      ledgerEntry: { create: vi.fn().mockResolvedValue({}) },
      auditLog: { create: vi.fn().mockResolvedValue({}) },
      shipment: { findUnique: vi.fn().mockResolvedValue({ driver: { accountId: 'drv' } }) },
    };
    prisma = {
      shipment: { findUnique: vi.fn() },
      payment: { findUnique: vi.fn(), findFirst: vi.fn(), create: vi.fn(), updateMany: vi.fn(), findUniqueOrThrow: vi.fn() },
      webhookEvent: { findUnique: vi.fn().mockResolvedValue(null), create: vi.fn().mockResolvedValue({}), update: vi.fn().mockResolvedValue({}) },
      ledgerEntry: { findMany: vi.fn() },
      countryConfig: { findFirst: vi.fn().mockResolvedValue(null) },
      auditLog: { create: vi.fn().mockResolvedValue({}) },
      $transaction: vi.fn((cb: any) => cb(tx)),
    };
    service = new PaymentsService(prisma);
  });

  afterEach(() => {
    saved.w === undefined ? delete process.env.WEBHOOK_SECRET : (process.env.WEBHOOK_SECRET = saved.w);
    saved.s === undefined ? delete process.env.STRIPE_WEBHOOK_SECRET : (process.env.STRIPE_WEBHOOK_SECRET = saved.s);
  });

  describe('verifyWebhookSignature', () => {
    const body = '{"id":"e"}';
    const now = () => Math.floor(Date.now() / 1000);

    it('throws when no secret is configured', () => {
      delete process.env.WEBHOOK_SECRET;
      expect(() => service.verifyWebhookSignature(body, 'x')).toThrow(BadRequestException);
    });

    it('prefers STRIPE_WEBHOOK_SECRET when set', () => {
      process.env.STRIPE_WEBHOOK_SECRET = 'stripe-secret';
      expect(service.verifyWebhookSignature(body, stripeSig(body, now(), 'stripe-secret'))).toBe(true);
      expect(service.verifyWebhookSignature(body, stripeSig(body, now(), SECRET))).toBe(false);
    });

    it('accepts raw Buffer bodies', () => {
      expect(service.verifyWebhookSignature(Buffer.from(body), sign(body))).toBe(true);
    });

    it('rejects Stripe-format signatures that are stale, from the future, malformed or missing a timestamp', () => {
      expect(service.verifyWebhookSignature(body, stripeSig(body, now() - 301))).toBe(false);
      expect(service.verifyWebhookSignature(body, stripeSig(body, now() + 301))).toBe(false);
      expect(service.verifyWebhookSignature(body, 't=abc,v1=deadbeef')).toBe(false);
      expect(service.verifyWebhookSignature(body, `v1=${sign(body)}`)).toBe(false);
      expect(service.verifyWebhookSignature(body, 't=1,')).toBe(false);
      expect(service.verifyWebhookSignature(body, 'v1=')).toBe(false);
    });

    it('rejects a Stripe signature computed over a tampered body', () => {
      expect(service.verifyWebhookSignature('{"id":"x"}', stripeSig(body, now()))).toBe(false);
    });

    it('rejects a same-length wrong plain signature', () => {
      expect(service.verifyWebhookSignature(body, 'a'.repeat(64))).toBe(false);
    });
  });

  describe('handleWebhook', () => {
    const payload = { id: 'evt-1', type: 'payment_intent.succeeded', data: { object: { id: 'pi_1' } } };
    const send = (p: any = payload) => service.handleWebhook('stripe', p, sign(JSON.stringify(p)));
    const payment = { id: 'pay-1', shipmentId: 's1', amount: 1000, status: 'PENDING' };

    it('rejects events without an id', async () => {
      const p = { type: 'x' };
      await expect(send(p)).rejects.toThrow('Missing webhook event id');
    });

    it('rejects payment events without a provider payment id, or for unknown payments, and leaves them retryable', async () => {
      await expect(send({ ...payload, data: {} })).rejects.toThrow('Missing provider payment id');
      prisma.payment.findFirst.mockResolvedValue(null);
      await expect(send()).rejects.toThrow(NotFoundException);
      expect(prisma.webhookEvent.update).not.toHaveBeenCalled();
    });

    it('does not re-create the event record on a retry of an unprocessed event', async () => {
      prisma.webhookEvent.findUnique.mockResolvedValue({ id: 'evt-1', processed: false });
      prisma.payment.findFirst.mockResolvedValue(payment);
      await send();
      expect(prisma.webhookEvent.create).not.toHaveBeenCalled();
      expect(prisma.webhookEvent.update).toHaveBeenCalledWith({ where: { id: 'evt-1' }, data: { processed: true } });
    });

    it('tolerates a concurrent insert of the same event (unique violation) but surfaces other DB errors', async () => {
      prisma.payment.findFirst.mockResolvedValue(payment);
      prisma.webhookEvent.create.mockRejectedValueOnce({ code: 'P2002' });
      await expect(send()).resolves.toEqual({ received: true });
      prisma.webhookEvent.create.mockRejectedValueOnce(new Error('db down'));
      await expect(send()).rejects.toThrow('db down');
    });

    it('posts the ledger once even if a duplicate delivery (different event id) races the capture', async () => {
      prisma.payment.findFirst.mockResolvedValue(payment);
      tx.payment.updateMany.mockResolvedValue({ count: 0 });
      await expect(send()).resolves.toEqual({ received: true });
      expect(tx.ledgerEntry.create).not.toHaveBeenCalled();
    });

    it('skips already-captured payments without opening a transaction', async () => {
      prisma.payment.findFirst.mockResolvedValue({ ...payment, status: 'CAPTURED' });
      await send();
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('omits the driver earning when no driver is assigned, and acknowledges unrelated event types', async () => {
      prisma.payment.findFirst.mockResolvedValue(payment);
      tx.shipment.findUnique.mockResolvedValue({ driver: null });
      await send();
      expect(tx.ledgerEntry.create).toHaveBeenCalledTimes(2);
      tx.ledgerEntry.create.mockClear();
      await expect(send({ id: 'evt-2', type: 'charge.refunded' })).resolves.toEqual({ received: true });
      expect(tx.ledgerEntry.create).not.toHaveBeenCalled();
    });

    it('uses the commission rate from the shipment currency config', async () => {
      prisma.payment.findFirst.mockResolvedValue(payment);
      prisma.shipment.findUnique.mockResolvedValue({ quote: { currency: 'PKR' } });
      prisma.countryConfig.findFirst.mockResolvedValue({ taxRatePercent: 10 });
      await send();
      const commission = tx.ledgerEntry.create.mock.calls.find((c: any) => c[0].data.type === 'COMMISSION');
      expect(commission[0].data.amount).toBe(100);
    });
  });

  describe('cash settlement', () => {
    it('settles a RECONCILED payment exactly once', async () => {
      prisma.payment.findUnique.mockResolvedValue({ id: 'p', status: 'RECONCILED' });
      prisma.payment.updateMany.mockResolvedValue({ count: 1 });
      prisma.payment.findUniqueOrThrow.mockResolvedValue({ id: 'p', status: 'SETTLED' });
      expect(await service.settleCashPayment('p', 'adm')).toMatchObject({ status: 'SETTLED' });
      expect(prisma.payment.updateMany).toHaveBeenCalledWith({ where: { id: 'p', status: 'RECONCILED' }, data: { status: 'SETTLED' } });
      expect(prisma.auditLog.create.mock.calls[0][0].data).toMatchObject({ actorId: 'adm', action: 'CASH_PAYMENT_SETTLED', entityId: 'p' });
    });

    it('rejects unknown payments, wrong status and lost races', async () => {
      prisma.payment.findUnique.mockResolvedValue(null);
      await expect(service.settleCashPayment('p', 'adm')).rejects.toThrow(NotFoundException);
      prisma.payment.findUnique.mockResolvedValue({ id: 'p', status: 'CASH_COLLECTED' });
      await expect(service.settleCashPayment('p', 'adm')).rejects.toThrow('requires RECONCILED');
      prisma.payment.findUnique.mockResolvedValue({ id: 'p', status: 'RECONCILED' });
      prisma.payment.updateMany.mockResolvedValue({ count: 0 });
      await expect(service.settleCashPayment('p', 'adm')).rejects.toThrow('already settled');
    });

    describe('reconcileCashPayment', () => {
      const collected = {
        id: 'p', shipmentId: 's1', method: 'CASH', status: 'CASH_COLLECTED', amount: 1000,
        shipment: { driver: { accountId: 'drv' } },
      };

      it('404s on unknown and rejects non-cash payments', async () => {
        prisma.payment.findUnique.mockResolvedValue(null);
        await expect(service.reconcileCashPayment('p', 'adm')).rejects.toThrow(NotFoundException);
        prisma.payment.findUnique.mockResolvedValue({ ...collected, method: 'ONLINE' });
        await expect(service.reconcileCashPayment('p', 'adm')).rejects.toThrow('Not a cash payment');
      });

      it('refuses to reconcile without a driver rather than writing an account-less ledger entry', async () => {
        prisma.payment.findUnique.mockResolvedValue({ ...collected, shipment: { driver: null } });
        await expect(service.reconcileCashPayment('p', 'adm')).rejects.toThrow('without an assigned driver');
        expect(tx.ledgerEntry.create).not.toHaveBeenCalled();
      });

      it('posts a single commission entry even if two admins reconcile at once', async () => {
        prisma.payment.findUnique.mockResolvedValue(collected);
        tx.payment.updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
        tx.payment.findUniqueOrThrow.mockResolvedValue({ status: 'RECONCILED' });
        const results = await Promise.allSettled([service.reconcileCashPayment('p', 'adm'), service.reconcileCashPayment('p', 'adm')]);
        expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
        expect(results.filter((r) => r.status === 'rejected')).toHaveLength(1);
        expect(tx.ledgerEntry.create).toHaveBeenCalledTimes(1);
        expect(tx.auditLog.create).toHaveBeenCalledTimes(1);
        expect(tx.auditLog.create.mock.calls[0][0].data).toMatchObject({ actorId: 'adm', action: 'CASH_PAYMENT_RECONCILED' });
      });
    });
  });

  describe('createPaymentIntent', () => {
    const shipment = (over: any = {}) => ({ user: { accountId: 'u1' }, quote: { amount: 5000, currency: 'USD' }, offers: [], ...over });

    it('creates an online intent through the provider, using the quote currency, and audits it', async () => {
      prisma.shipment.findUnique.mockResolvedValue(shipment());
      prisma.payment.findUnique.mockResolvedValue(null);
      prisma.payment.create.mockImplementation(async (a: any) => ({ id: 'p1', ...a.data }));
      const res: any = await service.createPaymentIntent('u1', 's1', 'ONLINE' as any);
      expect(res.currency).toBe('USD');
      expect(res.providerId).toMatch(/^pi_mock_/);
      expect(res.clientSecret).toMatch(/^sec_mock_/);
      expect(prisma.auditLog.create.mock.calls[0][0].data.action).toBe('PAYMENT_INTENT_CREATED');
    });

    it('does not call the provider for cash', async () => {
      prisma.shipment.findUnique.mockResolvedValue(shipment());
      prisma.payment.findUnique.mockResolvedValue(null);
      prisma.payment.create.mockImplementation(async (a: any) => ({ id: 'p1', ...a.data }));
      const res: any = await service.createPaymentIntent('u1', 's1', 'CASH' as any);
      expect(res.providerId).toBeNull();
    });

    it('falls back to the active country currency, then PKR, when the quote has none', async () => {
      prisma.shipment.findUnique.mockResolvedValue(shipment({ quote: { amount: 5000, currency: null } }));
      prisma.payment.findUnique.mockResolvedValue(null);
      prisma.payment.create.mockImplementation(async (a: any) => ({ id: 'p1', ...a.data }));
      prisma.countryConfig.findFirst.mockResolvedValueOnce({ currencyCode: 'AED' });
      expect(((await service.createPaymentIntent('u1', 's1', 'CASH' as any)) as any).currency).toBe('AED');
      prisma.countryConfig.findFirst.mockResolvedValueOnce(null);
      expect(((await service.createPaymentIntent('u1', 's1', 'CASH' as any)) as any).currency).toBe('PKR');
    });

    it('returns the existing payment when a concurrent request wins the unique constraint', async () => {
      prisma.shipment.findUnique.mockResolvedValue(shipment());
      prisma.payment.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'winner' });
      prisma.payment.create.mockRejectedValue({ code: 'P2002' });
      expect(await service.createPaymentIntent('u1', 's1', 'CASH' as any)).toEqual({ id: 'winner' });
    });

    it('rethrows unexpected create errors', async () => {
      prisma.shipment.findUnique.mockResolvedValue(shipment());
      prisma.payment.findUnique.mockResolvedValue(null);
      prisma.payment.create.mockRejectedValue(new Error('db down'));
      await expect(service.createPaymentIntent('u1', 's1', 'CASH' as any)).rejects.toThrow('db down');
    });
  });

  describe('providers', () => {
    const input = { amount: 100, currency: 'PKR', shipmentId: 'abcdefghij' };
    const saved = { p: process.env.PAYMENT_PROVIDER, k: process.env.STRIPE_SECRET_KEY };
    afterEach(() => {
      saved.p === undefined ? delete process.env.PAYMENT_PROVIDER : (process.env.PAYMENT_PROVIDER = saved.p);
      saved.k === undefined ? delete process.env.STRIPE_SECRET_KEY : (process.env.STRIPE_SECRET_KEY = saved.k);
    });

    it('selects the provider from PAYMENT_PROVIDER, defaulting to mock', () => {
      delete process.env.PAYMENT_PROVIDER;
      expect(createPaymentProvider()).toBeInstanceOf(MockPaymentProvider);
      process.env.PAYMENT_PROVIDER = 'stripe';
      expect(createPaymentProvider()).toBeInstanceOf(StripePaymentProvider);
      process.env.PAYMENT_PROVIDER = 'nope';
      expect(createPaymentProvider().name).toBe('mock');
    });

    it('stripe placeholder returns deterministic-shaped ids with or without a key', async () => {
      const p = new StripePaymentProvider();
      delete process.env.STRIPE_SECRET_KEY;
      expect((await p.createIntent(input)).providerId).toMatch(/^pi_stripe_abcdefgh_/);
      process.env.STRIPE_SECRET_KEY = 'sk_test_x';
      expect((await p.createIntent(input)).clientSecret).toMatch(/^sec_pi_stripe_/);
    });
  });
});
