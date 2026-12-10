import { Test, TestingModule } from '@nestjs/testing';
import { PricingService, pickRateCard } from './pricing.service.js';
import { NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { BadRequestException } from '@nestjs/common';

const card = (over: Record<string, unknown> = {}) => ({
  id: 'rc-1', countryId: 'country-1', vehicleCategoryId: null, currency: 'PKR',
  baseFareMinor: 200000, perKmMinor: 15000, perExtraKgMinor: 1000, freeWeightKg: 1000, minimumFareMinor: 0,
  updatedAt: new Date('2026-01-01'), ...over,
});

describe('PricingService', () => {
  let service: PricingService;
  let prisma: Record<string, any>;

  const baseShipment = {
    id: 'ship-1',
    pickupLat: 24.8607,  // Karachi
    pickupLng: 67.0011,
    dropoffLat: 25.3960, // Hyderabad
    dropoffLng: 68.3578,
    stops: [],
    cargoProfile: null,
  };

  beforeEach(async () => {
    prisma = {
      shipment: { findUnique: vi.fn() },
      priceQuote: {
        upsert: vi.fn(),
        findUnique: vi.fn(),
      },
      countryConfig: {
        findFirst: vi.fn().mockResolvedValue({ id: 'country-1', currencyCode: 'PKR', taxRatePercent: 20 }),
        findUnique: vi.fn(),
      },
      vehicleCategory: { findUnique: vi.fn() },
      rateCard: {
        findMany: vi.fn().mockResolvedValue([card()]),
        findUnique: vi.fn(),
        create: vi.fn(async ({ data }: any) => ({ id: 'rc-new', ...data })),
        update: vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
      },
      auditLog: { create: vi.fn() },
      $transaction: vi.fn((cb: (tx: any) => Promise<any>) => cb(prisma)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PricingService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<PricingService>(PricingService);
  });

  // ─── Haversine Distance (via generateQuote) ──────────────────

  describe('generateQuote', () => {
    it('should generate a quote with base fare + distance in PKR minor units', async () => {
      prisma.shipment.findUnique.mockResolvedValue(baseShipment);
      prisma.priceQuote.upsert.mockImplementation(({ create }: any) => Promise.resolve(create));

      const result = await service.generateQuote('ship-1');

      // Base: 2000*100 = 200000, Distance: ~161km * 150 * 100 = ~2,415,000 paisa
      expect(result.currency).toBe('PKR');
      expect(result.amount).toBeGreaterThan(200000); // At least base fare
      expect(result.shipmentId).toBe('ship-1');
      expect(result.components).toBeDefined();
      const comp = result.components as any;
      expect(comp.baseFare).toBe(200000);
      expect(comp.totalDistanceKm).toBeGreaterThan(100);
    });

    it('should add weight surcharge for cargo > 1000kg', async () => {
      const heavyShipment = {
        ...baseShipment,
        cargoProfile: { weight: 2500 }, // 1500kg over
      };
      prisma.shipment.findUnique.mockResolvedValue(heavyShipment);
      prisma.priceQuote.upsert.mockImplementation(({ create }: any) => Promise.resolve(create));

      const result = await service.generateQuote('ship-1');

      // 1500 extra kg * 10 PKR * 100 paisa = 1,500,000 paisa
      expect((result.components as any)?.weightSurcharge).toBe(1500000);
    });

    it('should not add weight surcharge for cargo <= 1000kg', async () => {
      const lightShipment = {
        ...baseShipment,
        cargoProfile: { weight: 500 },
      };
      prisma.shipment.findUnique.mockResolvedValue(lightShipment);
      prisma.priceQuote.upsert.mockImplementation(({ create }: any) => Promise.resolve(create));

      const result = await service.generateQuote('ship-1');

      expect((result.components as any)?.weightSurcharge).toBe(0);
    });

    it('should calculate distance through intermediate stops', async () => {
      const withStops = {
        ...baseShipment,
        stops: [
          { lat: 25.0, lng: 67.5, orderIndex: 0 },
          { lat: 25.2, lng: 68.0, orderIndex: 1 },
        ],
      };
      prisma.shipment.findUnique.mockResolvedValue(withStops);
      prisma.priceQuote.upsert.mockImplementation(({ create }: any) => Promise.resolve(create));

      const result = await service.generateQuote('ship-1');

      // With stops, total distance should be calculated through each stop
      expect((result.components as any)?.totalDistanceKm).toBeGreaterThan(0);
    });

    it('should produce amounts in integer minor units (no fractions)', async () => {
      prisma.shipment.findUnique.mockResolvedValue(baseShipment);
      prisma.priceQuote.upsert.mockImplementation(({ create }: any) => Promise.resolve(create));

      const result = await service.generateQuote('ship-1');

      expect(Number.isInteger(result.amount)).toBe(true);
    });

    it('should set 15-minute expiry on quotes', async () => {
      prisma.shipment.findUnique.mockResolvedValue(baseShipment);
      prisma.priceQuote.upsert.mockImplementation(({ create }: any) => Promise.resolve(create));

      const before = Date.now();
      const result = await service.generateQuote('ship-1');
      const after = Date.now();

      const expiresAt = new Date(result.expiresAt).getTime();
      expect(expiresAt).toBeGreaterThanOrEqual(before + 14 * 60000);
      expect(expiresAt).toBeLessThanOrEqual(after + 16 * 60000);
    });

    it('should throw BadRequestException for unknown shipment', async () => {
      prisma.shipment.findUnique.mockResolvedValue(null);

      await expect(service.generateQuote('ship-X')).rejects.toThrow(BadRequestException);
    });

    it('should throw if pickup/dropoff coordinates are missing', async () => {
      const noCoords = { ...baseShipment, pickupLat: null, pickupLng: null };
      prisma.shipment.findUnique.mockResolvedValue(noCoords);

      await expect(service.generateQuote('ship-1')).rejects.toThrow(BadRequestException);
    });

    it('should produce 0 distance for same pickup and dropoff', async () => {
      const sameLocation = {
        ...baseShipment,
        dropoffLat: baseShipment.pickupLat,
        dropoffLng: baseShipment.pickupLng,
      };
      prisma.shipment.findUnique.mockResolvedValue(sameLocation);
      prisma.priceQuote.upsert.mockImplementation(({ create }: any) => Promise.resolve(create));

      const result = await service.generateQuote('ship-1');

      expect((result.components as any)?.totalDistanceKm).toBe(0);
      // Should still include base fare
      expect(result.amount).toBe(200000);
    });
  });

  describe('rate cards drive the price', () => {
    beforeEach(() => {
      prisma.priceQuote.upsert.mockImplementation(({ create }: any) => Promise.resolve(create));
    });

    it('uses the card\'s currency and amounts, never constants', async () => {
      prisma.shipment.findUnique.mockResolvedValue({ ...baseShipment, cargoProfile: { weight: 1500 } });
      prisma.rateCard.findMany.mockResolvedValue([card({ currency: 'AED', baseFareMinor: 5000, perKmMinor: 100, perExtraKgMinor: 7, freeWeightKg: 1200 })]);
      const q: any = await service.generateQuote('ship-1');
      expect(q.currency).toBe('AED');
      expect(q.components).toMatchObject({ baseFare: 5000, weightSurcharge: 300 * 7, rateCardId: 'rc-1' });
      expect(q.amount).toBe(q.components.baseFare + q.components.distanceFare + q.components.weightSurcharge);
    });

    it('rounds every component to an integer so the parts sum exactly to the total', async () => {
      prisma.shipment.findUnique.mockResolvedValue({ ...baseShipment, cargoProfile: { weight: 1000.37 } });
      prisma.rateCard.findMany.mockResolvedValue([card({ perKmMinor: 133, perExtraKgMinor: 3, freeWeightKg: 10.11 })]);
      const q: any = await service.generateQuote('ship-1');
      for (const v of [q.components.baseFare, q.components.distanceFare, q.components.weightSurcharge, q.amount]) {
        expect(Number.isInteger(v)).toBe(true);
      }
      expect(q.amount).toBe(q.components.baseFare + q.components.distanceFare + q.components.weightSurcharge + q.components.minimumFareAdjustment);
    });

    it('applies the minimum fare and records the adjustment', async () => {
      prisma.shipment.findUnique.mockResolvedValue({ ...baseShipment, dropoffLat: baseShipment.pickupLat, dropoffLng: baseShipment.pickupLng });
      prisma.rateCard.findMany.mockResolvedValue([card({ baseFareMinor: 1000, minimumFareMinor: 50000 })]);
      const q: any = await service.generateQuote('ship-1');
      expect(q.amount).toBe(50000);
      expect(q.components.minimumFareAdjustment).toBe(49000);
    });

    it('prefers the card for the requested vehicle type, and asks the database only for eligible cards', async () => {
      prisma.shipment.findUnique.mockResolvedValue({ ...baseShipment, requestedCategoryId: 'cat-big' });
      prisma.rateCard.findMany.mockResolvedValue([card({ id: 'generic' }), card({ id: 'big', vehicleCategoryId: 'cat-big', baseFareMinor: 999 })]);
      const q: any = await service.generateQuote('ship-1');
      expect(q.components.rateCardId).toBe('big');
      expect(q.components.baseFare).toBe(999);
      expect(JSON.stringify(prisma.rateCard.findMany.mock.calls[0][0].where)).toContain('cat-big');
    });

    it('refuses to quote, rather than guessing, when no country or no card matches', async () => {
      prisma.shipment.findUnique.mockResolvedValue(baseShipment);
      prisma.rateCard.findMany.mockResolvedValue([]);
      await expect(service.generateQuote('ship-1')).rejects.toThrow('Pricing is not configured for this route');
      prisma.countryConfig.findFirst.mockResolvedValue(null);
      await expect(service.generateQuote('ship-1')).rejects.toThrow('no active country');
      expect(prisma.priceQuote.upsert).not.toHaveBeenCalled();
    });
  });

  describe('pickRateCard', () => {
    const generic = card({ id: 'generic', countryId: null });
    const country = card({ id: 'country' });
    const cat = card({ id: 'cat', countryId: null, vehicleCategoryId: 'c1' });
    const both = card({ id: 'both', vehicleCategoryId: 'c1' });

    it('ranks category-and-country > category > country > global', () => {
      expect(pickRateCard([generic, country, cat, both], 'country-1', 'c1')!.id).toBe('both');
      expect(pickRateCard([generic, country, cat], 'country-1', 'c1')!.id).toBe('cat');
      expect(pickRateCard([generic, country], 'country-1', 'c1')!.id).toBe('country');
      expect(pickRateCard([generic], 'country-1', null)!.id).toBe('generic');
    });

    it('never uses a card for another country or another vehicle type', () => {
      expect(pickRateCard([card({ countryId: 'other' })], 'country-1', null)).toBeNull();
      expect(pickRateCard([cat], 'country-1', 'c2')).toBeNull();
      expect(pickRateCard([cat], 'country-1', null)).toBeNull();
    });

    it('breaks ties with the most recently updated card, and returns null for none', () => {
      const older = card({ id: 'old', updatedAt: new Date('2026-01-01') });
      const newer = card({ id: 'new', updatedAt: new Date('2026-06-01') });
      expect(pickRateCard([older, newer], 'country-1', null)!.id).toBe('new');
      expect(pickRateCard([card({ updatedAt: undefined }), card({ id: 'dated' })], 'country-1', null)!.id).toBe('dated');
      expect(pickRateCard([], 'country-1', null)).toBeNull();
    });
  });

  describe('rate card administration', () => {
    const input = { currency: 'pkr', baseFareMinor: 1, perKmMinor: 2, perExtraKgMinor: 3 };

    it('creates a card with an upper-cased currency and an audit entry, in one transaction', async () => {
      const created: any = await service.createRateCard('admin-1', input);
      expect(created.currency).toBe('PKR');
      expect(prisma.auditLog.create.mock.calls[0][0].data).toMatchObject({ actorId: 'admin-1', action: 'RATE_CARD_CREATED', entityId: 'rc-new' });
    });

    it('rejects unknown countries and vehicle categories without writing', async () => {
      prisma.countryConfig.findUnique.mockResolvedValue(null);
      await expect(service.createRateCard('a', { ...input, countryId: 'nope' })).rejects.toThrow('Unknown country');
      prisma.vehicleCategory.findUnique.mockResolvedValue(null);
      await expect(service.createRateCard('a', { ...input, vehicleCategoryId: 'nope' })).rejects.toThrow('Unknown vehicle category');
      expect(prisma.rateCard.create).not.toHaveBeenCalled();
    });

    it('accepts known country and category references', async () => {
      prisma.countryConfig.findUnique.mockResolvedValue({ id: 'c' });
      prisma.vehicleCategory.findUnique.mockResolvedValue({ id: 'v' });
      await expect(service.createRateCard('a', { ...input, countryId: 'c', vehicleCategoryId: 'v' })).resolves.toBeDefined();
    });

    it('updates a card and audits the before/after; 404s for an unknown card', async () => {
      prisma.rateCard.findUnique.mockResolvedValue(card());
      await service.updateRateCard('admin-1', 'rc-1', { perKmMinor: 99 });
      expect(prisma.auditLog.create.mock.calls[0][0].data).toMatchObject({ action: 'RATE_CARD_UPDATED', entityId: 'rc-1', details: { changes: { perKmMinor: 99 } } });
      prisma.rateCard.findUnique.mockResolvedValue(null);
      await expect(service.updateRateCard('a', 'x', {})).rejects.toThrow(NotFoundException);
    });

    it('lists cards, active first', async () => {
      prisma.rateCard.findMany.mockResolvedValue([card()]);
      expect(await service.listRateCards()).toHaveLength(1);
      expect(prisma.rateCard.findMany.mock.calls.at(-1)![0].orderBy[0]).toEqual({ isActive: 'desc' });
    });
  });

  // ─── validateQuote ───────────────────────────────────────────

  describe('validateQuote', () => {
    it('should return true for a valid, non-expired quote', async () => {
      prisma.priceQuote.findUnique.mockResolvedValue({
        expiresAt: new Date(Date.now() + 600000), // +10 minutes
      });

      expect(await service.validateQuote('ship-1')).toBe(true);
    });

    it('should return false for an expired quote', async () => {
      prisma.priceQuote.findUnique.mockResolvedValue({
        expiresAt: new Date(Date.now() - 1000), // expired
      });

      expect(await service.validateQuote('ship-1')).toBe(false);
    });

    it('should return false if no quote exists', async () => {
      prisma.priceQuote.findUnique.mockResolvedValue(null);

      expect(await service.validateQuote('ship-X')).toBe(false);
    });
  });
});
