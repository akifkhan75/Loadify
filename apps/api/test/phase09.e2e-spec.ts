import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from './../src/app.module.js';
import { PrismaService } from './../src/prisma/prisma.service.js';

describe('Phase 09 Payments (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let userToken: string;
  let driverToken: string;
  let bookingId: string;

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
    await request(app.getHttpServer()).post(`/v1/offers/${offerId}/driver-accept`).set('Authorization', `Bearer ${driverToken}`);
    await request(app.getHttpServer()).post(`/v1/offers/${offerId}/user-accept`).set('Authorization', `Bearer ${userToken}`);
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await app.close();
  });

  describe('Online Payment Webhook', () => {
    it('creates online payment intent', async () => {
      const res = await request(app.getHttpServer())
        .post('/v1/payments/intent')
        .set('Authorization', `Bearer ${userToken}`)
        .send({ shipmentId: bookingId, method: 'ONLINE', amount: 500000 }); // 5000 PKR
      
      expect(res.status).toBe(201);
      expect(res.body.providerId).toBeDefined();
      expect(res.body.status).toBe('PENDING');
    });

    it('processes webhook idempotently and updates ledger', async () => {
      const payment = await prisma.payment.findUnique({ where: { shipmentId: bookingId } });

      const payload = {
        id: `evt_${Date.now()}`,
        type: 'payment_intent.succeeded',
        data: { object: { id: payment!.providerId } }
      };

      // 1. Success
      const res1 = await request(app.getHttpServer())
        .post('/v1/payments/webhook/stripe')
        .set('stripe-signature', 'valid-sig')
        .send(payload);
      expect(res1.status).toBe(201);

      // 2. Idempotent hit
      const res2 = await request(app.getHttpServer())
        .post('/v1/payments/webhook/stripe')
        .set('stripe-signature', 'valid-sig')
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
      await request(app.getHttpServer()).post(`/v1/offers/${offerId}/driver-accept`).set('Authorization', `Bearer ${driverToken}`);
      await request(app.getHttpServer()).post(`/v1/offers/${offerId}/user-accept`).set('Authorization', `Bearer ${userToken}`);

      await request(app.getHttpServer())
        .post('/v1/payments/intent')
        .set('Authorization', `Bearer ${userToken}`)
        .send({ shipmentId: cashBookingId, method: 'CASH', amount: 300000 });
    });

    it('records cash collection and deducts commission from driver ledger', async () => {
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
