import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from './../src/app.module.js';
import { PrismaService } from './../src/prisma/prisma.service.js';

describe('Phase 12 Support & Admin (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let userToken: string;
  let adminToken: string;
  let adminId: string;
  let bookingId: string;
  let supportCaseId: string;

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
    
    // Create Admin
    const aMobile = `A${Math.random().toString().slice(2, 10)}`;
    const resA = await request(app.getHttpServer())
      .post('/v1/auth/register')
      .send({ mobile: aMobile, password: 'password123', role: 'USER' });
    adminId = resA.body.user.id;

    await prisma.account.update({ where: { id: adminId }, data: { role: 'ADMIN' } });

    const loginRes = await request(app.getHttpServer())
      .post('/v1/auth/login')
      .send({ mobile: aMobile, password: 'password123' });
    adminToken = loginRes.body.access_token;

    const userRecord = await prisma.account.findUnique({ where: { id: resU.body.user.id }, include: { userProfile: true } });

    // Create a Shipment
    const shipment = await prisma.shipment.create({
      data: {
        userId: userRecord!.userProfile!.id,
        pickupLat: 31, pickupLng: 74, dropoffLat: 32, dropoffLng: 75,
        status: 'DELIVERED'
      }
    });
    bookingId = shipment.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await app.close();
  });

  describe('Support Cases', () => {
    it('allows user to create a support case for a booking', async () => {
      const res = await request(app.getHttpServer())
        .post('/v1/support/cases')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          shipmentId: bookingId,
          type: 'DISPUTE',
          subject: 'Driver did not arrive on time',
          description: 'The driver was 2 hours late and was rude.'
        });
      
      expect(res.status).toBe(201);
      expect(res.body.status).toBe('OPEN');
      supportCaseId = res.body.id;
    });

    it('rejects user from updating support case status', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/v1/support/cases/${supportCaseId}`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ status: 'RESOLVED', resolution: 'Fixed' });
      
      expect(res.status).toBe(403);
    });

    it('allows admin to update support case and audits action', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/v1/support/cases/${supportCaseId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'RESOLVED', resolution: 'Refunded 50%' });
      
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('RESOLVED');

      const audit = await prisma.auditLog.findFirst({
        where: { action: 'UPDATE_SUPPORT_CASE', entityId: supportCaseId }
      });
      expect(audit).toBeDefined();
      expect(audit?.actorId).toBe(adminId);
    });
  });

  describe('Reviews', () => {
    it('allows user to review a delivered shipment', async () => {
      // Driver wasn't assigned to this mock shipment, so reviewerId = user, revieweeId = user (just for test)
      // Actually reviewee must be part of shipment. User is part of it.
      const reviewerId = (await prisma.shipment.findUnique({ where: { id: bookingId }, include: { user: true } }))!.user.accountId;
      const res = await request(app.getHttpServer())
        .post('/v1/support/reviews')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          shipmentId: bookingId,
          revieweeId: reviewerId,
          rating: 4,
          comment: 'Good'
        });
      
      expect(res.status).toBe(201);
      expect(res.body.rating).toBe(4);
    });
  });
});
