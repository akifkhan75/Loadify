import { generateKeyPairSync } from 'node:crypto';
import { FcmPushProvider, LogPushProvider, createPushProvider, safePushData } from './push-provider.js';
import { NotificationDeliveryService } from './notification-delivery.service.js';

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const account = { project_id: 'proj', client_email: 'svc@proj.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString() };
const ok = (json: any = {}) => ({ ok: true, status: 200, json: async () => json });
const fail = (status: number, json: any = {}) => ({ ok: false, status, json: async () => json });

describe('safePushData', () => {
  it('lets through only allow-listed string ids, so handover codes can never reach a device', () => {
    expect(safePushData({ bookingId: 'b1', userId: 'u', otpPickup: '123456', deliveryCode: '654321', shipmentId: 's1', templateId: 5 })).toEqual({ bookingId: 'b1', shipmentId: 's1' });
    expect(safePushData(undefined)).toEqual({});
    expect(safePushData({ bookingId: 'x'.repeat(500) }).bookingId).toHaveLength(100);
  });
});

describe('createPushProvider', () => {
  it('uses the log provider by default and when FCM config is invalid, and FCM when valid', () => {
    const log = vi.fn();
    expect(createPushProvider({}, log).name).toBe('log');
    expect(createPushProvider({ FCM_SERVICE_ACCOUNT_JSON: 'not json' }, log).name).toBe('log');
    expect(createPushProvider({ FCM_SERVICE_ACCOUNT_JSON: '{"project_id":"p"}' }, log).name).toBe('log');
    expect(log).toHaveBeenCalledTimes(2);
    expect(createPushProvider({ FCM_SERVICE_ACCOUNT_JSON: JSON.stringify(account) }).name).toBe('fcm');
  });

  it('the log provider reports counts only, never tokens', async () => {
    const log = vi.fn();
    expect(await new LogPushProvider(log).send(['secret-token'], { title: 'T', body: 'B', data: {} })).toEqual({ invalidTokens: [] });
    expect(log.mock.calls[0][0]).not.toContain('secret-token');
    expect(await new LogPushProvider().send([], { title: 'T', body: 'B', data: {} })).toEqual({ invalidTokens: [] });
  });
});

describe('FcmPushProvider (fake fetch)', () => {
  it('signs an RS256 assertion, caches the access token, and sends one message per device', async () => {
    const fetchFn = vi.fn(async (url: string) => (url.includes('oauth2') ? ok({ access_token: 'AT', expires_in: 3600 }) : ok()));
    const p = new FcmPushProvider(account, fetchFn as any, () => 1_700_000_000_000);
    await p.send(['t1', 't2'], { title: 'Hi', body: 'there', data: { bookingId: 'b1' } });
    await p.send(['t3'], { title: 'Hi', body: 'again', data: {} });
    const auth = fetchFn.mock.calls.filter((c) => (c[0] as string).includes('oauth2'));
    expect(auth).toHaveLength(1); // cached
    const assertion = decodeURIComponent((auth[0][1] as any).body).split('assertion=')[1].split('.');
    expect(JSON.parse(Buffer.from(assertion[0], 'base64url').toString())).toEqual({ alg: 'RS256', typ: 'JWT' });
    expect(JSON.parse(Buffer.from(assertion[1], 'base64url').toString()).scope).toContain('firebase.messaging');
    const sends = fetchFn.mock.calls.filter((c) => (c[0] as string).includes('messages:send'));
    expect(sends).toHaveLength(3);
    expect((sends[0][1] as any).headers.Authorization).toBe('Bearer AT');
    expect(JSON.parse((sends[0][1] as any).body).message).toMatchObject({ token: 't1', notification: { title: 'Hi' }, data: { bookingId: 'b1' } });
  });

  it('refreshes an expired access token', async () => {
    let t = 1_700_000_000_000;
    const fetchFn = vi.fn(async (url: string) => (url.includes('oauth2') ? ok({ access_token: 'AT', expires_in: 3600 }) : ok()));
    const p = new FcmPushProvider(account, fetchFn as any, () => t);
    await p.send(['a'], { title: 'x', body: 'y', data: {} });
    t += 2 * 3600_000;
    await p.send(['a'], { title: 'x', body: 'y', data: {} });
    expect(fetchFn.mock.calls.filter((c) => (c[0] as string).includes('oauth2'))).toHaveLength(2);
  });

  it('reports unregistered tokens for removal, throws on transient errors so the queue retries, and fails loudly on auth errors', async () => {
    const responses: Record<string, any> = { dead: fail(404, { error: { status: 'NOT_FOUND' } }), bad: fail(400, { error: { status: 'INVALID_ARGUMENT' } }), other400: fail(400, { error: { status: 'FAILED_PRECONDITION' } }), good: ok() };
    const fetchFn = vi.fn(async (url: string, init: any) => (url.includes('oauth2') ? ok({ access_token: 'AT' }) : responses[JSON.parse(init.body).message.token]));
    const p = new FcmPushProvider(account, fetchFn as any);
    expect(await p.send(['dead', 'bad', 'other400', 'good'], { title: 'x', body: 'y', data: {} })).toEqual({ invalidTokens: ['dead', 'bad'] });
    expect(await p.send([], { title: 'x', body: 'y', data: {} })).toEqual({ invalidTokens: [] });
    responses.boom = fail(503);
    await expect(p.send(['boom'], { title: 'x', body: 'y', data: {} })).rejects.toThrow('FCM send failed (503)');
    const authFail = new FcmPushProvider(account, (async () => fail(401)) as any);
    await expect(authFail.send(['a'], { title: 'x', body: 'y', data: {} })).rejects.toThrow('FCM auth failed');
  });
});

describe('NotificationDeliveryService', () => {
  function make() {
    const prisma: any = {
      notification: { create: vi.fn() },
      deviceToken: { findMany: vi.fn().mockResolvedValue([{ token: 'tok1' }]), deleteMany: vi.fn() },
    };
    const service = new NotificationDeliveryService(prisma);
    const send = vi.fn().mockResolvedValue({ invalidTokens: [] });
    (service as any).provider = { name: 'test', send };
    return { prisma, service, send };
  }

  it('stores an allow-listed inbox entry and pushes to the recipient\'s own devices', async () => {
    const { prisma, service, send } = make();
    await service.deliver({ recipientId: 'acc1', title: 'T', body: 'B', data: { bookingId: 'b1', otpPickup: '123456' } });
    expect(prisma.notification.create.mock.calls[0][0].data).toMatchObject({ userId: 'acc1', data: { bookingId: 'b1' } });
    expect(JSON.stringify(prisma.notification.create.mock.calls[0][0])).not.toContain('123456');
    expect(prisma.deviceToken.findMany.mock.calls[0][0].where).toEqual({ accountId: 'acc1' });
    expect(send).toHaveBeenCalledWith(['tok1'], { title: 'T', body: 'B', data: { bookingId: 'b1' } });
  });

  it('removes tokens the provider rejects, and skips pushing when there are no devices', async () => {
    const { prisma, service, send } = make();
    send.mockResolvedValue({ invalidTokens: ['tok1'] });
    await service.deliver({ recipientId: 'acc1', title: 'T', body: 'B' });
    expect(prisma.deviceToken.deleteMany.mock.calls[0][0].where).toEqual({ token: { in: ['tok1'] } });
    prisma.deviceToken.findMany.mockResolvedValue([]);
    send.mockClear();
    await service.deliver({ recipientId: 'acc1', title: 'T', body: 'B' });
    expect(send).not.toHaveBeenCalled();
    expect(prisma.notification.create).toHaveBeenCalledTimes(2);
  });

  it('builds its provider from the environment', () => {
    const prisma: any = {};
    expect((new NotificationDeliveryService(prisma) as any).provider.name).toBe('log');
  });
});
