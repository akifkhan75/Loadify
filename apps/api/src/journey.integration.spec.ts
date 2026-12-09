import { PrismaClient } from '@prisma/client';
import { ShipmentsService } from './shipments/shipments.service.js';
import { DriverService } from './driver/driver.service.js';

// Real-PostgreSQL checks for the customer/driver read paths. Skipped unless TEST_DATABASE_URL points at a migrated DB:
//   TEST_DATABASE_URL=postgresql://... pnpm --filter api exec vitest run src/journey.integration.spec.ts
const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)('customer & driver journey reads (real PostgreSQL)', () => {
  let prisma: PrismaClient;
  let shipments: ShipmentsService;
  let drivers: DriverService;

  const ids: Record<string, string> = {};
  const uniq = () => `${Date.now()}${Math.floor(Math.random() * 1e6)}`;

  beforeAll(async () => {
    prisma = new PrismaClient({ datasources: { db: { url: url! } } });
    shipments = new ShipmentsService(prisma as any, {} as any);
    drivers = new DriverService(prisma as any);

    const mk = (role: 'USER' | 'DRIVER', firstName: string, lastName: string | null = null) =>
      prisma.account.create({ data: { mobile: `+92${uniq()}`, role, firstName, lastName } });
    const customer = await mk('USER', 'Hira', 'Ali');
    const otherCustomer = await mk('USER', 'Other');
    const driverA = await mk('DRIVER', 'Rashid', 'Khan');
    const driverB = await mk('DRIVER', 'Bilal');
    ids.customer = customer.id; ids.otherCustomer = otherCustomer.id; ids.driverA = driverA.id; ids.driverB = driverB.id;

    ids.customerProfile = (await prisma.userProfile.create({ data: { accountId: customer.id } })).id;
    await prisma.userProfile.create({ data: { accountId: otherCustomer.id } });
    ids.dpA = (await prisma.driverProfile.create({ data: { accountId: driverA.id, isOnline: true } })).id;
    ids.dpB = (await prisma.driverProfile.create({ data: { accountId: driverB.id } })).id;

    const category = await prisma.vehicleCategory.create({ data: { name: `Cat-${uniq()}`, minPayloadCapacity: 0, maxPayloadCapacity: 5000 } });
    const vehicle = await prisma.vehicle.create({
      data: { ownerId: driverA.id, categoryId: category.id, make: 'Suzuki', model: 'Bolan', year: 2020, licensePlate: `LHR-${uniq()}` },
    });
    ids.vehicle = vehicle.id; ids.category = category.id;
  });

  afterAll(async () => {
    await prisma.vehicle.deleteMany({ where: { id: ids.vehicle } });
    await prisma.vehicleCategory.deleteMany({ where: { id: ids.category } });
    await prisma.account.deleteMany({ where: { id: { in: [ids.customer, ids.otherCustomer, ids.driverA, ids.driverB] } } });
    await prisma.$disconnect();
  });

  async function newShipment(over: Record<string, unknown> = {}) {
    return prisma.shipment.create({
      data: {
        userId: ids.customerProfile,
        pickupAddress: 'Sundar Estate, Lahore', dropoffAddress: 'SITE, Karachi',
        pickupLat: 31.37, pickupLng: 74.17, dropoffLat: 24.89, dropoffLng: 66.99,
        cargoProfile: { create: { weight: 2400, cargoType: 'GENERAL', description: 'Textile' } },
        ...over,
      } as any,
    });
  }

  it("lists only the customer's own shipments with addresses, cargo, fare and driver name, never codes", async () => {
    const s = await newShipment({ status: 'ACCEPTED', driverId: ids.dpA, otpPickup: '123456', otpDelivery: '654321' });
    await prisma.priceQuote.create({ data: { shipmentId: s.id, amount: 900000, currency: 'PKR', components: {}, expiresAt: new Date(Date.now() + 3600_000) } });
    await prisma.payment.create({ data: { shipmentId: s.id, method: 'CASH', amount: 950000, currency: 'PKR' } });

    const mine: any[] = await shipments.listMyShipments(ids.customer);
    const found = mine.find((x) => x.id === s.id);
    expect(found).toMatchObject({
      status: 'ACCEPTED',
      pickupAddress: 'Sundar Estate, Lahore',
      driver: { accountId: ids.driverA, name: 'Rashid Khan' },
      fare: { amountMinor: 950000, currency: 'PKR' },
      quote: { amountMinor: 900000 },
      payment: { method: 'CASH', status: 'PENDING' },
      cargo: { type: 'GENERAL', weightKg: 2400, description: 'Textile' },
    });
    expect(JSON.stringify(mine)).not.toMatch(/123456|654321|otp/i);
    expect(await shipments.listMyShipments(ids.otherCustomer)).toEqual([]);
    await expect(shipments.getMyShipment(ids.otherCustomer, s.id)).rejects.toThrow();
    expect((await shipments.getMyShipment(ids.customer, s.id)).id).toBe(s.id);
  });

  it('lists offers with their latest terms, driver name and vehicle details; owner only', async () => {
    const s = await newShipment();
    const offer = await prisma.offer.create({ data: { shipmentId: s.id, driverId: ids.dpA, vehicleId: ids.vehicle } });
    await prisma.offerVersion.create({ data: { offerId: offer.id, amount: 800000, currency: 'PKR', proposedBy: 'USER', expiresAt: new Date(Date.now() + 600_000) } });
    await new Promise((r) => setTimeout(r, 15));
    await prisma.offerVersion.create({ data: { offerId: offer.id, amount: 850000, currency: 'PKR', terms: 'Includes loading', proposedBy: 'DRIVER', expiresAt: new Date(Date.now() + 600_000) } });
    const rejected = await prisma.offer.create({ data: { shipmentId: s.id, driverId: ids.dpB, vehicleId: ids.vehicle, status: 'REJECTED' } });
    expect(rejected.status).toBe('REJECTED');

    const res: any[] = await shipments.listOffersForMyShipment(ids.customer, s.id);
    expect(res).toHaveLength(1); // the rejected offer is not shown
    expect(res[0]).toMatchObject({
      driverName: 'Rashid Khan',
      vehicle: { make: 'Suzuki', model: 'Bolan', year: 2020 },
      terms: { amountMinor: 850000, note: 'Includes loading', proposedBy: 'DRIVER', expired: false },
    });
    expect(res[0].vehicle.category).toMatch(/^Cat-/);
    await expect(shipments.listOffersForMyShipment(ids.otherCustomer, s.id)).rejects.toThrow();
  });

  it("returns a driver's active and recent jobs with proof flags and no codes, and isolates drivers", async () => {
    const active = await newShipment({ status: 'IN_TRANSIT', driverId: ids.dpA, otpPickup: '111111', otpDelivery: '222222' });
    await prisma.proofOfPickup.create({ data: { shipmentId: active.id, otpUsed: true, photos: [] } });
    const done = await newShipment({ status: 'DELIVERED', driverId: ids.dpA });
    await newShipment({ status: 'IN_TRANSIT', driverId: ids.dpB });
    await newShipment({ status: 'PENDING' });

    const jobs: any = await drivers.listMyJobs(ids.driverA);
    const activeIds = jobs.active.map((j: any) => j.id);
    expect(activeIds).toContain(active.id);
    expect(jobs.recent.map((j: any) => j.id)).toContain(done.id);
    const mine = jobs.active.find((j: any) => j.id === active.id);
    expect(mine).toMatchObject({ customerFirstName: 'Hira', pickupProofSubmitted: true, deliveryProofSubmitted: false, cargo: { weightKg: 2400 } });
    expect(JSON.stringify(jobs)).not.toMatch(/111111|222222|otp|mobile/i);

    const other: any = await drivers.listMyJobs(ids.driverB);
    expect(other.active.every((j: any) => !activeIds.includes(j.id))).toBe(true);
    expect(await drivers.listMyJobs(ids.customer)).toEqual({ active: [], recent: [] });
  });

  it('shows a driver only their open, unexpired offers', async () => {
    const s = await newShipment();
    const live = await prisma.offer.create({ data: { shipmentId: s.id, driverId: ids.dpA, vehicleId: ids.vehicle } });
    await prisma.offerVersion.create({ data: { offerId: live.id, amount: 700000, currency: 'PKR', proposedBy: 'USER', expiresAt: new Date(Date.now() + 600_000) } });
    const stale = await prisma.offer.create({ data: { shipmentId: s.id, driverId: ids.dpA, vehicleId: ids.vehicle } });
    await prisma.offerVersion.create({ data: { offerId: stale.id, amount: 700000, currency: 'PKR', proposedBy: 'USER', expiresAt: new Date(Date.now() - 1000) } });

    const open: any[] = await drivers.listOpenOffers(ids.driverA);
    const openIds = open.map((o) => o.id);
    expect(openIds).toContain(live.id);
    expect(openIds).not.toContain(stale.id);
    expect(open.find((o) => o.id === live.id)).toMatchObject({ pickupAddress: 'Sundar Estate, Lahore', terms: { amountMinor: 700000 }, cargo: { weightKg: 2400 } });
    expect((await drivers.listOpenOffers(ids.driverB)).map((o) => o.id)).not.toContain(live.id);
  });
});
