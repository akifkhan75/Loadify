import { Test, TestingModule } from '@nestjs/testing';
import { PricingService } from './pricing.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { BadRequestException } from '@nestjs/common';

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
        findFirst: vi.fn().mockResolvedValue({ currencyCode: 'PKR', taxRatePercent: 20 }),
      },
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
