import { decryptHandoverCode, encryptHandoverCode } from '../common/security/shipment-secrets.js';
import { Test, TestingModule } from '@nestjs/testing';
import { ShipmentsService } from './shipments.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { PricingService } from '../pricing/pricing.service.js';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { ShipmentStatus } from '@prisma/client';

describe('ShipmentsService', () => {
  let service: ShipmentsService;
  let prisma: Record<string, any>;
  let pricingService: Record<string, any>;

  const mockUserProfile = { id: 'up-1', accountId: 'acc-user-1' };

  let txMock: Record<string, any>;

  beforeEach(async () => {
    txMock = {
      shipment: { create: vi.fn() },
      shipmentStop: { createMany: vi.fn() },
    };

    prisma = {
      userProfile: { findUnique: vi.fn() },
      shipment: {
        findUnique: vi.fn(),
        update: vi.fn(),
      },
      savedLocation: { create: vi.fn() },
      driverProfile: { findMany: vi.fn() },
      vehicle: { findFirst: vi.fn() },
      vehicleCategory: { findUnique: vi.fn(), findMany: vi.fn() },
      offer: { create: vi.fn() },
      $transaction: vi.fn((cb: (tx: any) => Promise<any>) => cb(txMock)),
    };

    pricingService = {
      generateQuote: vi.fn(),
      validateQuote: vi.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ShipmentsService,
        { provide: PrismaService, useValue: prisma },
        { provide: PricingService, useValue: pricingService },
      ],
    }).compile();

    service = module.get<ShipmentsService>(ShipmentsService);
  });

  // ─── createShipment ──────────────────────────────────────────

  describe('createShipment', () => {
    it('stores trimmed addresses, and null when they are missing or blank', async () => {
      prisma.userProfile.findUnique.mockResolvedValue(mockUserProfile);
      txMock.shipment.create.mockResolvedValue({ id: 'ship-1', status: ShipmentStatus.PENDING });
      const coords = { pickupLat: 24.86, pickupLng: 67.0, dropoffLat: 25.39, dropoffLng: 68.35 };

      await service.createShipment('acc-user-1', { ...coords, pickupAddress: '  Korangi, Karachi ', dropoffAddress: 'Swabi' });
      expect(txMock.shipment.create.mock.calls[0][0].data).toMatchObject({ pickupAddress: 'Korangi, Karachi', dropoffAddress: 'Swabi' });

      await service.createShipment('acc-user-1', { ...coords, pickupAddress: '   ' });
      expect(txMock.shipment.create.mock.calls[1][0].data).toMatchObject({ pickupAddress: null, dropoffAddress: null });
    });

    it('should create a shipment with PENDING status', async () => {
      prisma.userProfile.findUnique.mockResolvedValue(mockUserProfile);
      txMock.shipment.create.mockResolvedValue({
        id: 'ship-1',
        userId: 'up-1',
        status: ShipmentStatus.PENDING,
      });

      const result = await service.createShipment('acc-user-1', {
        pickupLat: 24.86,
        pickupLng: 67.00,
        dropoffLat: 25.39,
        dropoffLng: 68.35,
      });

      expect(result.status).toBe(ShipmentStatus.PENDING);
      expect(txMock.shipment.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: 'up-1',
            status: ShipmentStatus.PENDING,
          }),
        }),
      );
    });

    it('should create cargo profile when provided', async () => {
      prisma.userProfile.findUnique.mockResolvedValue(mockUserProfile);
      txMock.shipment.create.mockResolvedValue({ id: 'ship-1' });

      await service.createShipment('acc-user-1', {
        pickupLat: 24.86,
        pickupLng: 67.00,
        dropoffLat: 25.39,
        dropoffLng: 68.35,
        cargo: {
          weight: 500,
          length: 2,
          width: 1.5,
          height: 1,
          cargoType: 'GENERAL',
          description: 'Furniture',
        },
      });

      expect(txMock.shipment.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            cargoProfile: expect.objectContaining({
              create: expect.objectContaining({
                weight: 500,
                cargoType: 'GENERAL',
              }),
            }),
          }),
        }),
      );
    });

    it('should create intermediate stops when provided', async () => {
      prisma.userProfile.findUnique.mockResolvedValue(mockUserProfile);
      txMock.shipment.create.mockResolvedValue({ id: 'ship-1' });
      txMock.shipmentStop.createMany.mockResolvedValue({ count: 2 });

      await service.createShipment('acc-user-1', {
        pickupLat: 24.86,
        pickupLng: 67.00,
        dropoffLat: 25.39,
        dropoffLng: 68.35,
        stops: [
          { lat: 25.0, lng: 67.5, address: 'Stop 1' },
          { lat: 25.2, lng: 68.0, address: 'Stop 2', contact: '+923001111111' },
        ],
      });

      expect(txMock.shipmentStop.createMany).toHaveBeenCalledWith({
        data: expect.arrayContaining([
          expect.objectContaining({ orderIndex: 0, lat: 25.0 }),
          expect.objectContaining({ orderIndex: 1, lat: 25.2 }),
        ]),
      });
    });

    it('should parse and validate pickupTime as UTC Date', async () => {
      prisma.userProfile.findUnique.mockResolvedValue(mockUserProfile);
      txMock.shipment.create.mockResolvedValue({ id: 'ship-1' });

      await service.createShipment('acc-user-1', {
        pickupLat: 24.86,
        pickupLng: 67.00,
        dropoffLat: 25.39,
        dropoffLng: 68.35,
        pickupTime: '2026-10-15T10:00:00Z',
      });

      const call = txMock.shipment.create.mock.calls[0][0];
      expect(call.data.pickupTime).toBeInstanceOf(Date);
    });

    it('should reject invalid pickupTime format', async () => {
      prisma.userProfile.findUnique.mockResolvedValue(mockUserProfile);

      await expect(
        service.createShipment('acc-user-1', {
          pickupLat: 24.86,
          pickupLng: 67.00,
          dropoffLat: 25.39,
          dropoffLng: 68.35,
          pickupTime: 'not-a-date',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject if user profile does not exist', async () => {
      prisma.userProfile.findUnique.mockResolvedValue(null);

      await expect(
        service.createShipment('acc-unknown', {
          pickupLat: 24.86,
          pickupLng: 67.00,
          dropoffLat: 25.39,
          dropoffLng: 68.35,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should default cargoType to GENERAL when not specified', async () => {
      prisma.userProfile.findUnique.mockResolvedValue(mockUserProfile);
      txMock.shipment.create.mockResolvedValue({ id: 'ship-1' });

      await service.createShipment('acc-user-1', {
        pickupLat: 24.86,
        pickupLng: 67.00,
        dropoffLat: 25.39,
        dropoffLng: 68.35,
        cargo: { weight: 100 },
      });

      const call = txMock.shipment.create.mock.calls[0][0];
      expect(call.data.cargoProfile.create.cargoType).toBe('GENERAL');
    });
  });

  // ─── requestQuote ────────────────────────────────────────────

  describe('requestQuote', () => {
    it('should delegate to PricingService.generateQuote', async () => {
      prisma.userProfile.findUnique.mockResolvedValue(mockUserProfile);
      prisma.shipment.findUnique.mockResolvedValue({ id: 'ship-1', userId: 'up-1' });
      pricingService.generateQuote.mockResolvedValue({ amount: 500000 });

      const result = await service.requestQuote('acc-user-1', 'ship-1');

      expect(pricingService.generateQuote).toHaveBeenCalledWith('ship-1');
      expect(result.amount).toBe(500000);
    });

    it('should throw ForbiddenException if user does not own shipment', async () => {
      prisma.userProfile.findUnique.mockResolvedValue(mockUserProfile);
      prisma.shipment.findUnique.mockResolvedValue({ id: 'ship-1', userId: 'up-other' });

      await expect(
        service.requestQuote('acc-user-1', 'ship-1'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw NotFoundException for unknown shipment', async () => {
      prisma.userProfile.findUnique.mockResolvedValue(mockUserProfile);
      prisma.shipment.findUnique.mockResolvedValue(null);

      await expect(
        service.requestQuote('acc-user-1', 'ship-X'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  // ─── confirmShipment ─────────────────────────────────────────

  describe('saved locations', () => {
    beforeEach(() => {
      prisma.userProfile.findUnique.mockResolvedValue(mockUserProfile);
      prisma.savedLocation = { findMany: vi.fn().mockResolvedValue([{ id: 'l1' }]), deleteMany: vi.fn().mockResolvedValue({ count: 1 }) };
    });

    it("lists only the caller's own places, and nothing for an account without a profile", async () => {
      expect(await service.listSavedLocations('acc-user-1')).toEqual([{ id: 'l1' }]);
      expect(prisma.savedLocation.findMany.mock.calls[0][0].where).toEqual({ userId: 'up-1' });
      prisma.userProfile.findUnique.mockResolvedValue(null);
      expect(await service.listSavedLocations('acc-x')).toEqual([]);
    });

    it("deletes only the caller's own place; someone else's id is a 404", async () => {
      expect(await service.deleteSavedLocation('acc-user-1', 'l1')).toEqual({ deleted: true });
      expect(prisma.savedLocation.deleteMany.mock.calls[0][0].where).toEqual({ id: 'l1', userId: 'up-1' });
      prisma.savedLocation.deleteMany.mockResolvedValue({ count: 0 });
      await expect(service.deleteSavedLocation('acc-user-1', 'someone-elses')).rejects.toThrow(NotFoundException);
      prisma.userProfile.findUnique.mockResolvedValue(null);
      await expect(service.deleteSavedLocation('acc-x', 'l1')).rejects.toThrow(NotFoundException);
    });
  });

  describe('vehicle type choice', () => {
    const coords = { pickupLat: 24.86, pickupLng: 67.0, dropoffLat: 25.39, dropoffLng: 68.35 };
    beforeEach(() => {
      prisma.userProfile.findUnique.mockResolvedValue(mockUserProfile);
      txMock.shipment.create.mockResolvedValue({ id: 'ship-1', status: ShipmentStatus.PENDING });
    });

    it('stores the requested category when it is active and can carry the cargo', async () => {
      prisma.vehicleCategory.findUnique.mockResolvedValue({ id: 'cat-1', name: 'Shehzore', isActive: true, maxPayloadCapacity: 3000 });
      await service.createShipment('acc-user-1', { ...coords, vehicleCategoryId: 'cat-1', cargo: { weight: 2000 } });
      expect(txMock.shipment.create.mock.calls[0][0].data.requestedCategoryId).toBe('cat-1');
    });

    it('stores no category when none was chosen', async () => {
      await service.createShipment('acc-user-1', coords);
      expect(txMock.shipment.create.mock.calls[0][0].data.requestedCategoryId).toBeNull();
      expect(prisma.vehicleCategory.findUnique).not.toHaveBeenCalled();
    });

    it.each([
      ['unknown', null],
      ['inactive', { id: 'cat-1', name: 'Old', isActive: false, maxPayloadCapacity: 9000 }],
    ])('refuses an %s category', async (_n, category) => {
      prisma.vehicleCategory.findUnique.mockResolvedValue(category);
      await expect(service.createShipment('acc-user-1', { ...coords, vehicleCategoryId: 'cat-1' })).rejects.toThrow('not available');
      expect(txMock.shipment.create).not.toHaveBeenCalled();
    });

    it('refuses a category too small for the cargo, naming it', async () => {
      prisma.vehicleCategory.findUnique.mockResolvedValue({ id: 'cat-1', name: 'Suzuki Pickup', isActive: true, maxPayloadCapacity: 800 });
      await expect(
        service.createShipment('acc-user-1', { ...coords, vehicleCategoryId: 'cat-1', cargo: { weight: 1200 } }),
      ).rejects.toThrow('Suzuki Pickup cannot carry 1200 kg');
    });

    it('matches only vehicles of the requested category when broadcasting', async () => {
      prisma.shipment.findUnique.mockResolvedValue({ id: 'ship-1', userId: 'up-1', status: ShipmentStatus.PENDING, driverId: null, requestedCategoryId: 'cat-1', cargoProfile: { weight: 500 } });
      pricingService.validateQuote.mockResolvedValue(true);
      prisma.shipment.update.mockResolvedValue({ id: 'ship-1', quote: { amount: 1, currency: 'PKR' } });
      prisma.driverProfile.findMany.mockResolvedValue([{ id: 'dp-1', accountId: 'acc-driver-1' }]);
      prisma.offer.findMany = vi.fn().mockResolvedValue([]);
      prisma.vehicle.findFirst.mockResolvedValue(null);
      await service.confirmShipment('acc-user-1', 'ship-1');
      expect(prisma.vehicle.findFirst.mock.calls[0][0].where).toMatchObject({ categoryId: 'cat-1', status: 'APPROVED' });
      expect(prisma.vehicle.findFirst.mock.calls[0][0].where).not.toHaveProperty('category');
      expect(prisma.offer.create).not.toHaveBeenCalled();
    });

    it('lists only active categories, smallest first', async () => {
      prisma.vehicleCategory.findMany.mockResolvedValue([{ id: 'c' }]);
      expect(await service.listVehicleCategories()).toEqual([{ id: 'c' }]);
      expect(prisma.vehicleCategory.findMany.mock.calls[0][0]).toMatchObject({ where: { isActive: true }, orderBy: { maxPayloadCapacity: 'asc' } });
    });
  });

  describe('confirmShipment', () => {
    it('should confirm shipment and broadcast offers to online drivers', async () => {
      prisma.userProfile.findUnique.mockResolvedValue(mockUserProfile);
      prisma.shipment.findUnique.mockResolvedValue({ id: 'ship-1', userId: 'up-1', status: ShipmentStatus.PENDING, driverId: null, cargoProfile: { weight: 1200 } });
      pricingService.validateQuote.mockResolvedValue(true);
      prisma.shipment.update.mockResolvedValue({
        id: 'ship-1',
        quote: { amount: 500000, currency: 'PKR' },
      });
      prisma.driverProfile.findMany.mockResolvedValue([
        { id: 'dp-1', accountId: 'acc-driver-1', isOnline: true, verificationStatus: 'APPROVED' },
      ]);
      prisma.vehicle.findFirst.mockResolvedValue({ id: 'veh-1' });
      prisma.offer.create.mockResolvedValue({});
      prisma.offer.findMany = vi.fn().mockResolvedValue([]);

      await service.confirmShipment('acc-user-1', 'ship-1');

      expect(prisma.offer.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            shipmentId: 'ship-1',
            driverId: 'dp-1',
            vehicleId: 'veh-1',
            status: 'PENDING',
          }),
        }),
      );
    });

    it('should reject confirmation if quote is expired', async () => {
      prisma.userProfile.findUnique.mockResolvedValue(mockUserProfile);
      prisma.shipment.findUnique.mockResolvedValue({ id: 'ship-1', userId: 'up-1', status: ShipmentStatus.PENDING, driverId: null });
      pricingService.validateQuote.mockResolvedValue(false);

      await expect(
        service.confirmShipment('acc-user-1', 'ship-1'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject confirmation from non-owner', async () => {
      prisma.userProfile.findUnique.mockResolvedValue(mockUserProfile);
      prisma.shipment.findUnique.mockResolvedValue({ id: 'ship-1', userId: 'up-other' });

      await expect(
        service.confirmShipment('acc-user-1', 'ship-1'),
      ).rejects.toThrow(ForbiddenException);
    });

    it.each([
      ['already assigned', { status: ShipmentStatus.ACCEPTED, driverId: 'dp-1' }],
      ['in transit', { status: ShipmentStatus.IN_TRANSIT, driverId: 'dp-1' }],
      ['delivered', { status: ShipmentStatus.DELIVERED, driverId: 'dp-1' }],
      ['cancelled', { status: ShipmentStatus.CANCELLED, driverId: null }],
    ])('refuses to confirm (and broadcast) a shipment that is %s', async (_n, over) => {
      prisma.userProfile.findUnique.mockResolvedValue(mockUserProfile);
      prisma.shipment.findUnique.mockResolvedValue({ id: 'ship-1', userId: 'up-1', ...over });
      pricingService.validateQuote.mockResolvedValue(true);
      await expect(service.confirmShipment('acc-user-1', 'ship-1')).rejects.toThrow('already assigned or finished');
      expect(prisma.offer.create).not.toHaveBeenCalled();
    });

    describe('broadcast rules', () => {
      beforeEach(() => {
        prisma.userProfile.findUnique.mockResolvedValue(mockUserProfile);
        prisma.shipment.findUnique.mockResolvedValue({ id: 'ship-1', userId: 'up-1', status: ShipmentStatus.PENDING, driverId: null, cargoProfile: { weight: 1200 } });
        pricingService.validateQuote.mockResolvedValue(true);
        prisma.shipment.update.mockResolvedValue({ id: 'ship-1', quote: { amount: 500000, currency: 'PKR' } });
        prisma.driverProfile.findMany.mockResolvedValue([{ id: 'dp-1', accountId: 'a1' }, { id: 'dp-2', accountId: 'a2' }]);
        prisma.vehicle.findFirst.mockResolvedValue({ id: 'veh-1' });
        prisma.offer.create.mockResolvedValue({});
        prisma.offer.findMany = vi.fn().mockResolvedValue([]);
      });

      it('is idempotent: drivers who already have an offer are not offered again (retry after a lost response)', async () => {
        prisma.offer.findMany.mockResolvedValue([{ driverId: 'dp-1' }]);
        await service.confirmShipment('acc-user-1', 'ship-1');
        expect(prisma.offer.create).toHaveBeenCalledTimes(1);
        expect(prisma.offer.create.mock.calls[0][0].data.driverId).toBe('dp-2');
        prisma.offer.create.mockClear();
        prisma.offer.findMany.mockResolvedValue([{ driverId: 'dp-1' }, { driverId: 'dp-2' }]);
        await service.confirmShipment('acc-user-1', 'ship-1');
        expect(prisma.offer.create).not.toHaveBeenCalled();
      });

      it('treats a duplicate-offer constraint error as "already offered" but rethrows anything else', async () => {
        prisma.offer.create.mockRejectedValueOnce({ code: 'P2002' });
        await expect(service.confirmShipment('acc-user-1', 'ship-1')).resolves.toBeDefined();
        expect(prisma.offer.create).toHaveBeenCalledTimes(2); // dp-1 raced, dp-2 still offered
        prisma.offer.create.mockReset();
        prisma.offer.create.mockRejectedValueOnce(new Error('database down'));
        await expect(service.confirmShipment('acc-user-1', 'ship-1')).rejects.toThrow('database down');
      });

      it('only matches approved vehicles whose category can carry the cargo', async () => {
        await service.confirmShipment('acc-user-1', 'ship-1');
        const where = prisma.vehicle.findFirst.mock.calls[0][0].where;
        expect(where).toEqual({ ownerId: 'a1', status: 'APPROVED', category: { maxPayloadCapacity: { gte: 1200 } } });
      });

      it('does not filter by capacity when the shipment has no cargo profile', async () => {
        prisma.shipment.findUnique.mockResolvedValue({ id: 'ship-1', userId: 'up-1', status: ShipmentStatus.PENDING, driverId: null, cargoProfile: null });
        await service.confirmShipment('acc-user-1', 'ship-1');
        expect(prisma.vehicle.findFirst.mock.calls[0][0].where).toEqual({ ownerId: 'a1', status: 'APPROVED' });
      });

      it('skips drivers whose vehicle is not approved or too small (no matching vehicle)', async () => {
        prisma.vehicle.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'veh-2' });
        await service.confirmShipment('acc-user-1', 'ship-1');
        expect(prisma.offer.create).toHaveBeenCalledTimes(1);
        expect(prisma.offer.create.mock.calls[0][0].data).toMatchObject({ driverId: 'dp-2', vehicleId: 'veh-2' });
      });
    });

    it('should skip drivers without vehicles', async () => {
      prisma.userProfile.findUnique.mockResolvedValue(mockUserProfile);
      prisma.shipment.findUnique.mockResolvedValue({ id: 'ship-1', userId: 'up-1', status: ShipmentStatus.PENDING, driverId: null, cargoProfile: { weight: 1200 } });
      pricingService.validateQuote.mockResolvedValue(true);
      prisma.shipment.update.mockResolvedValue({
        id: 'ship-1',
        quote: { amount: 500000, currency: 'PKR' },
      });
      prisma.driverProfile.findMany.mockResolvedValue([
        { id: 'dp-noveh', accountId: 'acc-noveh' },
      ]);
      prisma.vehicle.findFirst.mockResolvedValue(null); // No vehicle
      prisma.offer.findMany = vi.fn().mockResolvedValue([]);

      await service.confirmShipment('acc-user-1', 'ship-1');

      expect(prisma.offer.create).not.toHaveBeenCalled();
    });
  });

  // ─── saveLocation ────────────────────────────────────────────

  describe('saveLocation', () => {
    it('should save a location for the user', async () => {
      prisma.userProfile.findUnique.mockResolvedValue(mockUserProfile);
      prisma.savedLocation.create.mockResolvedValue({ id: 'loc-1' });

      const result = await service.saveLocation('acc-user-1', {
        name: 'Home',
        lat: 24.86,
        lng: 67.00,
        address: '123 Main St, Karachi',
      });

      expect(result).toBeDefined();
      expect(prisma.savedLocation.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: 'up-1',
            name: 'Home',
          }),
        }),
      );
    });

    it('should reject if user profile does not exist', async () => {
      prisma.userProfile.findUnique.mockResolvedValue(null);

      await expect(
        service.saveLocation('acc-unknown', { name: 'Test', lat: 0, lng: 0 }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('getHandoverCodes (owner only)', () => {
    const shipment = (over: any = {}) => ({
      id: 'ship-1',
      userId: 'up-1',
      status: ShipmentStatus.IN_TRANSIT,
      otpPickup: '123456',
      otpDelivery: '654321',
      proofOfPickup: null,
      proofOfDelivery: null,
      ...over,
    });

    beforeEach(() => {
      prisma.userProfile.findUnique.mockResolvedValue(mockUserProfile);
      prisma.shipment.updateMany = vi.fn().mockResolvedValue({ count: 1 });
    });

    it('decrypts stored codes for the owner without rewriting them', async () => {
      prisma.shipment.findUnique.mockResolvedValue(shipment({
        otpPickup: encryptHandoverCode('111222', 'ship-1', 'otpPickup'),
        otpDelivery: encryptHandoverCode('333444', 'ship-1', 'otpDelivery'),
      }));
      expect(await service.getHandoverCodes('acc-user-1', 'ship-1')).toEqual({ pickupCode: '111222', deliveryCode: '333444' });
      expect(prisma.shipment.updateMany).not.toHaveBeenCalled();
    });

    it('upgrades legacy plaintext codes in place when read, guarded on the old value', async () => {
      prisma.shipment.findUnique.mockResolvedValue(shipment());
      expect(await service.getHandoverCodes('acc-user-1', 'ship-1')).toEqual({ pickupCode: '123456', deliveryCode: '654321' });
      expect(prisma.shipment.updateMany).toHaveBeenCalledTimes(2);
      const first = prisma.shipment.updateMany.mock.calls[0][0];
      expect(first.where).toEqual({ id: 'ship-1', otpPickup: '123456' });
      expect(first.data.otpPickup).toMatch(/^v1:/);
      expect(decryptHandoverCode(first.data.otpPickup, 'ship-1', 'otpPickup')).toBe('123456');
    });

    it('404s for unknown shipments', async () => {
      prisma.shipment.findUnique.mockResolvedValue(null);
      await expect(service.getHandoverCodes('acc-user-1', 'x')).rejects.toThrow(NotFoundException);
    });

    it('forbids everyone except the shipment owner (other customers, drivers, users without a profile)', async () => {
      prisma.shipment.findUnique.mockResolvedValue(shipment({ userId: 'up-other' }));
      await expect(service.getHandoverCodes('acc-user-1', 'ship-1')).rejects.toThrow(ForbiddenException);
      prisma.userProfile.findUnique.mockResolvedValue(null);
      prisma.shipment.findUnique.mockResolvedValue(shipment());
      await expect(service.getHandoverCodes('acc-driver-1', 'ship-1')).rejects.toThrow(ForbiddenException);
    });

    it('returns both codes to the owner while the shipment is active', async () => {
      prisma.shipment.findUnique.mockResolvedValue(shipment());
      expect(await service.getHandoverCodes('acc-user-1', 'ship-1')).toEqual({ pickupCode: '123456', deliveryCode: '654321' });
    });

    it('withholds each code once its proof has been submitted', async () => {
      prisma.shipment.findUnique.mockResolvedValue(shipment({ proofOfPickup: { id: 'pop' } }));
      expect(await service.getHandoverCodes('acc-user-1', 'ship-1')).toEqual({ pickupCode: null, deliveryCode: '654321' });
      prisma.shipment.findUnique.mockResolvedValue(shipment({ proofOfPickup: { id: 'pop' }, proofOfDelivery: { id: 'pod' } }));
      expect(await service.getHandoverCodes('acc-user-1', 'ship-1')).toEqual({ pickupCode: null, deliveryCode: null });
    });

    it.each([ShipmentStatus.PENDING, ShipmentStatus.DELIVERED, ShipmentStatus.CANCELLED, ShipmentStatus.FAILED])('returns no codes when the shipment is %s', async (status) => {
      prisma.shipment.findUnique.mockResolvedValue(shipment({ status }));
      expect(await service.getHandoverCodes('acc-user-1', 'ship-1')).toEqual({ pickupCode: null, deliveryCode: null });
    });

    it('returns nulls for shipments assigned before codes were issued', async () => {
      prisma.shipment.findUnique.mockResolvedValue(shipment({ otpPickup: null, otpDelivery: null }));
      expect(await service.getHandoverCodes('acc-user-1', 'ship-1')).toEqual({ pickupCode: null, deliveryCode: null });
    });
  });

  describe('resetHandover (support/admin)', () => {
    const live = { id: 'ship-1', status: ShipmentStatus.IN_TRANSIT, driverId: 'dp-1', otpFailedAttempts: 5 };
    let auditTx: any;

    beforeEach(() => {
      auditTx = { shipment: { update: vi.fn().mockResolvedValue({}) }, auditLog: { create: vi.fn().mockResolvedValue({}) } };
      prisma.$transaction = vi.fn((cb: any) => cb(auditTx));
      prisma.shipment.findUnique.mockResolvedValue(live);
    });

    it('404s on unknown shipments', async () => {
      prisma.shipment.findUnique.mockResolvedValue(null);
      await expect(service.resetHandover('adm', 'x', 'driver locked out, verified by phone')).rejects.toThrow(NotFoundException);
    });

    it.each([
      ['unassigned', { ...live, driverId: null }],
      ['delivered', { ...live, status: ShipmentStatus.DELIVERED }],
      ['cancelled', { ...live, status: ShipmentStatus.CANCELLED }],
      ['pending', { ...live, status: ShipmentStatus.PENDING }],
    ])('refuses a %s shipment', async (_n, row) => {
      prisma.shipment.findUnique.mockResolvedValue(row);
      await expect(service.resetHandover('adm', 'ship-1', 'driver locked out, verified by phone')).rejects.toThrow(BadRequestException);
      expect(auditTx.shipment.update).not.toHaveBeenCalled();
    });

    it('resets only the attempt counter by default, and audits who did it and why', async () => {
      const res = await service.resetHandover('adm-1', 'ship-1', 'driver mistyped; identity confirmed by phone');
      expect(auditTx.shipment.update).toHaveBeenCalledWith({ where: { id: 'ship-1' }, data: { otpFailedAttempts: 0 } });
      expect(auditTx.auditLog.create.mock.calls[0][0].data).toEqual({
        actorId: 'adm-1',
        action: 'HANDOVER_RESET',
        entityId: 'ship-1',
        entityType: 'Shipment',
        details: { reason: 'driver mistyped; identity confirmed by phone', regenerated: false, previousFailedAttempts: 5 },
      });
      expect(res).toEqual({ shipmentId: 'ship-1', attemptsReset: true, regenerated: false });
    });

    it('can issue brand-new codes, and never returns any code in the response', async () => {
      const res = await service.resetHandover('adm-1', 'ship-1', 'customer reports the code was shared in a public chat', true);
      const data = auditTx.shipment.update.mock.calls[0][0].data;
      expect(data.otpPickup).toMatch(/^v1:/);
      expect(data.otpDelivery).toMatch(/^v1:/);
      expect(decryptHandoverCode(data.otpPickup, 'ship-1', 'otpPickup')).toMatch(/^\d{6}$/);
      expect(data.otpFailedAttempts).toBe(0);
      expect(auditTx.auditLog.create.mock.calls[0][0].data.details.regenerated).toBe(true);
      const plainDelivery = decryptHandoverCode(data.otpDelivery, 'ship-1', 'otpDelivery');
      expect(JSON.stringify(res)).not.toContain(plainDelivery);
      expect(JSON.stringify(auditTx.auditLog.create.mock.calls[0][0])).not.toContain(plainDelivery);
    });
  });

  describe('customer reads (owner only, no secrets)', () => {
    const row = (over: any = {}) => ({
      id: 'ship-1',
      userId: 'up-1',
      status: ShipmentStatus.ACCEPTED,
      createdAt: new Date('2026-12-01T00:00:00Z'),
      updatedAt: new Date('2026-12-02T00:00:00Z'),
      pickupAddress: 'Lahore',
      dropoffAddress: null,
      pickupLat: 31.5, pickupLng: 74.3, dropoffLat: 24.8, dropoffLng: 67,
      pickupTime: null,
      driver: { account: { id: 'acc-driver-1', firstName: 'Rashid', lastName: 'Khan' } },
      quote: { amount: 900000, currency: 'PKR', expiresAt: new Date('2026-12-02T01:00:00Z') },
      payment: { amount: 950000, currency: 'PKR', method: 'ONLINE', status: 'PENDING' },
      cargoProfile: { cargoType: 'GENERAL', weight: 1200, description: null },
      chat: { id: 'chat-1' },
      otpPickup: '123456',
      otpDelivery: '654321',
      otpFailedAttempts: 1,
      ...over,
    });

    beforeEach(() => {
      prisma.userProfile.findUnique.mockResolvedValue(mockUserProfile);
      prisma.shipment.findMany = vi.fn().mockResolvedValue([]);
      prisma.offer = { findMany: vi.fn().mockResolvedValue([]) };
      prisma.vehicle = { findMany: vi.fn().mockResolvedValue([]) };
    });

    it('lists only the caller\'s shipments, newest first, capped at 100', async () => {
      await service.listMyShipments('acc-user-1', 5000);
      const args = prisma.shipment.findMany.mock.calls[0][0];
      expect(args.where).toEqual({ userId: 'up-1' });
      expect(args.orderBy).toEqual({ createdAt: 'desc' });
      expect(args.take).toBe(100);
      await service.listMyShipments('acc-user-1', 0);
      expect(prisma.shipment.findMany.mock.calls[1][0].take).toBe(1);
    });

    it('returns an empty list for accounts without a customer profile', async () => {
      prisma.userProfile.findUnique.mockResolvedValue(null);
      expect(await service.listMyShipments('acc-driver-1')).toEqual([]);
      expect(prisma.shipment.findMany).not.toHaveBeenCalled();
    });

    it('maps a shipment safely: fare prefers payment, driver account id + name, never codes', async () => {
      prisma.shipment.findMany.mockResolvedValue([row()]);
      const [s]: any[] = await service.listMyShipments('acc-user-1');
      expect(s).toMatchObject({
        id: 'ship-1',
        status: 'ACCEPTED',
        pickupAddress: 'Lahore',
        dropoffAddress: null,
        driver: { accountId: 'acc-driver-1', name: 'Rashid Khan' },
        chatId: 'chat-1',
        fare: { amountMinor: 950000, currency: 'PKR' },
        quote: { amountMinor: 900000, currency: 'PKR' },
        payment: { method: 'ONLINE', status: 'PENDING' },
        cargo: { type: 'GENERAL', weightKg: 1200, description: null },
      });
      expect(JSON.stringify(s)).not.toMatch(/123456|654321|otp/i);
      const include = JSON.stringify(prisma.shipment.findMany.mock.calls[0][0].include);
      expect(include).not.toMatch(/otp|mobile|password|email/i);
    });

    it('maps shipments with no driver, quote, payment or cargo', async () => {
      prisma.shipment.findMany.mockResolvedValue([row({ driver: null, quote: null, payment: null, cargoProfile: null, chat: null })]);
      const [s]: any[] = await service.listMyShipments('acc-user-1');
      expect(s).toMatchObject({ driver: null, chatId: null, fare: null, quote: null, payment: null, cargo: null });
    });

    it('names a driver with a missing name as null rather than inventing one', async () => {
      prisma.shipment.findMany.mockResolvedValue([row({ driver: { account: { id: 'a', firstName: null, lastName: null } } })]);
      const [s]: any[] = await service.listMyShipments('acc-user-1');
      expect(s.driver).toEqual({ accountId: 'a', name: null });
    });

    describe('getMyShipment', () => {
      it('404s on unknown and 403s for other customers or non-customers', async () => {
        prisma.shipment.findUnique.mockResolvedValue(null);
        await expect(service.getMyShipment('acc-user-1', 'x')).rejects.toThrow(NotFoundException);
        prisma.shipment.findUnique.mockResolvedValue(row({ userId: 'up-other' }));
        await expect(service.getMyShipment('acc-user-1', 'ship-1')).rejects.toThrow(ForbiddenException);
        prisma.userProfile.findUnique.mockResolvedValue(null);
        prisma.shipment.findUnique.mockResolvedValue(row());
        await expect(service.getMyShipment('acc-driver-1', 'ship-1')).rejects.toThrow(ForbiddenException);
      });

      it('returns the owner\'s shipment without secrets', async () => {
        prisma.shipment.findUnique.mockResolvedValue(row());
        const s: any = await service.getMyShipment('acc-user-1', 'ship-1');
        expect(s.id).toBe('ship-1');
        expect(JSON.stringify(s)).not.toMatch(/123456|654321|otp/i);
      });
    });

    describe('listOffersForMyShipment', () => {
      const offer = (over: any = {}) => ({
        id: 'o1',
        status: 'PENDING',
        vehicleId: 'v1',
        createdAt: new Date('2026-12-01T00:00:00Z'),
        driver: { account: { firstName: 'Rashid', lastName: 'Khan' } },
        versions: [{ amount: 900000, currency: 'PKR', terms: 'Includes loading', proposedBy: 'DRIVER', proposedSchedule: null, expiresAt: new Date(Date.now() + 600_000) }],
        ...over,
      });

      it('404s/403s for unknown shipments and non-owners, without querying offers', async () => {
        prisma.shipment.findUnique.mockResolvedValue(null);
        await expect(service.listOffersForMyShipment('acc-user-1', 'x')).rejects.toThrow(NotFoundException);
        prisma.shipment.findUnique.mockResolvedValue({ id: 'ship-1', userId: 'up-other' });
        await expect(service.listOffersForMyShipment('acc-user-1', 'ship-1')).rejects.toThrow(ForbiddenException);
        expect(prisma.offer.findMany).not.toHaveBeenCalled();
      });

      it('lists live offers (pending, countered, accepted) with latest terms, driver name and vehicle details', async () => {
        prisma.shipment.findUnique.mockResolvedValue({ id: 'ship-1', userId: 'up-1' });
        prisma.offer.findMany.mockResolvedValue([offer(), offer({ id: 'o2', vehicleId: 'v2', driver: null, versions: [] })]);
        prisma.vehicle.findMany.mockResolvedValue([{ id: 'v1', make: 'Suzuki', model: 'Bolan', year: 2020, category: { name: 'Shehzore' } }]);
        const res: any[] = await service.listOffersForMyShipment('acc-user-1', 'ship-1');
        const where = prisma.offer.findMany.mock.calls[0][0].where;
        expect(where.shipmentId).toBe('ship-1');
        expect(where.status.in.sort()).toEqual(['ACCEPTED', 'COUNTERED', 'PENDING']);
        expect(res[0]).toMatchObject({
          id: 'o1',
          driverName: 'Rashid Khan',
          vehicle: { make: 'Suzuki', model: 'Bolan', year: 2020, category: 'Shehzore' },
          terms: { amountMinor: 900000, currency: 'PKR', note: 'Includes loading', proposedBy: 'DRIVER', expired: false },
        });
        expect(res[1]).toMatchObject({ id: 'o2', driverName: null, vehicle: null, terms: null });
      });

      it('flags expired terms, and does not query vehicles when there are no offers', async () => {
        prisma.shipment.findUnique.mockResolvedValue({ id: 'ship-1', userId: 'up-1' });
        prisma.offer.findMany.mockResolvedValue([]);
        expect(await service.listOffersForMyShipment('acc-user-1', 'ship-1')).toEqual([]);
        expect(prisma.vehicle.findMany).not.toHaveBeenCalled();
        prisma.offer.findMany.mockResolvedValue([offer({ versions: [{ amount: 1, currency: 'PKR', terms: null, proposedBy: 'USER', proposedSchedule: null, expiresAt: new Date(Date.now() - 1000) }] })]);
        const [o]: any[] = await service.listOffersForMyShipment('acc-user-1', 'ship-1');
        expect(o.terms.expired).toBe(true);
        expect(o.terms.note).toBeNull();
      });

      it('never exposes driver contact details', async () => {
        prisma.shipment.findUnique.mockResolvedValue({ id: 'ship-1', userId: 'up-1' });
        prisma.offer.findMany.mockResolvedValue([offer()]);
        await service.listOffersForMyShipment('acc-user-1', 'ship-1');
        const inc = JSON.stringify(prisma.offer.findMany.mock.calls[0][0].include);
        expect(inc).not.toMatch(/mobile|email|password/i);
      });
    });
  });
});
