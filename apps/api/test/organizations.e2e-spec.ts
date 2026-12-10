import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from './../src/app.module.js';
import { PrismaService } from './../src/prisma/prisma.service.js';
import * as argon2 from 'argon2';

describe('Organizations & Auth (e2e)', () => {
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

  it('should deny role escalation', async () => {
    // Attempt to register as ADMIN without proper authorization
    const res = await request(app.getHttpServer())
      .post('/v1/auth/register')
      .send({
        mobile: uniqueMobile(),
        password: 'password123',
        role: 'ADMIN', // User tries to escalate to ADMIN
      });

    expect(res.status).toBe(409);
    expect(res.body.message).toBe('Cannot register as ADMIN');
  });

  it('should deny cross-organization access', async () => {
    // Create two users, two orgs, and verify access denial
    const resA = await request(app.getHttpServer())
      .post('/v1/auth/register')
      .send({ mobile: uniqueMobile(), password: 'password123', role: 'USER' });
    const userAToken = resA.body.access_token;

    const resB = await request(app.getHttpServer())
      .post('/v1/auth/register')
      .send({ mobile: uniqueMobile(), password: 'password123', role: 'USER' });
    const userBToken = resB.body.access_token;

    const orgRes = await request(app.getHttpServer())
      .post('/v1/organizations')
      .set('Authorization', `Bearer ${userAToken}`)
      .send({ name: 'Alpha Logistics' });

    expect(orgRes.status).toBe(201);
    const orgId = orgRes.body.id;

    // User B tries to view User A's organization
    const deniedRes = await request(app.getHttpServer())
      .get(`/v1/organizations/${orgId}`)
      .set('Authorization', `Bearer ${userBToken}`);

    expect(deniedRes.status).toBe(403);
    expect(deniedRes.body.message).toBe('You are not a member of this organization');
  });
});
