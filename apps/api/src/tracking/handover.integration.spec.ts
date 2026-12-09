import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { TrackingService } from './tracking.service.js';
import { ShipmentsService } from '../shipments/shipments.service.js';

// Real-PostgreSQL checks for the handover-code rules. Skipped unless TEST_DATABASE_URL points at a migrated database:
//   TEST_DATABASE_URL=postgresql://... pnpm --filter api exec vitest run src/tracking/handover.integration.spec.ts
const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)('handover codes (real PostgreSQL)', () => {
  let prisma: PrismaClient;
  let tracking: TrackingService;
  let shipments: ShipmentsService;

  const ids = { customer: '', driver: '', otherCustomer: '' };

  beforeAll(async () => {
    prisma = new PrismaClient({ datasources: { db: { url: `${url}${url!.includes('?') ? '&' : '?'}connection_limit=10` } } });
    tracking = new TrackingService(prisma as any);
    shipments = new ShipmentsService(prisma as any, {} as any);

    const mk = async (role: 'USER' | 'DRIVER') => {
      const acct = await prisma.account.create({ data: { mobile: `+92${Math.floor(Math.random() * 1e10)}`, role } });
      return acct.id;
    };
    ids.customer = await mk('USER');
    ids.otherCustomer = await mk('USER');
    ids.driver = await mk('DRIVER');
    await prisma.userProfile.create({ data: { accountId: ids.customer } });
    await prisma.userProfile.create({ data: { accountId: ids.otherCustomer } });
    await prisma.driverProfile.create({ data: { accountId: ids.driver } });
  });

  afterAll(async () => {
    await prisma.account.deleteMany({ where: { id: { in: [ids.customer, ids.otherCustomer, ids.driver] } } });
    await prisma.$disconnect();
  });

  async function newShipment(over: Record<string, unknown> = {}) {
    const up = await prisma.userProfile.findUniqueOrThrow({ where: { accountId: ids.customer } });
    const dp = await prisma.driverProfile.findUniqueOrThrow({ where: { accountId: ids.driver } });
    return prisma.shipment.create({
      data: {
        userId: up.id,
        driverId: dp.id,
        status: 'IN_TRANSIT',
        pickupLat: 31.5, pickupLng: 74.3, dropoffLat: 24.8, dropoffLng: 67,
        otpPickup: '123456',
        otpDelivery: '654321',
        ...over,
      } as any,
    });
  }

  it('lets exactly five of twenty parallel wrong guesses through to comparison, then locks even the right code', async () => {
    const s = await newShipment();
    const guesses = Array.from({ length: 20 }, (_, i) =>
      tracking.submitProofOfDelivery(ids.driver, s.id, { otpProvided: String(100000 + i) }).then(() => 'ok', (e) => e.constructor.name),
    );
    const outcomes = await Promise.all(guesses);
    expect(outcomes.filter((o) => o === 'BadRequestException')).toHaveLength(5);
    expect(outcomes.filter((o) => o === 'ForbiddenException')).toHaveLength(15);
    expect((await prisma.shipment.findUniqueOrThrow({ where: { id: s.id } })).otpFailedAttempts).toBe(5);

    await expect(tracking.submitProofOfDelivery(ids.driver, s.id, { otpProvided: '654321' })).rejects.toThrow(/Too many incorrect codes/);
    expect(await prisma.proofOfDelivery.count({ where: { shipmentId: s.id } })).toBe(0);
  });

  it('accepts the correct code, records the proof, and resets the attempt counter', async () => {
    const s = await newShipment();
    await expect(tracking.submitProofOfPickup(ids.driver, s.id, { otpProvided: '000000' })).rejects.toThrow('Invalid OTP');
    await expect(tracking.submitProofOfPickup(ids.driver, s.id, { otpProvided: '111111' })).rejects.toThrow('Invalid OTP');
    expect((await prisma.shipment.findUniqueOrThrow({ where: { id: s.id } })).otpFailedAttempts).toBe(2);

    const proof = await tracking.submitProofOfPickup(ids.driver, s.id, { otpProvided: '123456', photos: ['/uploads/a.png'] });
    expect(proof.otpUsed).toBe(true);
    expect((await prisma.shipment.findUniqueOrThrow({ where: { id: s.id } })).otpFailedAttempts).toBe(0);
    await expect(tracking.submitProofOfPickup(ids.driver, s.id, { otpProvided: '123456' })).rejects.toThrow('already submitted');
  });

  it('does not let one handover exhaust another shipment’s attempts', async () => {
    const a = await newShipment();
    const b = await newShipment();
    for (let i = 0; i < 5; i++) await tracking.submitProofOfPickup(ids.driver, a.id, { otpProvided: '000000' }).catch(() => undefined);
    await expect(tracking.submitProofOfPickup(ids.driver, a.id, { otpProvided: '123456' })).rejects.toThrow(/Too many/);
    await expect(tracking.submitProofOfPickup(ids.driver, b.id, { otpProvided: '123456' })).resolves.toBeDefined();
  });

  it('the owner reads the codes; another customer cannot; codes disappear after proof and outside the active window', async () => {
    const s = await newShipment();
    expect(await shipments.getHandoverCodes(ids.customer, s.id)).toEqual({ pickupCode: '123456', deliveryCode: '654321' });
    await expect(shipments.getHandoverCodes(ids.otherCustomer, s.id)).rejects.toThrow();
    await expect(shipments.getHandoverCodes(ids.driver, s.id)).rejects.toThrow();

    await tracking.submitProofOfPickup(ids.driver, s.id, { otpProvided: '123456' });
    expect(await shipments.getHandoverCodes(ids.customer, s.id)).toEqual({ pickupCode: null, deliveryCode: '654321' });

    await prisma.shipment.update({ where: { id: s.id }, data: { status: 'DELIVERED' } });
    expect(await shipments.getHandoverCodes(ids.customer, s.id)).toEqual({ pickupCode: null, deliveryCode: null });
  });

  it('shipments assigned before codes existed need no code', async () => {
    const s = await newShipment({ otpPickup: null, otpDelivery: null });
    const proof = await tracking.submitProofOfPickup(ids.driver, s.id, {});
    expect(proof.otpUsed).toBe(false);
  });

  it('the attempts column exists with a zero default (migration applied)', async () => {
    const s = await newShipment({ id: randomUUID() });
    expect(s.otpFailedAttempts).toBe(0);
  });
});
