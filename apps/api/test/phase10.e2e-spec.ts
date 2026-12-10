import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from './../src/app.module.js';
import { PrismaService } from './../src/prisma/prisma.service.js';

describe('Phase 10 Business Portal (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let userToken: string;
  let unauthorizedToken: string;
  let orgId: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
    prisma = app.get<PrismaService>(PrismaService);
    await app.init();

    // Create Business User
    const resU = await request(app.getHttpServer())
      .post('/v1/auth/register')
      .send({ mobile: `B${Math.random().toString().slice(2, 10)}`, password: 'password123', role: 'USER' });
    userToken = resU.body.access_token;
    
    // Create Unauthorized User
    const resU2 = await request(app.getHttpServer())
      .post('/v1/auth/register')
      .send({ mobile: `U${Math.random().toString().slice(2, 10)}`, password: 'password123', role: 'USER' });
    unauthorizedToken = resU2.body.access_token;

    // Create Org
    const resOrg = await request(app.getHttpServer())
      .post('/v1/organizations')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ name: 'Logistics Co', taxId: 'TAX123' });
    orgId = resOrg.body.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await app.close();
  });

  describe('Bulk Import (CSV JSON array)', () => {
    it('rejects unauthorized access', async () => {
      const res = await request(app.getHttpServer())
        .post(`/v1/business/${orgId}/imports`)
        .set('Authorization', `Bearer ${unauthorizedToken}`)
        .send({ rows: [{ pickupLat: 31, pickupLng: 74, dropoffLat: 32, dropoffLng: 75 }] });
      
      expect(res.status).toBe(403);
    });

    it('processes rows correctly and marks failures', async () => {
      const res = await request(app.getHttpServer())
        .post(`/v1/business/${orgId}/imports`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          rows: [
            { pickupLat: 31, pickupLng: 74, dropoffLat: 32, dropoffLng: 75 }, // valid
            { pickupLat: 31, pickupLng: 74 } // invalid
          ]
        });
      
      expect(res.status).toBe(201);
      expect(res.body.totalRows).toBe(2);
      expect(res.body.successfulRows).toBe(1);
      expect(res.body.failedRows).toBe(1);

      // Verify Shipment created
      const shipments = await request(app.getHttpServer())
        .get(`/v1/business/${orgId}/shipments`)
        .set('Authorization', `Bearer ${userToken}`);
      
      expect(shipments.body.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe('Recurring Templates', () => {
    it('creates and lists recurring templates', async () => {
      const createRes = await request(app.getHttpServer())
        .post(`/v1/business/${orgId}/recurring`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          cronExpression: '0 9 * * 1', // every monday 9am
          payloadTemplate: { pickupLat: 31, pickupLng: 74, dropoffLat: 32, dropoffLng: 75 }
        });
      
      expect(createRes.status).toBe(201);
      expect(createRes.body.cronExpression).toBe('0 9 * * 1');

      const listRes = await request(app.getHttpServer())
        .get(`/v1/business/${orgId}/recurring`)
        .set('Authorization', `Bearer ${userToken}`);
      
      expect(listRes.body.length).toBe(1);
      expect(listRes.body[0].isActive).toBe(true);
    });
  });
});
