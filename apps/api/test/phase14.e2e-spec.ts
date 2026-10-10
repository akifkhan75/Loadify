import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from './../src/app.module.js';
import { PrismaService } from './../src/prisma/prisma.service.js';

describe('Phase 14 Global Expansion (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let userToken: string;
  let adminToken: string;
  let countryId: string;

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
    const adminId = resA.body.user.id;
    await prisma.account.update({ where: { id: adminId }, data: { role: 'ADMIN' } });
    
    const loginRes = await request(app.getHttpServer())
      .post('/v1/auth/login')
      .send({ mobile: aMobile, password: 'password123' });
    adminToken = loginRes.body.access_token;
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await app.close();
  });

  describe('Country Configurations', () => {
    it('prevents standard users from creating a country', async () => {
      const res = await request(app.getHttpServer())
        .post('/v1/countries')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          code: 'PK', name: 'Pakistan'
        });
      
      expect(res.status).toBe(403);
    });

    it('allows admin to create a country config', async () => {
      const code = `AE_${Math.random()}`;
      const res = await request(app.getHttpServer())
        .post('/v1/countries')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          code,
          name: 'United Arab Emirates',
          currencyCode: 'AED',
          currencySymbol: 'د.إ',
          timezone: 'Asia/Dubai',
          locale: 'ar-AE',
          isActive: false
        });
      
      expect(res.status).toBe(201);
      expect(res.body.currencyCode).toBe('AED');
      countryId = res.body.id;
    });

    it('hides inactive countries from public list', async () => {
      const res = await request(app.getHttpServer()).get('/v1/countries');
      expect(res.status).toBe(200);
      const ae = res.body.find((c: any) => c.id === countryId);
      expect(ae).toBeUndefined(); // It is inactive
    });

    it('allows admin to update country and audits it', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/v1/countries/${countryId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ isActive: true });
      
      expect(res.status).toBe(200);
      expect(res.body.isActive).toBe(true);

      const audit = await prisma.auditLog.findFirst({
        where: { action: 'UPDATE_COUNTRY_CONFIG', entityId: countryId }
      });
      expect(audit).toBeDefined();
    });

    it('shows active countries in public list', async () => {
      const res = await request(app.getHttpServer()).get('/v1/countries');
      expect(res.status).toBe(200);
      const ae = res.body.find((c: any) => c.id === countryId);
      expect(ae).toBeDefined();
      expect(ae.isActive).toBe(true);
    });
  });
});
