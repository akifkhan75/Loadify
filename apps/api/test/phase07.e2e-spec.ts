import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from './../src/app.module.js';
import { PrismaService } from './../src/prisma/prisma.service.js';

describe('Phase 07 Booking Lifecycle (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let userToken: string;
  let driverToken: string;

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
    
    // Verify and set online driver
    await prisma.driverProfile.updateMany({
      where: { accountId: resD.body.user.id },
      data: { isOnline: true, verificationStatus: 'APPROVED' }
    });

    const cat = await prisma.vehicleCategory.findFirst();
    await prisma.vehicle.create({
      data: { ownerId: resD.body.user.id, categoryId: cat!.id, make: 'Toyota', model: 'A', year: 2020, licensePlate: `D-P07-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, status: 'APPROVED' },
    });
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await app.close();
  });

  describe('Booking State Transitions', () => {
    let bookingId: string;

    it('sets up an ACCEPTED booking', async () => {
      // 1. Create Shipment
      const res = await request(app.getHttpServer())
        .post('/v1/shipments')
        .set('Authorization', `Bearer ${userToken}`)
        .send({ pickupLat: 31.5, pickupLng: 74.3, dropoffLat: 31.6, dropoffLng: 74.4 });
      bookingId = res.body.id;

      // 2. Quote and Confirm
      await request(app.getHttpServer()).post(`/v1/shipments/${bookingId}/quote`).set('Authorization', `Bearer ${userToken}`);
      await request(app.getHttpServer()).post(`/v1/shipments/${bookingId}/confirm`).set('Authorization', `Bearer ${userToken}`);
      
      // 3. Driver accept
      const offersRes = await request(app.getHttpServer()).get('/v1/offers/driver').set('Authorization', `Bearer ${driverToken}`);
      const offerId = offersRes.body.find((o: any) => o.shipmentId === bookingId).id;
      
      await request(app.getHttpServer()).post(`/v1/offers/${offerId}/driver-accept`).set('Authorization', `Bearer ${driverToken}`);
      
      // 4. User accept
      await request(app.getHttpServer()).post(`/v1/offers/${offerId}/user-accept`).set('Authorization', `Bearer ${userToken}`);
    });

    it('denies invalid transition (e.g. ACCEPTED -> DELIVERED)', async () => {
      const res = await request(app.getHttpServer())
        .post(`/v1/bookings/${bookingId}/transition`)
        .set('Authorization', `Bearer ${driverToken}`)
        .send({ status: 'DELIVERED' });
      
      expect(res.status).toBe(400);
      expect(res.body.message).toContain('Cannot transition from ACCEPTED to DELIVERED');
    });

    it('allows valid full cycle transition', async () => {
      const states = ['DISPATCHED', 'ARRIVED', 'LOADING', 'IN_TRANSIT', 'DELIVERED'];
      
      for (const state of states) {
        const res = await request(app.getHttpServer())
          .post(`/v1/bookings/${bookingId}/transition`)
          .set('Authorization', `Bearer ${driverToken}`)
          .send({ status: state });
        
        expect(res.status).toBe(201);
      }
      
      const finalBooking = await prisma.shipment.findUnique({ where: { id: bookingId } });
      expect(finalBooking!.status).toBe('DELIVERED');
    });

    it('records ShipmentEvents and OutboxEvents', async () => {
      const eventsRes = await request(app.getHttpServer())
        .get(`/v1/bookings/${bookingId}/events`)
        .set('Authorization', `Bearer ${userToken}`);
      
      expect(eventsRes.body.length).toBeGreaterThanOrEqual(5);

      const outbox = await prisma.outboxEvent.findMany({
        where: { type: 'NOTIFICATION_SEND' }
      });
      expect(outbox.length).toBeGreaterThan(0);
    });

    it('enforces BOLA protection: forbids third-party user from viewing events (SEC-04)', async () => {
      const resOther = await request(app.getHttpServer())
        .post('/v1/auth/register')
        .send({ mobile: `U${Math.random().toString().slice(2, 10)}`, password: 'password123', role: 'USER' });

      const res = await request(app.getHttpServer())
        .get(`/v1/bookings/${bookingId}/events`)
        .set('Authorization', `Bearer ${resOther.body.access_token}`);

      expect(res.status).toBe(403);
      expect(res.body.message).toContain('Not authorized to view booking events');
    });

    it('allows assigned driver to view events (SEC-04)', async () => {
      const eventsRes = await request(app.getHttpServer())
        .get(`/v1/bookings/${bookingId}/events`)
        .set('Authorization', `Bearer ${driverToken}`);

      expect(eventsRes.status).toBe(200);
      expect(eventsRes.body.length).toBeGreaterThanOrEqual(5);
    });
  });
});
