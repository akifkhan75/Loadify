// Boots the real AppModule with the production HTTP configuration (configureApp) and only Prisma mocked,
// so guards, strategy, cookies, CSRF, validation pipe, exception filter, interceptors and CORS run together.
const SECRET = 'http-integration-jwt-secret-0123456789';
const WEBHOOK_SECRET = 'http-integration-webhook-secret';

vi.hoisted(() => {
  process.env.JWT_SECRET = 'http-integration-jwt-secret-0123456789';
  process.env.WEBHOOK_SECRET = 'http-integration-webhook-secret';
  process.env.COOKIE_AUTH_ENABLED = 'true';
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL = 'postgresql://unused';
  process.env.CORS_ALLOWED_ORIGINS = 'https://portal.loadify.test';
  delete process.env.REDIS_URL;
});

import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import * as jwt from 'jsonwebtoken';
import * as argon2 from 'argon2';
import { createHash, createHmac } from 'node:crypto';
import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';
import { PrismaService } from './prisma/prisma.service.js';

function makePrisma() {
  const models: Record<string, any> = {};
  const model = (name: string) =>
    (models[name] ??= new Proxy({}, { get: (t: any, fn: string | symbol) => (typeof fn === 'symbol' || fn === 'then' ? undefined : (t[fn] ??= vi.fn())) }));
  const root: any = new Proxy(
    {},
    {
      get: (_t, prop: string | symbol) => {
        if (typeof prop === 'symbol' || prop === 'then' || /^(on|before|after)[A-Z]/.test(prop)) return undefined;
        if (prop === '$transaction') return async (arg: any) => (Array.isArray(arg) ? Promise.all(arg) : arg(root));
        if (prop === '$connect' || prop === '$disconnect') return async () => undefined;
        if (prop === '$queryRaw' || prop === '$queryRawUnsafe') return async () => [1];
        return model(prop);
      },
    },
  );
  return root;
}

const token = (role = 'USER', id = 'u1', extra: Record<string, unknown> = {}) =>
  jwt.sign({ sub: id, mobile: '+923001234567', role, mfaVerified: true, sid: 'sess-1', ...extra }, SECRET, { expiresIn: '15m' });
const setCookies = (res: { headers: any }): string[] => (res.headers['set-cookie'] as unknown as string[]) ?? [];
const cookieValue = (res: { headers: any }, name: string): string =>
  setCookies(res).find((c) => c.startsWith(`${name}=`))!.split(';')[0].split('=')[1];
const UUID = {
  chat: '11111111-1111-4111-8111-111111111111',
  payment: '22222222-2222-4222-8222-222222222222',
  shipment: '33333333-3333-4333-8333-333333333333',
};
const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');

