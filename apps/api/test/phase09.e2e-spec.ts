import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import crypto from 'node:crypto';
import { AppModule } from './../src/app.module.js';
import { PrismaService } from './../src/prisma/prisma.service.js';

describe('Phase 09 Payments (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let userToken: string;
  let driverToken: string;
  let bookingId: string;
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET || 'whsec_loadify_test_secret_pakistan_2026';

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
    prisma = app.get<PrismaService>(PrismaService);
    await app.init();

    // Create User
    const resU = await request(app.getHttpServer())
      .post('/v1/auth/register')
      .send({ mobile: `U${Math.random().toString().slice(2, 10)}`, password: 'password123', role: 'USER' });
    userToken = resU.body.access_token;

    // Create Driver
    const resD = await request(app.getHttpServer())
      .post('/v1/auth/register')
      .send({ mobile: `D${Math.random().toString().slice(2, 10)}`, password: 'password123', role: 'DRIVER' });
    driverToken = resD.body.access_token;

    await prisma.driverProfile.updateMany({
      where: { accountId: resD.body.user.id },
      data: { isOnline: true, verificationStatus: 'APPROVED' }
    });

    const cat = await prisma.vehicleCategory.findFirst();
    await prisma.vehicle.create({
      data: { ownerId: resD.body.user.id, categoryId: cat!.id, make: 'Toyota', model: 'A', year: 2020, licensePlate: `D-P09-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, status: 'APPROVED' },
    });

    // Setup Shipment
    const res = await request(app.getHttpServer())
      .post('/v1/shipments')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ pickupLat: 31.5, pickupLng: 74.3, dropoffLat: 31.6, dropoffLng: 74.4 });
    bookingId = res.body.id;

    await request(app.getHttpServer()).post(`/v1/shipments/${bookingId}/quote`).set('Authorization', `Bearer ${userToken}`);
    await request(app.getHttpServer()).post(`/v1/shipments/${bookingId}/confirm`).set('Authorization', `Bearer ${userToken}`);
    const offersRes = await request(app.getHttpServer()).get('/v1/offers/driver').set('Authorization', `Bearer ${driverToken}`);
    const offerId = offersRes.body.find((o: any) => o.shipmentId === bookingId).id;
    // Driver counters with agreed fare: 500,000 paisa (5,000 PKR)
    await request(app.getHttpServer())
      .post(`/v1/offers/${offerId}/driver-counter`)
      .set('Authorization', `Bearer ${driverToken}`)
      .send({ amount: 500000 });
    await request(app.getHttpServer()).post(`/v1/offers/${offerId}/user-accept`).set('Authorization', `Bearer ${userToken}`);
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await app.close();
  });

  describe('Online Payment Webhook & Security Hardening', () => {
    it('rejects tampered fare on payment intent (SEC-01)', async () => {
      const res = await request(app.getHttpServer())
        .post('/v1/payments/intent')
        .set('Authorization', `Bearer ${userToken}`)
        .send({ shipmentId: bookingId, method: 'ONLINE', amount: 999999 }); // Tampered fare
      
      expect(res.status).toBe(400);
      expect(res.body.message).toContain('Payment amount');
    });

    it('rejects unauthorized user from creating payment intent (SEC-01 IDOR)', async () => {
      const otherRes = await request(app.getHttpServer())
        .post('/v1/auth/register')
        .send({ mobile: `O${Math.random().toString().slice(2, 10)}`, password: 'password123', role: 'USER' });

      const res = await request(app.getHttpServer())
        .post('/v1/payments/intent')
        .set('Authorization', `Bearer ${otherRes.body.access_token}`)
        .send({ shipmentId: bookingId, method: 'ONLINE', amount: 500000 });
      
      expect(res.status).toBe(403);
    });

    it('creates online payment intent with authoritative fare', async () => {
      const res = await request(app.getHttpServer())
        .post('/v1/payments/intent')
        .set('Authorization', `Bearer ${userToken}`)
        .send({ shipmentId: bookingId, method: 'ONLINE', amount: 500000 }); // Matches verified fare (5000 PKR)
      
      expect(res.status).toBe(201);
      expect(res.body.providerId).toBeDefined();
      expect(res.body.status).toBe('PENDING');
      expect(res.body.amount).toBe(500000);
    });

    it('rejects webhook missing signature header (SEC-03)', async () => {
      const payload = {
        id: `evt_unsigned_${Date.now()}`,
        type: 'payment_intent.succeeded',
        data: { object: { id: 'pi_fake' } }
      };

      const res = await request(app.getHttpServer())
        .post('/v1/payments/webhook/stripe')
        .send(payload);
      
      expect(res.status).toBe(400);
      expect(res.body.message).toContain('Missing signature');
    });

    it('rejects webhook with forged HMAC signature (SEC-03)', async () => {
      const payload = {
        id: `evt_forged_${Date.now()}`,
        type: 'payment_intent.succeeded',
        data: { object: { id: 'pi_fake' } }
      };

      const res = await request(app.getHttpServer())
        .post('/v1/payments/webhook/stripe')
        .set('stripe-signature', 'forged_hmac_signature_hex_value_12345')
        .send(payload);
      
      expect(res.status).toBe(400);
      expect(res.body.message).toContain('Invalid webhook signature');
    });

    it('processes webhook with valid HMAC signature idempotently and updates ledger', async () => {
      const payment = await prisma.payment.findUnique({ where: { shipmentId: bookingId } });

      const payload = {
        id: `evt_${Date.now()}`,
        type: 'payment_intent.succeeded',
        data: { object: { id: payment!.providerId } }
      };

      const validSig = crypto.createHmac('sha256', webhookSecret).update(JSON.stringify(payload)).digest('hex');

      // 1. Success with valid HMAC signature
      const res1 = await request(app.getHttpServer())
        .post('/v1/payments/webhook/stripe')
        .set('stripe-signature', validSig)
        .send(payload);
      expect(res1.status).toBe(201);

      // 2. Idempotent hit
      const res2 = await request(app.getHttpServer())
        .post('/v1/payments/webhook/stripe')
        .set('stripe-signature', validSig)
        .send(payload);
      expect(res2.body.message).toBe('Already processed');

      // Verify Ledger
      const balanceRes = await request(app.getHttpServer())
        .get('/v1/payments/ledger')
        .set('Authorization', `Bearer ${driverToken}`);
      
      // Amount 500000, commission 20% = 100000, driver earning = 400000
      expect(balanceRes.body.balance).toBe(400000);
    });
  });

  describe('Cash Payment Collection', () => {
    let cashBookingId: string;

    it('sets up a cash booking', async () => {
      const res = await request(app.getHttpServer())
        .post('/v1/shipments')
        .set('Authorization', `Bearer ${userToken}`)
        .send({ pickupLat: 31.5, pickupLng: 74.3, dropoffLat: 31.6, dropoffLng: 74.4 });
      cashBookingId = res.body.id;

      await request(app.getHttpServer()).post(`/v1/shipments/${cashBookingId}/quote`).set('Authorization', `Bearer ${userToken}`);
      await request(app.getHttpServer()).post(`/v1/shipments/${cashBookingId}/confirm`).set('Authorization', `Bearer ${userToken}`);
      const offersRes = await request(app.getHttpServer()).get('/v1/offers/driver').set('Authorization', `Bearer ${driverToken}`);
      const offerId = offersRes.body.find((o: any) => o.shipmentId === cashBookingId).id;
      await request(app.getHttpServer())
        .post(`/v1/offers/${offerId}/driver-counter`)
        .set('Authorization', `Bearer ${driverToken}`)
        .send({ amount: 300000 });
      await request(app.getHttpServer()).post(`/v1/offers/${offerId}/user-accept`).set('Authorization', `Bearer ${userToken}`);

      await request(app.getHttpServer())
        .post('/v1/payments/intent')
        .set('Authorization', `Bearer ${userToken}`)
        .send({ shipmentId: cashBookingId, method: 'CASH', amount: 300000 });
    });

    it('rejects premature cash collection before shipment is delivered (SEC-06)', async () => {
      const res = await request(app.getHttpServer())
        .post('/v1/payments/cash-collect')
        .set('Authorization', `Bearer ${driverToken}`)
        .send({ shipmentId: cashBookingId });
      
      expect(res.status).toBe(400);
      expect(res.body.message).toContain('Cash payment can only be collected after shipment is delivered');
    });

    it('records cash collection upon delivery and deducts commission from driver ledger', async () => {
      // Complete delivery lifecycle
      const states = ['DISPATCHED', 'ARRIVED', 'LOADING', 'IN_TRANSIT', 'DELIVERED'];
      for (const state of states) {
        await request(app.getHttpServer())
          .post(`/v1/bookings/${cashBookingId}/transition`)
          .set('Authorization', `Bearer ${driverToken}`)
          .send({ status: state });
      }

      const res = await request(app.getHttpServer())
        .post('/v1/payments/cash-collect')
        .set('Authorization', `Bearer ${driverToken}`)
        .send({ shipmentId: cashBookingId });
      
      expect(res.status).toBe(201);

      // Verify Ledger (previous 400000 minus 20% of 300000 = 60000)
      const balanceRes = await request(app.getHttpServer())
        .get('/v1/payments/ledger')
        .set('Authorization', `Bearer ${driverToken}`);
      
      expect(balanceRes.body.balance).toBe(340000);
    });
  });
});
