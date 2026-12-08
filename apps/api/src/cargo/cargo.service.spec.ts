import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { CargoService } from './cargo.service.js';

describe('CargoService', () => {
  let prisma: any;
  let service: CargoService;

  beforeEach(() => {
    prisma = {
      shipment: { findUnique: vi.fn() },
      cargoProfile: { create: vi.fn(), findUnique: vi.fn() },
      vehicleCategory: { findUnique: vi.fn() },
    };
    service = new CargoService(prisma);
  });

  describe('createCargoProfile', () => {
    it('404s on unknown shipments', async () => {
      prisma.shipment.findUnique.mockResolvedValue(null);
      await expect(service.createCargoProfile('u', 's', {})).rejects.toThrow(NotFoundException);
    });

    it("forbids adding cargo to someone else's shipment", async () => {
      prisma.shipment.findUnique.mockResolvedValue({ user: { accountId: 'other' } });
      await expect(service.createCargoProfile('u', 's', {})).rejects.toThrow(ForbiddenException);
      expect(prisma.cargoProfile.create).not.toHaveBeenCalled();
    });

    it('defaults cargoType to GENERAL', async () => {
      prisma.shipment.findUnique.mockResolvedValue({ user: { accountId: 'u' } });
      await service.createCargoProfile('u', 's1', { weight: 10, length: 2 });
      expect(prisma.cargoProfile.create.mock.calls[0][0].data).toMatchObject({ shipmentId: 's1', weight: 10, cargoType: 'GENERAL' });
    });

    it('keeps an explicit cargoType', async () => {
      prisma.shipment.findUnique.mockResolvedValue({ user: { accountId: 'u' } });
      await service.createCargoProfile('u', 's1', { weight: 10, cargoType: 'FRAGILE' });
      expect(prisma.cargoProfile.create.mock.calls[0][0].data.cargoType).toBe('FRAGILE');
    });
  });

  describe('checkCompatibility', () => {
    it('404s when either record is missing', async () => {
      prisma.cargoProfile.findUnique.mockResolvedValue(null);
      prisma.vehicleCategory.findUnique.mockResolvedValue({});
      await expect(service.checkCompatibility('c', 'v')).rejects.toThrow(NotFoundException);
      prisma.cargoProfile.findUnique.mockResolvedValue({});
      prisma.vehicleCategory.findUnique.mockResolvedValue(null);
      await expect(service.checkCompatibility('c', 'v')).rejects.toThrow(NotFoundException);
    });

    it('flags overweight cargo', async () => {
      prisma.cargoProfile.findUnique.mockResolvedValue({ weight: 2000 });
      prisma.vehicleCategory.findUnique.mockResolvedValue({ maxPayloadCapacity: 1000 });
      expect(await service.checkCompatibility('c', 'v')).toEqual({ compatible: false, reason: 'Weight exceeds maximum capacity' });
    });

    it('flags over-length cargo only when both dimensions are known', async () => {
      prisma.vehicleCategory.findUnique.mockResolvedValue({ maxPayloadCapacity: 1000, dimensionLength: 3 });
      prisma.cargoProfile.findUnique.mockResolvedValue({ weight: 1, length: 4 });
      expect(await service.checkCompatibility('c', 'v')).toMatchObject({ compatible: false });
      prisma.cargoProfile.findUnique.mockResolvedValue({ weight: 1, length: null });
      expect(await service.checkCompatibility('c', 'v')).toEqual({ compatible: true });
    });

    it('accepts cargo within limits, including exactly at capacity', async () => {
      prisma.cargoProfile.findUnique.mockResolvedValue({ weight: 1000, length: 3 });
      prisma.vehicleCategory.findUnique.mockResolvedValue({ maxPayloadCapacity: 1000, dimensionLength: 3 });
      expect(await service.checkCompatibility('c', 'v')).toEqual({ compatible: true });
    });
  });
});
