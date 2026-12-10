import { decryptHandoverCode } from './common/security/shipment-secrets.js';
import { TrackingService } from './tracking/tracking.service.js';
import { PrismaClient } from '@prisma/client';
import { ShipmentsService } from './shipments/shipments.service.js';
import { DriverService } from './driver/driver.service.js';
import { OffersService } from './offers/offers.service.js';

// Real-PostgreSQL checks for the customer/driver read paths. Skipped unless TEST_DATABASE_URL points at a migrated DB:
//   TEST_DATABASE_URL=postgresql://... pnpm --filter api exec vitest run src/journey.integration.spec.ts
const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)('customer & driver journey reads (real PostgreSQL)', () => {
  let prisma: PrismaClient;
  let shipments: ShipmentsService;
  let drivers: DriverService;
  let offersSvc: OffersService;

  const ids: Record<string, string> = {};
  const uniq = () => `${Date.now()}${Math.floor(Math.random() * 1e6)}`;

  beforeAll(async () => {
    prisma = new PrismaClient({ datasources: { db: { url: url! } } });
    shipments = new ShipmentsService(prisma as any, {} as any);
    drivers = new DriverService(prisma as any);
    offersSvc = new OffersService(prisma as any);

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
    const other = await newShipment();
    const stale = await prisma.offer.create({ data: { shipmentId: other.id, driverId: ids.dpA, vehicleId: ids.vehicle } });
    await prisma.offerVersion.create({ data: { offerId: stale.id, amount: 700000, currency: 'PKR', proposedBy: 'USER', expiresAt: new Date(Date.now() - 1000) } });

    const open: any[] = await drivers.listOpenOffers(ids.driverA);
    const openIds = open.map((o) => o.id);
    expect(openIds).toContain(live.id);
    expect(openIds).not.toContain(stale.id);
    expect(open.find((o) => o.id === live.id)).toMatchObject({ pickupAddress: 'Sundar Estate, Lahore', terms: { amountMinor: 700000 }, cargo: { weightKg: 2400 } });
    expect((await drivers.listOpenOffers(ids.driverB)).map((o) => o.id)).not.toContain(live.id);
  });

  describe('offer acceptance (the single-winner invariant, on a real database)', () => {
    async function twoDriverOffers() {
      const s = await newShipment();
      const mkOffer = async (driverProfileId: string) => {
        const o = await prisma.offer.create({ data: { shipmentId: s.id, driverId: driverProfileId, vehicleId: ids.vehicle } });
        await prisma.offerVersion.create({ data: { offerId: o.id, amount: 800000, currency: 'PKR', proposedBy: 'USER', expiresAt: new Date(Date.now() + 600_000) } });
        return o;
      };
      return { s, a: await mkOffer(ids.dpA), b: await mkOffer(ids.dpB) };
    }

    it('lets exactly one of two drivers win when both accept at once; the loser is rejected and nothing is duplicated', async () => {
      const { s, a, b } = await twoDriverOffers();
      const results = await Promise.allSettled([
        offersSvc.driverAcceptOffer(ids.driverA, a.id),
        offersSvc.driverAcceptOffer(ids.driverB, b.id),
      ]);
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      expect(results.filter((r) => r.status === 'rejected')).toHaveLength(1);

      const row = await prisma.shipment.findUniqueOrThrow({ where: { id: s.id } });
      expect(row.status).toBe('ACCEPTED');
      expect([ids.dpA, ids.dpB]).toContain(row.driverId);
      const statuses = (await prisma.offer.findMany({ where: { shipmentId: s.id } })).map((o) => o.status).sort();
      expect(statuses).toEqual(['ACCEPTED', 'REJECTED']);
      expect(await prisma.chat.count({ where: { shipmentId: s.id } })).toBe(1);
      expect(await prisma.offerVersion.count({ where: { offer: { shipmentId: s.id }, isAccepted: true } })).toBe(1);
    });

    it('issues fresh 6-digit codes on assignment, keeps them out of the winner\'s response, and lets only the customer read them', async () => {
      const { s, a } = await twoDriverOffers();
      const result: any = await offersSvc.driverAcceptOffer(ids.driverA, a.id);
      expect(result).not.toHaveProperty('otpPickup');
      expect(result).not.toHaveProperty('otpDelivery');

      const row = await prisma.shipment.findUniqueOrThrow({ where: { id: s.id } });
      // Stored encrypted: the database never holds the digits the customer is shown.
      expect(row.otpPickup).toMatch(/^v1:/);
      expect(row.otpDelivery).toMatch(/^v1:/);
      expect(row.otpFailedAttempts).toBe(0);
      const codes = await shipments.getHandoverCodes(ids.customer, s.id);
      expect(codes.pickupCode).toMatch(/^\d{6}$/);
      expect(codes.deliveryCode).toMatch(/^\d{6}$/);
      expect(codes.pickupCode).toBe(decryptHandoverCode(row.otpPickup!, s.id, 'otpPickup'));
      expect(row.otpPickup).not.toContain(codes.pickupCode!);
      // ...and the code the customer sees is the one the driver can verify with.
      const tracking = new TrackingService(prisma as any);
      await expect(tracking.submitProofOfPickup(ids.driverA, s.id, { otpProvided: codes.pickupCode! })).resolves.toBeDefined();
      await expect(shipments.getHandoverCodes(ids.driverA, s.id)).rejects.toThrow();

      const mine: any = await shipments.getMyShipment(ids.customer, s.id);
      expect(mine.chatId).toBeTruthy();
      expect(mine.driver.accountId).toBe(ids.driverA);
      expect(JSON.stringify(mine)).not.toContain(row.otpDelivery!);
      expect(JSON.stringify(mine)).not.toContain(codes.deliveryCode!);
      const jobs: any = await drivers.listMyJobs(ids.driverA);
      expect(jobs.active.find((j: any) => j.id === s.id).chatId).toBe(mine.chatId);
    });

    it('lets the customer accept an offer, with the same guarantees, and refuses a second acceptance', async () => {
      const { s, a, b } = await twoDriverOffers();
      await offersSvc.userAcceptOffer(ids.customer, b.id);
      const row = await prisma.shipment.findUniqueOrThrow({ where: { id: s.id } });
      expect(row.driverId).toBe(ids.dpB);
      expect(row.otpDelivery).toMatch(/^v1:/);
      expect((await prisma.offer.findUniqueOrThrow({ where: { id: a.id } })).status).toBe('REJECTED');
      await expect(offersSvc.userAcceptOffer(ids.customer, a.id)).rejects.toThrow();
      expect(await prisma.chat.count({ where: { shipmentId: s.id } })).toBe(1);
    });

    it('refuses to accept an offer whose terms have expired', async () => {
      const s = await newShipment();
      const o = await prisma.offer.create({ data: { shipmentId: s.id, driverId: ids.dpA, vehicleId: ids.vehicle } });
      await prisma.offerVersion.create({ data: { offerId: o.id, amount: 1, currency: 'PKR', proposedBy: 'USER', expiresAt: new Date(Date.now() - 1000) } });
      await expect(offersSvc.driverAcceptOffer(ids.driverA, o.id)).rejects.toThrow(/expired/);
      expect((await prisma.shipment.findUniqueOrThrow({ where: { id: s.id } })).status).toBe('PENDING');
    });
  });

  describe('legacy plaintext handover codes (real database)', () => {
    it('are upgraded in place when the customer reads them, with the same digits', async () => {
      const s = await newShipment({ status: 'ACCEPTED', driverId: ids.dpA, otpPickup: '135790', otpDelivery: '246801' });
      expect(await shipments.getHandoverCodes(ids.customer, s.id)).toEqual({ pickupCode: '135790', deliveryCode: '246801' });
      const row = await prisma.shipment.findUniqueOrThrow({ where: { id: s.id } });
      expect(row.otpPickup).toMatch(/^v1:/);
      expect(row.otpDelivery).toMatch(/^v1:/);
      expect(await shipments.getHandoverCodes(ids.customer, s.id)).toEqual({ pickupCode: '135790', deliveryCode: '246801' });
    });
  });

  describe('recurring runs (real database)', () => {
    it('refuses a second run for the same template occurrence, so retries and replicas cannot duplicate shipments', async () => {
      const org = await prisma.organization.create({ data: { name: `Org-${uniq()}` } });
      try {
        const t = await prisma.recurringTemplate.create({
          data: { orgId: org.id, createdById: ids.customer, cronExpression: '0 9 * * 1', timezone: 'Asia/Karachi', payloadTemplate: {} },
        });
        const when = new Date('2026-12-14T04:00:00Z');
        await prisma.recurringRun.create({ data: { templateId: t.id, scheduledFor: when, status: 'CREATED' } });
        await expect(prisma.recurringRun.create({ data: { templateId: t.id, scheduledFor: when, status: 'CREATED' } })).rejects.toMatchObject({ code: 'P2002' });
        await prisma.recurringRun.create({ data: { templateId: t.id, scheduledFor: new Date('2026-12-21T04:00:00Z'), status: 'CREATED' } });
      } finally {
        await prisma.organization.delete({ where: { id: org.id } });
      }
    });
  });

  describe('pricing from rate cards (real database)', () => {
    it('quotes with the most specific active card, ignores inactive ones, refuses without any, and enforces non-negative amounts', async () => {
      const { PricingService } = await import('./pricing/pricing.service.js');
      const pricing = new PricingService(prisma as any);
      const code = `T${uniq()}`.slice(0, 8);
      const country = await prisma.countryConfig.create({ data: { code, name: 'Testland', currencyCode: 'TST', isActive: true } });
      const cat = await prisma.vehicleCategory.create({ data: { name: `Q-${uniq()}`, minPayloadCapacity: 0, maxPayloadCapacity: 9000 } });
      const mkCard = (data: Record<string, unknown>) =>
        prisma.rateCard.create({ data: { currency: 'TST', baseFareMinor: 1000, perKmMinor: 10, perExtraKgMinor: 1, freeWeightKg: 1000, ...data } as any });
      const ids2: string[] = [];
      try {
        const plain = await newShipment({ cargoProfile: { create: { weight: 1200, cargoType: 'GENERAL' } } });
        const typed = await newShipment({ requestedCategoryId: cat.id, cargoProfile: { create: { weight: 1200, cargoType: 'GENERAL' } } });

        await expect(pricing.generateQuote(plain.id)).rejects.toThrow('not configured');

        ids2.push((await mkCard({ baseFareMinor: 5000 })).id); // global
        ids2.push((await mkCard({ countryId: country.id, baseFareMinor: 7000 })).id); // country
        ids2.push((await mkCard({ countryId: country.id, vehicleCategoryId: cat.id, baseFareMinor: 9000, isActive: false })).id); // inactive
        const q1: any = await pricing.generateQuote(plain.id);
        expect(q1).toMatchObject({ currency: 'TST' });
        expect(q1.components.baseFare).toBe(7000);
        expect(q1.components.weightSurcharge).toBe(200); // 200 kg over the free 1000 kg at 1/kg

        const specific = await mkCard({ countryId: country.id, vehicleCategoryId: cat.id, baseFareMinor: 9500 });
        ids2.push(specific.id);
        const q2: any = await pricing.generateQuote(typed.id);
        expect(q2.components).toMatchObject({ baseFare: 9500, rateCardId: specific.id });
        const q3: any = await pricing.generateQuote(plain.id); // a plain shipment never gets the category card
        expect(q3.components.baseFare).toBe(7000);
        expect(Number.isInteger(q3.amount)).toBe(true);

        await expect(mkCard({ perKmMinor: -1 })).rejects.toThrow();
      } finally {
        await prisma.priceQuote.deleteMany({ where: { shipment: { requestedCategoryId: cat.id } } });
        await prisma.rateCard.deleteMany({ where: { OR: [{ countryId: country.id }, { id: { in: ids2 } }] } });
        await prisma.shipment.deleteMany({ where: { requestedCategoryId: cat.id } });
        await prisma.vehicleCategory.delete({ where: { id: cat.id } });
        await prisma.countryConfig.delete({ where: { id: country.id } });
      }
    });
  });

  describe('confirming a shipment (broadcast rules, on a real database)', () => {
    const confirming = () => new ShipmentsService(prisma as any, { validateQuote: async () => true } as any);

    async function quoted(weight: number) {
      const s = await newShipment({ cargoProfile: { create: { weight, cargoType: 'GENERAL' } } });
      await prisma.priceQuote.create({ data: { shipmentId: s.id, amount: 900000, currency: 'PKR', components: {}, expiresAt: new Date(Date.now() + 3600_000) } });
      return s;
    }
    const offersFor = (shipmentId: string) => prisma.offer.findMany({ where: { shipmentId }, orderBy: { createdAt: 'asc' } });

    it('offers only to online, approved drivers whose vehicle is approved and big enough, exactly once even if confirm is retried', async () => {
      await prisma.driverProfile.update({ where: { id: ids.dpA }, data: { verificationStatus: 'APPROVED', isOnline: true } });
      const light = await quoted(2400);

      // vehicle not approved yet -> nobody to offer to
      await confirming().confirmShipment(ids.customer, light.id);
      expect(await offersFor(light.id)).toHaveLength(0);

      // approve the vehicle -> one offer; a retry must not create another
      await prisma.vehicle.update({ where: { id: ids.vehicle }, data: { status: 'APPROVED' } });
      await confirming().confirmShipment(ids.customer, light.id);
      await confirming().confirmShipment(ids.customer, light.id);
      const offers = await offersFor(light.id);
      expect(offers).toHaveLength(1);
      expect(offers[0]).toMatchObject({ driverId: ids.dpA, vehicleId: ids.vehicle, status: 'PENDING' });
      expect(await prisma.offerVersion.count({ where: { offerId: offers[0].id } })).toBe(1);

      // cargo heavier than the vehicle category's max payload -> no offer
      const heavy = await quoted(6000);
      await confirming().confirmShipment(ids.customer, heavy.id);
      expect(await offersFor(heavy.id)).toHaveLength(0);
    });

    it('survives concurrent confirms: exactly one offer per driver, never a duplicate', async () => {
      const s = await quoted(1000);
      await Promise.allSettled([confirming().confirmShipment(ids.customer, s.id), confirming().confirmShipment(ids.customer, s.id)]);
      const rows = await offersFor(s.id);
      // The unique (shipment, driver) constraint makes the race harmless: exactly one offer per driver.
      expect(rows).toHaveLength(1);
      expect(rows[0].driverId).toBe(ids.dpA);
      expect(await prisma.offerVersion.count({ where: { offerId: rows[0].id } })).toBe(1);
    });

    it('honours the requested vehicle type: only drivers with that category get the offer, and creation validates it', async () => {
      await prisma.driverProfile.update({ where: { id: ids.dpA }, data: { verificationStatus: 'APPROVED', isOnline: true } });
      await prisma.vehicle.update({ where: { id: ids.vehicle }, data: { status: 'APPROVED' } });
      const other = await prisma.vehicleCategory.create({ data: { name: `Other-${uniq()}`, minPayloadCapacity: 0, maxPayloadCapacity: 9000 } });
      try {
        const svc = confirming();
        const wantsOther = await svc.createShipment(ids.customer, { pickupLat: 31.4, pickupLng: 74.2, dropoffLat: 24.9, dropoffLng: 67, cargo: { weight: 1000 }, vehicleCategoryId: other.id });
        expect((await prisma.shipment.findUnique({ where: { id: wantsOther.id } }))!.requestedCategoryId).toBe(other.id);
        await prisma.priceQuote.create({ data: { shipmentId: wantsOther.id, amount: 1, currency: 'PKR', components: {}, expiresAt: new Date(Date.now() + 3600_000) } });
        await svc.confirmShipment(ids.customer, wantsOther.id);
        expect(await offersFor(wantsOther.id)).toHaveLength(0); // driver A drives a different category

        const wantsMine = await svc.createShipment(ids.customer, { pickupLat: 31.4, pickupLng: 74.2, dropoffLat: 24.9, dropoffLng: 67, cargo: { weight: 1000 }, vehicleCategoryId: ids.category });
        await prisma.priceQuote.create({ data: { shipmentId: wantsMine.id, amount: 1, currency: 'PKR', components: {}, expiresAt: new Date(Date.now() + 3600_000) } });
        await svc.confirmShipment(ids.customer, wantsMine.id);
        expect(await offersFor(wantsMine.id)).toHaveLength(1);

        await expect(
          svc.createShipment(ids.customer, { pickupLat: 31.4, pickupLng: 74.2, dropoffLat: 24.9, dropoffLng: 67, cargo: { weight: 6000 }, vehicleCategoryId: ids.category }),
        ).rejects.toThrow('cannot carry');
      } finally {
        await prisma.shipment.deleteMany({ where: { requestedCategoryId: other.id } });
        await prisma.vehicleCategory.delete({ where: { id: other.id } });
      }
    });

    it('refuses to confirm a shipment that already has a driver', async () => {
      const s = await quoted(1000);
      await prisma.shipment.update({ where: { id: s.id }, data: { status: 'ACCEPTED', driverId: ids.dpA } });
      await expect(confirming().confirmShipment(ids.customer, s.id)).rejects.toThrow(/already assigned or finished/);
      expect(await offersFor(s.id)).toHaveLength(0);
    });
  });
});
