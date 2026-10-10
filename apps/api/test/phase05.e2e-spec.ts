import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from './../src/app.module.js';
import { PrismaService } from './../src/prisma/prisma.service.js';

describe('Phase 05 Shipments & Pricing (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let userToken: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
    prisma = app.get<PrismaService>(PrismaService);
    await app.init();

    const mobile = Math.random().toString().slice(2, 12);
    const res = await request(app.getHttpServer())
      .post('/v1/auth/register')
      .send({ mobile, password: 'password123', role: 'USER' });
    
    userToken = res.body.access_token;
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await app.close();
  });

  describe('Shipments & Quotes', () => {
    let shipmentId: string;

    it('creates a shipment and stops successfully', async () => {
      const res = await request(app.getHttpServer())
        .post('/v1/shipments')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          pickupLat: 31.5204,
          pickupLng: 74.3587,
          dropoffLat: 31.5204,
          dropoffLng: 74.5587, // ~19km away
          stops: [
            { lat: 31.5204, lng: 74.4587, address: 'Stop 1' }
          ]
        });
      
      expect(res.status).toBe(201);
      expect(res.body.id).toBeDefined();
      expect(res.body.status).toBe('PENDING');
      shipmentId = res.body.id;
    });

    it('generates a server-authoritative fare quote', async () => {
      const res = await request(app.getHttpServer())
        .post(`/v1/shipments/${shipmentId}/quote`)
        .set('Authorization', `Bearer ${userToken}`);
      
      expect(res.status).toBe(201);
      expect(res.body.amount).toBeGreaterThan(200000); // base fare + distance fare
      expect(res.body.currency).toBe('PKR');
    });

    it('confirms shipment with valid quote', async () => {
      const res = await request(app.getHttpServer())
        .post(`/v1/shipments/${shipmentId}/confirm`)
        .set('Authorization', `Bearer ${userToken}`);
      
      expect(res.status).toBe(201);
      expect(res.body.id).toEqual(shipmentId);
      expect(res.body.quote).toBeDefined();
    });

    it('fails to quote without pickup/dropoff', async () => {
      const res1 = await request(app.getHttpServer())
        .post('/v1/shipments')
        .set('Authorization', `Bearer ${userToken}`)
        .send({ pickupLat: null, dropoffLat: null });
      
      expect(res1.status).toBe(201);
      const badShipmentId = res1.body.id;

      const res2 = await request(app.getHttpServer())
        .post(`/v1/shipments/${badShipmentId}/quote`)
        .set('Authorization', `Bearer ${userToken}`);
      
      expect(res2.status).toBe(400);
      expect(res2.body.message).toContain('Pickup and Dropoff locations are required');
    });
  });
});
