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

  describe('confirmShipment', () => {
    it('should confirm shipment and broadcast offers to online drivers', async () => {
      prisma.userProfile.findUnique.mockResolvedValue(mockUserProfile);
      prisma.shipment.findUnique.mockResolvedValue({ id: 'ship-1', userId: 'up-1' });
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
      prisma.shipment.findUnique.mockResolvedValue({ id: 'ship-1', userId: 'up-1' });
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

    it('should skip drivers without vehicles', async () => {
      prisma.userProfile.findUnique.mockResolvedValue(mockUserProfile);
      prisma.shipment.findUnique.mockResolvedValue({ id: 'ship-1', userId: 'up-1' });
      pricingService.validateQuote.mockResolvedValue(true);
      prisma.shipment.update.mockResolvedValue({
        id: 'ship-1',
        quote: { amount: 500000, currency: 'PKR' },
      });
      prisma.driverProfile.findMany.mockResolvedValue([
        { id: 'dp-noveh', accountId: 'acc-noveh' },
      ]);
      prisma.vehicle.findFirst.mockResolvedValue(null); // No vehicle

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
      expect(data.otpPickup).toMatch(/^\d{6}$/);
      expect(data.otpDelivery).toMatch(/^\d{6}$/);
      expect(data.otpFailedAttempts).toBe(0);
      expect(auditTx.auditLog.create.mock.calls[0][0].data.details.regenerated).toBe(true);
      expect(JSON.stringify(res)).not.toContain(data.otpPickup);
      expect(JSON.stringify(res)).not.toContain(data.otpDelivery);
      expect(JSON.stringify(auditTx.auditLog.create.mock.calls[0][0])).not.toContain(data.otpDelivery);
    });
  });
});
