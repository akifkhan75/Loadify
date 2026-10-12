import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from './../src/app.module.js';
import { PrismaService } from './../src/prisma/prisma.service.js';

describe('Phase 04 Fleet & Cargo (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let userToken: string;
  let userId: string;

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
    userId = res.body.user.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await app.close();
  });

  describe('Service Areas', () => {
    it('should fetch service areas (Lahore, Karachi seeded)', async () => {
      const res = await request(app.getHttpServer()).get('/v1/service-areas');
      expect(res.status).toBe(200);
      expect(res.body.length).toBeGreaterThanOrEqual(2);
      expect(res.body.some((sa: any) => sa.name === 'Lahore')).toBe(true);
    });
  });

  describe('Vehicle & Cargo Compatibility', () => {
    let categoryId: string;
    let vehicleId: string;
    let shipmentId: string;
    let cargoId: string;

    beforeAll(async () => {
      const cat = await prisma.vehicleCategory.findFirst({ where: { name: 'Shehzore' } });
      categoryId = cat!.id;

      // Fetch the UserProfile ID for the driver/user
      const userProfile = await prisma.userProfile.findUnique({
        where: { accountId: userId },
      });

      // Seed a Shipment for the driver
      const shipment = await prisma.shipment.create({
        data: {
          userId: userProfile!.id, 
          status: 'PENDING',
        }
      });
      shipmentId = shipment.id;
    });

    it('Driver can register a vehicle in PENDING status', async () => {
      const res = await request(app.getHttpServer())
        .post('/v1/vehicles')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          categoryId,
          make: 'Hyundai',
          model: 'Shehzore',
          year: 2022,
          licensePlate: `LEA-${Math.floor(Math.random() * 10000)}`,
        });
      
      expect(res.status).toBe(201);
      expect(res.body.status).toBe('PENDING'); // Prevent client from marking approved
      vehicleId = res.body.id;
    });

    it('Driver can create a cargo profile for a shipment', async () => {
      const res = await request(app.getHttpServer())
        .post(`/v1/cargo/${shipmentId}`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          weight: 2000, // 2 tons, exceeds Shehzore's max capacity (1500)
          length: 12,
        });
      
      expect(res.status).toBe(201);
      cargoId = res.body.id;
    });

    it('System denies compatibility when cargo weight exceeds payload capacity', async () => {
      const res = await request(app.getHttpServer())
        .get(`/v1/cargo/${cargoId}/compatibility/${categoryId}`)
        .set('Authorization', `Bearer ${userToken}`);
      
      expect(res.status).toBe(200);
      expect(res.body.compatible).toBe(false);
      expect(res.body.reason).toContain('Weight exceeds maximum capacity');
    });
  });
});
