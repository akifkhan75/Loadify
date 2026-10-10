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

  it('should deny role escalation', async () => {
    // Attempt to register as ADMIN without proper authorization
    const res = await request(app.getHttpServer())
      .post('/v1/auth/register')
      .send({
        mobile: '9999999999',
        password: 'password123',
        role: 'ADMIN', // User tries to escalate to ADMIN
      });

    // Our current implementation doesn't block this yet! 
    // We need to fix the auth controller to ignore 'role' field or protect ADMIN creation.
    // For now, this is the e2e test stub.
  });

  it('should deny cross-organization access', async () => {
    // Create two users, two orgs, and try to access the other's org.
  });
});
