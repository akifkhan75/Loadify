import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from './../src/app.module.js';
import { PrismaService } from './../src/prisma/prisma.service.js';

describe('Phase 06 Matching & Offers (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let userToken: string;
  let driver1Token: string;
  let driver2Token: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
    prisma = app.get<PrismaService>(PrismaService);
    await app.init();

    // Create User
    const mobileU = Math.random().toString().slice(2, 12);
    const resU = await request(app.getHttpServer())
      .post('/v1/auth/register')
      .send({ mobile: mobileU, password: 'password123', role: 'USER' });
    userToken = resU.body.access_token;

    // Create Driver 1
    const mobileD1 = Math.random().toString().slice(2, 12);
    const resD1 = await request(app.getHttpServer())
      .post('/v1/auth/register')
      .send({ mobile: mobileD1, password: 'password123', role: 'DRIVER' });
    driver1Token = resD1.body.access_token;
    
    // Create Driver 2
    const mobileD2 = Math.random().toString().slice(2, 12);
    const resD2 = await request(app.getHttpServer())
      .post('/v1/auth/register')
      .send({ mobile: mobileD2, password: 'password123', role: 'DRIVER' });
    driver2Token = resD2.body.access_token;

    // Verify and set online drivers
    await prisma.driverProfile.updateMany({
      where: { accountId: { in: [resD1.body.user.id, resD2.body.user.id] } },
      data: { isOnline: true, verificationStatus: 'APPROVED' }
    });

    // Add vehicles for drivers
    const cat = await prisma.vehicleCategory.findFirst();
    await prisma.vehicle.createMany({
      data: [
        { ownerId: resD1.body.user.id, categoryId: cat!.id, make: 'Toyota', model: 'A', year: 2020, licensePlate: `D1-${Date.now()}`, status: 'APPROVED' },
        { ownerId: resD2.body.user.id, categoryId: cat!.id, make: 'Toyota', model: 'B', year: 2020, licensePlate: `D2-${Date.now()}`, status: 'APPROVED' }
      ]
    });
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await app.close();
  });

  describe('Driver Offers & Counter-Offers', () => {
    let shipmentId: string;
    let offerD1: string;
    let offerD2: string;

    it('creates a shipment and broadcasts to eligible drivers', async () => {
      const res = await request(app.getHttpServer())
        .post('/v1/shipments')
        .set('Authorization', `Bearer ${userToken}`)
        .send({ pickupLat: 31.5, pickupLng: 74.3, dropoffLat: 31.6, dropoffLng: 74.4 });
      shipmentId = res.body.id;

      await request(app.getHttpServer())
        .post(`/v1/shipments/${shipmentId}/quote`)
        .set('Authorization', `Bearer ${userToken}`);
      
      await request(app.getHttpServer())
        .post(`/v1/shipments/${shipmentId}/confirm`)
        .set('Authorization', `Bearer ${userToken}`);
      
      const offersD1 = await request(app.getHttpServer())
        .get('/v1/offers/driver')
        .set('Authorization', `Bearer ${driver1Token}`);
      
      expect(offersD1.status).toBe(200);
      const offer1 = offersD1.body.find((o: any) => o.shipmentId === shipmentId);
      expect(offer1).toBeDefined();
      expect(offer1.versions[0].proposedBy).toBe('USER');
      offerD1 = offer1.id;

      const offersD2 = await request(app.getHttpServer())
        .get('/v1/offers/driver')
        .set('Authorization', `Bearer ${driver2Token}`);
      offerD2 = offersD2.body.find((o: any) => o.shipmentId === shipmentId).id;
    });

    it('Driver 1 can counter-offer', async () => {
      const res = await request(app.getHttpServer())
        .post(`/v1/offers/${offerD1}/driver-counter`)
        .set('Authorization', `Bearer ${driver1Token}`)
        .send({ amount: 500000, terms: 'Will take 2 hours' });
      
      expect(res.status).toBe(201);
      expect(res.body.proposedBy).toBe('DRIVER');
      expect(res.body.amount).toBe(500000);
    });

    it('User accepts final terms (concurrent race simulation)', async () => {
      // Simulate race condition where User tries to accept both D1 and D2 at the exact same time
      const results = await Promise.all([
        request(app.getHttpServer())
          .post(`/v1/offers/${offerD1}/user-accept`)
          .set('Authorization', `Bearer ${userToken}`),
        request(app.getHttpServer())
          .post(`/v1/offers/${offerD2}/user-accept`)
          .set('Authorization', `Bearer ${userToken}`)
      ]);

      const statuses = results.map(r => r.status);
      expect(statuses).toContain(201); // Only one should succeed
      expect(statuses).toContain(400); // The other should fail with 400 Bad Request

      // Verify DB state
      const shipment = await prisma.shipment.findUnique({ where: { id: shipmentId } });
      expect(shipment!.status).toBe('ACCEPTED');
      expect(shipment!.driverId).not.toBeNull();
    });
  });
});
