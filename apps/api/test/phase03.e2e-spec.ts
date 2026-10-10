import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from './../src/app.module.js';
import { PrismaService } from './../src/prisma/prisma.service.js';

describe('Phase 03 Identity & Orgs (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
    prisma = app.get<PrismaService>(PrismaService);
    await app.init();
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await app.close();
  });

  const uniqueMobile = () => Math.random().toString().slice(2, 12);

  describe('Auth & Role Escalation', () => {
    it('should deny role escalation during registration', async () => {
      const res = await request(app.getHttpServer())
        .post('/v1/auth/register')
        .send({
          mobile: uniqueMobile(),
          password: 'password123',
          role: 'ADMIN',
        });

      expect(res.status).toBe(409);
      expect(res.body.message).toBe('Cannot register as ADMIN');
    });

    it('should successfully register a USER and return tokens', async () => {
      const res = await request(app.getHttpServer())
        .post('/v1/auth/register')
        .send({
          mobile: uniqueMobile(),
          password: 'password123',
          role: 'USER',
        });

      expect(res.status).toBe(201);
      expect(res.body.access_token).toBeDefined();
      expect(res.body.refresh_token).toBeDefined();
    });
  });

  describe('Session Revocation', () => {
    it('should revoke a session on logout', async () => {
      const mobile = uniqueMobile();
      // Register
      const registerRes = await request(app.getHttpServer())
        .post('/v1/auth/register')
        .send({ mobile, password: 'password123', role: 'USER' });
      
      const refreshToken = registerRes.body.refresh_token;

      // Logout
      const logoutRes = await request(app.getHttpServer())
        .post('/v1/auth/logout')
        .send({ refreshToken });
      
      expect(logoutRes.status).toBe(200);

      // Verify token is revoked in DB
      const session = await prisma.session.findUnique({ where: { refreshToken } });
      expect(session?.isRevoked).toBe(true);

      // Refresh should now fail
      const refreshRes = await request(app.getHttpServer())
        .post('/v1/auth/refresh')
        .send({ refreshToken });
      
      expect(refreshRes.status).toBe(401);
    });
  });

  describe('Organizations & Cross-Tenant Isolation', () => {
    let userA_Token: string;
    let userB_Token: string;
    let orgA_Id: string;

    beforeAll(async () => {
      const mobileA = uniqueMobile();
      const mobileB = uniqueMobile();

      const resA = await request(app.getHttpServer())
        .post('/v1/auth/register')
        .send({ mobile: mobileA, password: 'password123', role: 'USER' });
      userA_Token = resA.body.access_token;

      const resB = await request(app.getHttpServer())
        .post('/v1/auth/register')
        .send({ mobile: mobileB, password: 'password123', role: 'USER' });
      userB_Token = resB.body.access_token;
    });

    it('User A creates an organization', async () => {
      const res = await request(app.getHttpServer())
        .post('/v1/organizations')
        .set('Authorization', `Bearer ${userA_Token}`)
        .send({ name: 'User A Corp' });

      expect(res.status).toBe(201);
      expect(res.body.id).toBeDefined();
      orgA_Id = res.body.id;
    });

    it('User A can access their own organization', async () => {
      const res = await request(app.getHttpServer())
        .get(`/v1/organizations/${orgA_Id}`)
        .set('Authorization', `Bearer ${userA_Token}`);
      
      expect(res.status).toBe(200);
      expect(res.body.name).toBe('User A Corp');
    });

    it('User B is denied access to User A\'s organization', async () => {
      const res = await request(app.getHttpServer())
        .get(`/v1/organizations/${orgA_Id}`)
        .set('Authorization', `Bearer ${userB_Token}`);
      
      expect(res.status).toBe(403);
      expect(res.body.message).toBe('You are not a member of this organization');
    });
  });
});