describe('HTTP integration (real pipeline, mocked Prisma)', () => {
  let app: INestApplication;
  let prisma: any;
  let http: any;
  const saved = { ip: process.env.ADMIN_IP_ALLOWLIST, mfa: process.env.MFA_ENFORCE };

  beforeAll(async () => {
    prisma = makePrisma();
    const mod = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();
    app = mod.createNestApplication({ rawBody: true, logger: false });
    configureApp(app);
    await app.init();
    http = app.getHttpServer();
    prisma.session.findFirst.mockResolvedValue({ id: 'sess-1' }); // every test token's session is live
    prisma.session.create.mockResolvedValue({ id: 'sess-1' });
  });

  afterAll(async () => {
    await app?.close();
  });

  afterEach(() => {
    saved.ip === undefined ? delete process.env.ADMIN_IP_ALLOWLIST : (process.env.ADMIN_IP_ALLOWLIST = saved.ip);
    saved.mfa === undefined ? delete process.env.MFA_ENFORCE : (process.env.MFA_ENFORCE = saved.mfa);
  });

  describe('platform behaviour', () => {
    it('serves liveness without auth and sets security + request-id headers', async () => {
      const res = await request(http).get('/api/v1/health').expect(200);
      expect(res.body.status).toBe('OK');
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['content-security-policy']).toContain("frame-ancestors 'none'");
      expect(res.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
      expect(res.headers['x-powered-by']).toBeUndefined();
    });

    it('echoes a safe request id and replaces an unsafe one', async () => {
      const safe = await request(http).get('/api/v1/health').set('x-request-id', 'trace-abc_123');
      expect(safe.headers['x-request-id']).toBe('trace-abc_123');
      const unsafe = await request(http).get('/api/v1/health').set('x-request-id', 'bad id with spaces');
      expect(unsafe.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    });

    it('reports readiness from the database check', async () => {
      const res = await request(http).get('/api/v1/health/ready').expect(200);
      expect(res.body).toMatchObject({ status: 'READY', checks: { database: 'up' } });
    });

    it('returns the standard error envelope with the request id for unknown routes', async () => {
      const res = await request(http).get('/api/v1/nope').set('x-request-id', 'rid-404').expect(404);
      expect(res.body).toMatchObject({ success: false, code: 'NotFoundException', requestId: 'rid-404', path: '/api/v1/nope' });
    });

    it('hides internal error details from clients', async () => {
      prisma.ledgerEntry.findMany.mockRejectedValueOnce(new Error('relation "ledger" at postgres://secret-host'));
      const res = await request(http).get('/api/v1/payments/ledger').set('Authorization', `Bearer ${token()}`).expect(500);
      expect(res.body).toMatchObject({ success: false, message: 'Internal server error', code: 'INTERNAL_SERVER_ERROR' });
      expect(JSON.stringify(res.body)).not.toContain('secret-host');
    });

    describe('CORS', () => {
      it('allows the configured origin with credentials and the CSRF header', async () => {
        const res = await request(http)
          .options('/api/v1/shipments')
          .set('Origin', 'https://portal.loadify.test')
          .set('Access-Control-Request-Method', 'POST')
          .set('Access-Control-Request-Headers', 'content-type,x-csrf-token');
        expect(res.headers['access-control-allow-origin']).toBe('https://portal.loadify.test');
        expect(res.headers['access-control-allow-credentials']).toBe('true');
        expect(res.headers['access-control-allow-headers'].toLowerCase()).toContain('x-csrf-token');
      });

      it('does not grant CORS to other origins', async () => {
        const res = await request(http).get('/api/v1/health').set('Origin', 'https://evil.example');
        expect(res.headers['access-control-allow-origin']).toBeUndefined();
      });
    });
  });

  describe('authentication & validation', () => {
    it('rejects missing, malformed, expired, wrong-secret and wrong-algorithm tokens', async () => {
      const bad = [
        undefined,
        'Bearer garbage',
        `Bearer ${jwt.sign({ sub: 'u1', role: 'USER' }, 'other-secret')}`,
        `Bearer ${jwt.sign({ sub: 'u1', role: 'USER' }, SECRET, { expiresIn: -10 })}`,
        `Bearer ${jwt.sign({ sub: 'u1', role: 'USER' }, SECRET, { algorithm: 'HS512' })}`,
      ];
      for (const h of bad) {
        const r = request(http).get('/api/v1/payments/ledger');
        if (h) r.set('Authorization', h);
        await r.expect(401);
      }
    });

    it('notifications are private to the caller; device tokens validate and re-point to the caller', async () => {
      await request(http).get('/api/v1/notifications').expect(401);
      prisma.notification.findMany.mockResolvedValueOnce([{ id: 'n1', title: 't', body: 'b', data: null, readAt: null, createdAt: new Date() }]);
      prisma.notification.count.mockResolvedValueOnce(1);
      const res = await request(http).get('/api/v1/notifications').set('Authorization', `Bearer ${token('USER', 'acc-9')}`).expect(200);
      expect(res.body.unread).toBe(1);
      expect(prisma.notification.findMany.mock.calls.at(-1)![0].where).toEqual({ userId: 'acc-9' });

      await request(http).post('/api/v1/notifications/devices').set('Authorization', `Bearer ${token()}`).send({ token: 'short', platform: 'ios' }).expect(400);
      prisma.deviceToken.findMany.mockResolvedValueOnce([]);
      await request(http).post('/api/v1/notifications/devices').set('Authorization', `Bearer ${token('USER', 'acc-9')}`).send({ token: 'fcm-token-abcdefghijklmnop', platform: 'ios', accountId: 'victim' }).expect(200);
      expect(prisma.deviceToken.upsert.mock.calls.at(-1)![0].create.accountId).toBe('acc-9');
    });

    it('stops honouring an unexpired access token as soon as its session is revoked', async () => {
      await request(http).get('/api/v1/shipments').set('Authorization', `Bearer ${token()}`).expect(200);
      prisma.session.findFirst.mockResolvedValueOnce(null); // logged out / revoked / refresh-token reuse detected
      await request(http).get('/api/v1/shipments').set('Authorization', `Bearer ${token()}`).expect(401);
      await request(http).get('/api/v1/shipments').set('Authorization', `Bearer ${jwt.sign({ sub: 'u1', role: 'USER' }, SECRET, { expiresIn: '15m' })}`).expect(401); // no sid
    });

    it('serves the vehicle type list (not mistaken for a shipment id) to signed-in users only', async () => {
      await request(http).get('/api/v1/shipments/vehicle-categories').expect(401);
      prisma.vehicleCategory.findMany.mockResolvedValue([{ id: 'c1', name: 'Shehzore', minPayloadCapacity: 1, maxPayloadCapacity: 3000 }]);
      const res = await request(http).get('/api/v1/shipments/vehicle-categories').set('Authorization', `Bearer ${token()}`).expect(200);
      expect(res.body).toEqual([{ id: 'c1', name: 'Shehzore', minPayloadCapacity: 1, maxPayloadCapacity: 3000 }]);
    });

    it('validates bodies before they reach the service (400 with details, nothing persisted)', async () => {
      const res = await request(http)
        .post('/api/v1/shipments')
        .set('Authorization', `Bearer ${token()}`)
        .send({ pickupLat: '31.5', pickupLng: 74, dropoffLat: 95, dropoffLng: 67, status: 'DELIVERED' })
        .expect(400);
      expect(res.body).toMatchObject({ success: false, code: 'BadRequestException' });
      expect(res.body.errors.join(' ')).toMatch(/pickupLat|dropoffLat/);
      expect(prisma.shipment.create).not.toHaveBeenCalled();
    });

    it('strips unknown fields (no client-controlled status) on valid requests', async () => {
      prisma.userProfile.findUnique.mockResolvedValue({ id: 'up1' });
      prisma.shipment.create.mockResolvedValue({ id: 's1' });
      await request(http)
        .post('/api/v1/shipments')
        .set('Authorization', `Bearer ${token()}`)
        .send({ pickupLat: 31.5, pickupLng: 74.3, dropoffLat: 24.8, dropoffLng: 67, status: 'DELIVERED', userId: 'victim', scheduledPickupTime: '2030-01-01T10:00:00Z' })
        .expect(201);
      const data = prisma.shipment.create.mock.calls[0][0].data;
      expect(data.status).toBe('PENDING');
      expect(data.userId).toBe('up1');
      expect(data.pickupTime).toEqual(new Date('2030-01-01T10:00:00Z'));
    });

    it('rejects non-UUID path ids with a 400 before any lookup', async () => {
      prisma.chat.findUnique.mockClear();
      const res = await request(http).get('/api/v1/chat/not-a-uuid').set('Authorization', `Bearer ${token()}`).expect(400);
      expect(res.body.message).toMatch(/uuid/i);
      expect(prisma.chat.findUnique).not.toHaveBeenCalled();
    });

    it('bounds storage verify query parameters', async () => {
      await request(http).get('/api/v1/storage/verify').set('Authorization', `Bearer ${token()}`).expect(400);
      const ok = await request(http)
        .get('/api/v1/storage/verify')
        .query({ objectKey: 'uploads/a.png', op: 'upload', exp: '1', sig: 'abc' })
        .set('Authorization', `Bearer ${token()}`)
        .expect(200);
      expect(ok.body).toEqual({ valid: false });
    });

    it('serves /auth/me and /organizations for the caller only, and requires auth', async () => {
      await request(http).get('/api/v1/auth/me').expect(401);
      await request(http).get('/api/v1/organizations').expect(401);
      prisma.account.findUnique.mockResolvedValueOnce({ id: 'u1', mobile: '+92', role: 'USER' });
      const me = await request(http).get('/api/v1/auth/me').set('Authorization', `Bearer ${token()}`).expect(200);
      expect(me.body).toEqual({ id: 'u1', mobile: '+92', role: 'USER' });
      prisma.organizationMembership.findMany.mockResolvedValueOnce([{ role: 'OWNER', organization: { id: UUID.chat, name: 'Acme', taxId: null } }]);
      const orgs = await request(http).get('/api/v1/organizations').set('Authorization', `Bearer ${token()}`).expect(200);
      expect(orgs.body).toEqual([{ id: UUID.chat, name: 'Acme', role: 'OWNER' }]);
      expect(prisma.organizationMembership.findMany.mock.calls.at(-1)![0].where).toEqual({ accountId: 'u1' });
    });

    it('serves the organization dashboard only to members, with no secrets', async () => {
      const org = '44444444-4444-4444-8444-444444444444';
      prisma.organizationMembership.findFirst.mockResolvedValueOnce(null);
      await request(http).get(`/api/v1/business/${org}/dashboard`).set('Authorization', `Bearer ${token()}`).expect(403);
      await request(http).get(`/api/v1/business/${org}/dashboard`).expect(401);
      prisma.organizationMembership.findFirst.mockResolvedValueOnce({ role: 'MEMBER' });
      prisma.organizationMembership.findMany.mockResolvedValueOnce([{ accountId: 'u1' }]);
      prisma.userProfile.findMany.mockResolvedValueOnce([{ id: 'p1' }]);
      prisma.shipment.findMany.mockResolvedValue([]);
      prisma.shipment.count.mockResolvedValue(2);
      prisma.shipment.findFirst.mockResolvedValue(null);
      prisma.payment.groupBy.mockResolvedValue([{ currency: 'PKR', _sum: { amount: 12345 } }]);
      const res = await request(http).get(`/api/v1/business/${org}/dashboard`).set('Authorization', `Bearer ${token()}`).expect(200);
      expect(res.body.counts.active).toBe(2);
      expect(res.body.spendThisMonth).toEqual([{ currency: 'PKR', amountMinor: 12345 }]);
      await request(http).get('/api/v1/business/not-a-uuid/dashboard').set('Authorization', `Bearer ${token()}`).expect(400);
    });

    it('handover codes: only the owning customer can read them; drivers never see them in responses', async () => {
      const ship = UUID.shipment;
      // a driver (no user profile) is refused
      prisma.userProfile.findUnique.mockResolvedValueOnce(null);
      prisma.shipment.findUnique.mockResolvedValueOnce({ id: ship, userId: 'up1', status: 'IN_TRANSIT', otpPickup: '123456', otpDelivery: '654321', proofOfPickup: null, proofOfDelivery: null });
      await request(http).get(`/api/v1/shipments/${ship}/handover-codes`).set('Authorization', `Bearer ${token('DRIVER', 'drv1')}`).expect(403);
      await request(http).get(`/api/v1/shipments/${ship}/handover-codes`).expect(401);
      await request(http).get('/api/v1/shipments/not-a-uuid/handover-codes').set('Authorization', `Bearer ${token()}`).expect(400);

      // the owner gets both codes
      prisma.userProfile.findUnique.mockResolvedValueOnce({ id: 'up1' });
      prisma.shipment.findUnique.mockResolvedValueOnce({ id: ship, userId: 'up1', status: 'IN_TRANSIT', otpPickup: '123456', otpDelivery: '654321', proofOfPickup: null, proofOfDelivery: null });
      const ok = await request(http).get(`/api/v1/shipments/${ship}/handover-codes`).set('Authorization', `Bearer ${token()}`).expect(200);
      expect(ok.body).toEqual({ pickupCode: '123456', deliveryCode: '654321' });

      // a driver's offers never carry the codes of the shipments they were assigned
      prisma.driverProfile.findUnique.mockResolvedValueOnce({ id: 'dp1', accountId: 'drv1' });
      prisma.offer.findMany.mockResolvedValueOnce([{ id: 'o1', shipment: { id: ship, status: 'ACCEPTED', otpPickup: '123456', otpDelivery: '654321', otpFailedAttempts: 0 }, versions: [] }]);
      const offers = await request(http).get('/api/v1/offers/driver').set('Authorization', `Bearer ${token('DRIVER', 'drv1')}`).expect(200);
      expect(JSON.stringify(offers.body)).not.toMatch(/123456|654321|otp/i);
    });

    describe('rate cards (admin)', () => {
      const body = { currency: 'PKR', baseFareMinor: 200000, perKmMinor: 15000, perExtraKgMinor: 1000 };
      const post = (role: string, payload: object = body) =>
        request(http).post('/api/v1/admin/rate-cards').set('Authorization', `Bearer ${token(role, 'adm1')}`).send(payload);

      it('is closed to everyone but a verified admin', async () => {
        await request(http).get('/api/v1/admin/rate-cards').expect(401);
        await post('USER').expect(403);
        await post('DRIVER').expect(403);
        process.env.ADMIN_IP_ALLOWLIST = '203.0.113.9';
        await post('ADMIN').expect(403);
      });

      it('validates amounts, then creates and audits', async () => {
        prisma.account.findUnique.mockResolvedValue({ id: 'adm1', mfaEnabled: false });
        await post('ADMIN', { ...body, baseFareMinor: 10.5 }).expect(400);
        prisma.rateCard.create.mockResolvedValueOnce({ id: 'rc1', ...body });
        prisma.auditLog.create.mockClear();
        await post('ADMIN').expect(201);
        expect(prisma.auditLog.create.mock.calls.at(-1)![0].data).toMatchObject({ actorId: 'adm1', action: 'RATE_CARD_CREATED' });
        await request(http).patch('/api/v1/admin/rate-cards/not-a-uuid').set('Authorization', `Bearer ${token('ADMIN', 'adm1')}`).send({}).expect(400);
      });
    });

    describe('handover reset (admin)', () => {
      const reset = (role: string, id = 'adm1', body: unknown = { reason: 'driver locked out; identity verified by phone' }, extra: Record<string, unknown> = {}) =>
        request(http).post(`/api/v1/shipments/${UUID.shipment}/handover/reset`).set('Authorization', `Bearer ${token(role, id, extra)}`).send(body as object);

      it('is closed to customers and drivers', async () => {
        await reset('USER', 'u1').expect(403);
        await reset('DRIVER', 'drv1').expect(403);
        await request(http).post(`/api/v1/shipments/${UUID.shipment}/handover/reset`).send({ reason: 'driver locked out; verified' }).expect(401);
      });

      it('requires an IP on the allowlist and a verified second factor', async () => {
        process.env.ADMIN_IP_ALLOWLIST = '203.0.113.9';
        await reset('ADMIN').expect(403);
        delete process.env.ADMIN_IP_ALLOWLIST;
        prisma.account.findUnique.mockResolvedValueOnce({ id: 'adm1', mfaEnabled: true });
        await reset('ADMIN', 'adm1', undefined, { mfaVerified: false }).expect(403);
      });

      it('validates the body, then resets and audits without echoing any code', async () => {
        prisma.account.findUnique.mockResolvedValue({ id: 'adm1', mfaEnabled: false });
        await reset('ADMIN', 'adm1', { reason: 'short' }).expect(400);
        prisma.shipment.findUnique.mockResolvedValueOnce({ id: UUID.shipment, status: 'IN_TRANSIT', driverId: 'dp1', otpFailedAttempts: 5 });
        prisma.auditLog.create.mockClear();
        const res = await reset('ADMIN', 'adm1', { reason: 'driver locked out; identity verified by phone', regenerate: true }).expect(201);
        expect(res.body).toEqual({ shipmentId: UUID.shipment, attemptsReset: true, regenerated: true });
        expect(prisma.auditLog.create.mock.calls.at(-1)![0].data).toMatchObject({ actorId: 'adm1', action: 'HANDOVER_RESET', entityId: UUID.shipment });
      });
    });

    it('customer reads: shipments and offers are owner-only; driver jobs are driver-only and carry no codes', async () => {
      const ship = UUID.shipment;
      await request(http).get('/api/v1/shipments').expect(401);
      await request(http).get(`/api/v1/shipments/${ship}`).expect(401);
      await request(http).get('/api/v1/shipments/not-a-uuid/offers').set('Authorization', `Bearer ${token()}`).expect(400);

      // a customer without ownership is refused on detail and offers
      prisma.userProfile.findUnique.mockResolvedValue({ id: 'up1' });
      prisma.shipment.findUnique.mockResolvedValueOnce({ id: ship, userId: 'someone-else' });
      await request(http).get(`/api/v1/shipments/${ship}`).set('Authorization', `Bearer ${token()}`).expect(403);
      prisma.shipment.findUnique.mockResolvedValueOnce({ id: ship, userId: 'someone-else' });
      await request(http).get(`/api/v1/shipments/${ship}/offers`).set('Authorization', `Bearer ${token()}`).expect(403);

      // the owner sees their list without any handover code
      prisma.shipment.findMany.mockResolvedValueOnce([{ id: ship, userId: 'up1', status: 'ACCEPTED', otpPickup: '123456', otpDelivery: '654321', driver: null, quote: null, payment: null, cargoProfile: null, createdAt: new Date(), updatedAt: new Date() }]);
      const list = await request(http).get('/api/v1/shipments').set('Authorization', `Bearer ${token()}`).expect(200);
      expect(list.body).toHaveLength(1);
      expect(JSON.stringify(list.body)).not.toMatch(/123456|654321|otp/i);

      // driver endpoints: customers are refused, drivers get jobs without codes
      await request(http).get('/api/v1/driver/jobs').set('Authorization', `Bearer ${token('USER')}`).expect(403);
      prisma.driverProfile.findUnique.mockResolvedValueOnce({ id: 'dp1', accountId: 'drv1' });
      prisma.shipment.findMany.mockResolvedValue([{ id: ship, status: 'ACCEPTED', updatedAt: new Date(), user: { account: { firstName: 'Hira' } }, quote: null, payment: null, cargoProfile: null, proofOfPickup: null, proofOfDelivery: null, otpPickup: '123456', otpDelivery: '654321' }]);
      const jobs = await request(http).get('/api/v1/driver/jobs').set('Authorization', `Bearer ${token('DRIVER', 'drv1')}`).expect(200);
      expect(jobs.body.active[0]).toMatchObject({ id: ship, customerFirstName: 'Hira' });
      expect(JSON.stringify(jobs.body)).not.toMatch(/123456|654321|otp/i);
    });

    it('driver status: DRIVER-only, validated, and only approved drivers can go online', async () => {
      await request(http).patch('/api/v1/driver/status').send({ isOnline: true }).expect(401);
      await request(http).patch('/api/v1/driver/status').set('Authorization', `Bearer ${token('USER')}`).send({ isOnline: true }).expect(403);
      await request(http).patch('/api/v1/driver/status').set('Authorization', `Bearer ${token('DRIVER', 'drv1')}`).send({ isOnline: 'yes' }).expect(400);
      prisma.driverProfile.findUnique.mockResolvedValueOnce({ id: 'dp1', verificationStatus: 'PENDING' });
      await request(http).patch('/api/v1/driver/status').set('Authorization', `Bearer ${token('DRIVER', 'drv1')}`).send({ isOnline: true }).expect(403);
      prisma.driverProfile.findUnique.mockResolvedValueOnce({ id: 'dp1', verificationStatus: 'APPROVED' });
      prisma.driverProfile.update.mockResolvedValueOnce({});
      const ok = await request(http).patch('/api/v1/driver/status').set('Authorization', `Bearer ${token('DRIVER', 'drv1')}`).send({ isOnline: true }).expect(200);
      expect(ok.body).toEqual({ isOnline: true });
    });

    it('the old stub driver endpoint no longer pretends to succeed', async () => {
      await request(http).post(`/api/v1/driver/requests/${UUID.shipment}/respond`).set('Authorization', `Bearer ${token('DRIVER', 'drv1')}`).send({ response: 'ACCEPT' }).expect(404);
    });

    it('rejects a malformed login body', async () => {
      await request(http).post('/api/v1/auth/login').send({}).expect(400);
    });
  });

  describe('authorization', () => {
    it('keeps driver-only routes away from customers', async () => {
      await request(http).get('/api/v1/driver/dashboard').set('Authorization', `Bearer ${token('USER')}`).expect(403);
      prisma.driverProfile.findUnique.mockResolvedValue({ isOnline: true, verificationStatus: 'APPROVED', driverOffers: [] });
      const res = await request(http).get('/api/v1/driver/dashboard').set('Authorization', `Bearer ${token('DRIVER', 'drv1')}`).expect(200);
      expect(res.body).toMatchObject({ isOnline: true, requests: [] });
      expect(prisma.driverProfile.findUnique.mock.calls[0][0].where).toEqual({ accountId: 'drv1' });
    });

    it('chat: participants only, and the sender is always the caller', async () => {
      prisma.chat.findUnique.mockResolvedValue({ id: 'c1', shipment: { user: { accountId: 'cust' }, driver: { accountId: 'drv' } } });
      await request(http).get(`/api/v1/chat/${UUID.chat}`).set('Authorization', `Bearer ${token('USER', 'stranger')}`).expect(403);
      prisma.chatMessage.create.mockResolvedValue({ id: 'm1' });
      await request(http)
        .post(`/api/v1/chat/${UUID.chat}/message`)
        .set('Authorization', `Bearer ${token('USER', 'cust')}`)
        .send({ text: 'hello', senderId: 'drv' })
        .expect(201);
      expect(prisma.chatMessage.create.mock.calls[0][0].data).toEqual({ chatId: UUID.chat, senderId: 'cust', text: 'hello' });
    });

    describe('admin finance actions (cash reconcile)', () => {
      const call = (role: string, id = 'adm1', extra: Record<string, unknown> = {}) =>
        request(http).post(`/api/v1/payments/${UUID.payment}/cash/reconcile`).set('Authorization', `Bearer ${token(role, id, extra)}`);

      it('forbids non-admins', async () => {
        await call('USER').expect(403);
        await call('DRIVER', 'drv1').expect(403);
      });

      it('enforces the admin IP allowlist', async () => {
        process.env.ADMIN_IP_ALLOWLIST = '203.0.113.9';
        await call('ADMIN').expect(403);
      });

      it('requires a verified second factor for MFA-enabled admins', async () => {
        prisma.account.findUnique.mockResolvedValue({ id: 'adm1', mfaEnabled: true });
        await call('ADMIN', 'adm1', { mfaVerified: false }).expect(403);
      });

      it('reaches the service once every guard passes (and 404s on an unknown payment)', async () => {
        prisma.account.findUnique.mockResolvedValue({ id: 'adm1', mfaEnabled: false });
        prisma.payment.findUnique.mockResolvedValue(null);
        const res = await call('ADMIN').expect(404);
        expect(res.body.message).toBe('Payment not found');
      });
    });
  });

  describe('payment webhooks (raw body + HMAC)', () => {
    const body = JSON.stringify({ id: 'evt_1', type: 'payment_intent.succeeded', data: { object: { id: 'pi_1' } } });
    const sig = (b: string, secret = WEBHOOK_SECRET) => createHmac('sha256', secret).update(b).digest('hex');

    it('rejects a missing or wrong signature', async () => {
      await request(http).post('/api/v1/payments/webhook/stripe').set('Content-Type', 'application/json').send(body).expect(400);
      await request(http)
        .post('/api/v1/payments/webhook/stripe')
        .set('Content-Type', 'application/json')
        .set('x-signature', sig(body, 'wrong-secret'))
        .send(body)
        .expect(400);
    });

    it('verifies against the exact bytes received, so re-formatted JSON with the same content is rejected', async () => {
      const reformatted = JSON.stringify(JSON.parse(body), null, 2);
      await request(http)
        .post('/api/v1/payments/webhook/stripe')
        .set('Content-Type', 'application/json')
        .set('x-signature', sig(body))
        .send(reformatted)
        .expect(400);
    });

    it('accepts a correct signature over the raw body without needing authentication', async () => {
      prisma.webhookEvent.findUnique.mockResolvedValue(null);
      prisma.payment.findFirst.mockResolvedValue(null);
      const res = await request(http)
        .post('/api/v1/payments/webhook/stripe')
        .set('Content-Type', 'application/json')
        .set('x-signature', sig(body))
        .send(body);
      expect(res.status).toBe(404);
      expect(res.body.message).toBe('Payment not found for provider id');
    });
  });

  describe('idempotency', () => {
    it('replays the stored response for an authenticated repeat request without re-executing it', async () => {
      prisma.payment.findUnique.mockClear();
      const payload = { shipmentId: 's1' };
      const hash = sha256(JSON.stringify(payload));
      prisma.idempotencyRecord.findFirst.mockResolvedValueOnce({ requestHash: hash, responseBody: { replayed: true } });
      const res = await request(http)
        .post('/api/v1/payments/cash-collect')
        .set('Authorization', `Bearer ${token('DRIVER', 'drv1')}`)
        .set('Idempotency-Key', 'key-1')
        .send(payload);
      expect(res.body).toEqual({ replayed: true });
      expect(prisma.payment.findUnique).not.toHaveBeenCalled();
    });

    it('refuses to reuse a key with a different payload', async () => {
      prisma.idempotencyRecord.findFirst.mockResolvedValueOnce({ requestHash: 'something-else', responseBody: {} });
      await request(http)
        .post('/api/v1/payments/cash-collect')
        .set('Authorization', `Bearer ${token('DRIVER', 'drv1')}`)
        .set('Idempotency-Key', 'key-2')
        .send({ shipmentId: 's1' })
        .expect(409);
    });
  });

  describe('cookie session lifecycle (cookie jar applies Path/expiry rules like a browser)', () => {
    const cookieNames = (res: any) => setCookies(res).map((c) => c.split('=')[0]).sort();

    async function login() {
      const hash = await argon2.hash('secret123', { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 });
      prisma.account.findUnique.mockResolvedValueOnce({ id: 'u1', mobile: '+923001234567', password: hash, role: 'USER', failedLoginCount: 0, lockedUntil: null, mfaEnabled: false });
      const agent = request.agent(http);
      const res = await agent.post('/api/v1/auth/login').send({ mobile: '+923001234567', password: 'secret123' }).expect(200);
      return { agent, res };
    }

    it('login sets httpOnly cookies and never puts tokens in the body', async () => {
      const { res } = await login();
      expect(cookieNames(res)).toEqual(['loadify_access_token', 'loadify_csrf', 'loadify_refresh_token']);
      const access = setCookies(res).find((c) => c.startsWith('loadify_access_token'))!;
      expect(access).toMatch(/HttpOnly/i);
      expect(access).toMatch(/SameSite=Strict/i);
      const csrf = setCookies(res).find((c) => c.startsWith('loadify_csrf'))!;
      expect(csrf).not.toMatch(/HttpOnly/i);
      expect(res.body.access_token).toBeUndefined();
      expect(res.body.refresh_token).toBeUndefined();
      expect(res.body.user).toMatchObject({ id: 'u1' });
    });

    it('authenticates reads from the cookie alone, and blocks unsafe writes without the CSRF header', async () => {
      const { agent } = await login();
      prisma.ledgerEntry.findMany.mockResolvedValue([{ amount: 500 }]);
      const read = await agent.get('/api/v1/payments/ledger').expect(200);
      expect(read.body).toEqual({ balance: 500 });

      const write = await agent.post('/api/v1/payments/cash-collect').send({ shipmentId: 's1' }).expect(403);
      expect(write.body.message).toMatch(/CSRF/);
    });

    it('allows unsafe writes when the CSRF header matches the cookie, and rejects a mismatched one', async () => {
      const { agent, res } = await login();
      const csrf = cookieValue(res, 'loadify_csrf');
      prisma.payment.findUnique.mockResolvedValue(null);
      await agent.post('/api/v1/payments/cash-collect').set('x-csrf-token', 'not-the-token').send({ shipmentId: 's1' }).expect(403);
      const ok = await agent.post('/api/v1/payments/cash-collect').set('x-csrf-token', csrf).send({ shipmentId: 's1' });
      expect(ok.status).toBe(404); // got past auth + CSRF; the service reports the missing payment
    });

    it('bearer clients are unaffected by CSRF', async () => {
      prisma.payment.findUnique.mockResolvedValue(null);
      const res = await request(http).post('/api/v1/payments/cash-collect').set('Authorization', `Bearer ${token('DRIVER', 'drv1')}`).send({ shipmentId: 's1' });
      expect(res.status).toBe(404);
    });

    it('refreshes from the refresh cookie (CSRF-checked), rotating the session', async () => {
      const { agent, res } = await login();
      const csrf = cookieValue(res, 'loadify_csrf');
      const refresh = cookieValue(res, 'loadify_refresh_token');

      prisma.session.findUnique.mockResolvedValue({
        id: 's1', accountId: 'u1', isRevoked: false, expiresAt: new Date(Date.now() + 3600_000),
        account: { id: 'u1', mobile: '+923001234567', role: 'USER', mfaEnabled: false },
      });
      await agent.post('/api/v1/auth/refresh').send({}).expect(403);
      const ok = await agent.post('/api/v1/auth/refresh').set('x-csrf-token', csrf).send({}).expect(200);
      expect(prisma.session.findUnique.mock.calls.at(-1)![0].where).toEqual({ refreshToken: sha256(refresh) });
      expect(cookieNames(ok)).toEqual(['loadify_access_token', 'loadify_csrf', 'loadify_refresh_token']);
      expect(prisma.session.update).toHaveBeenCalledWith({ where: { id: 's1' }, data: { isRevoked: true } });
    });

    it('logout reaches the server session (the refresh cookie is sent to /logout) and clears the cookies', async () => {
      const { agent, res } = await login();
      const csrf = cookieValue(res, 'loadify_csrf');
      const refresh = cookieValue(res, 'loadify_refresh_token');
      const out = await agent.post('/api/v1/auth/logout').set('x-csrf-token', csrf).send({}).expect(200);
      expect(prisma.session.updateMany).toHaveBeenCalledWith({ where: { refreshToken: sha256(refresh) }, data: { isRevoked: true } });
      const cleared = setCookies(out).filter((c) => /Expires=Thu, 01 Jan 1970/i.test(c));
      expect(cleared).toHaveLength(3);
    });
  });
});
