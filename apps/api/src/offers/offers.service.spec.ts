import { Test, TestingModule } from '@nestjs/testing';
import { OffersService } from './offers.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ForbiddenException, BadRequestException } from '@nestjs/common';
import { OfferStatus, ShipmentStatus, Role } from '@prisma/client';

describe('OffersService', () => {
  let service: OffersService;
  let prisma: Record<string, any>;

  const mockDriver = { id: 'dp-1', accountId: 'acc-driver-1' };
  const mockUserProfile = { id: 'up-1', accountId: 'acc-user-1' };

  const futureDate = new Date(Date.now() + 60 * 60 * 1000);
  const pastDate = new Date(Date.now() - 60 * 60 * 1000);

  const mockOffer = {
    id: 'offer-1',
    shipmentId: 'ship-1',
    driverId: 'dp-1',
    status: OfferStatus.PENDING,
    versions: [{ id: 'ov-1', expiresAt: futureDate }],
    shipment: {
      id: 'ship-1',
      userId: 'up-1',
      status: ShipmentStatus.PENDING,
      driverId: null,
    },
  };

  let txMock: Record<string, any>;

  beforeEach(async () => {
    txMock = {
      chat: { upsert: vi.fn().mockResolvedValue({}) },
      offer: {
        update: vi.fn(),
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
      offerVersion: {
        create: vi.fn(),
        findFirst: vi.fn(),
        update: vi.fn(),
      },
      shipment: {
        updateMany: vi.fn(),
        findUniqueOrThrow: vi.fn(),
      },
    };

    prisma = {
      driverProfile: { findUnique: vi.fn() },
      userProfile: { findUnique: vi.fn() },
      offer: {
        findUnique: vi.fn(),
        findMany: vi.fn(),
        update: vi.fn(),
      },
      $transaction: vi.fn((cb: (tx: any) => Promise<any>) => cb(txMock)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OffersService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<OffersService>(OffersService);
  });

  // ─── getDriverOffers ─────────────────────────────────────────

  describe('getDriverOffers', () => {
    it('should return offers for a valid driver', async () => {
      prisma.driverProfile.findUnique.mockResolvedValue(mockDriver);
      prisma.offer.findMany.mockResolvedValue([mockOffer]);

      const result = await service.getDriverOffers('acc-driver-1');

      expect(result).toHaveLength(1);
      expect(prisma.offer.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { driverId: 'dp-1' },
        }),
      );
    });

    it('strips handover codes from the shipments embedded in a driver\'s offers', async () => {
      prisma.driverProfile.findUnique.mockResolvedValue(mockDriver);
      prisma.offer.findMany.mockResolvedValue([
        { ...mockOffer, shipment: { ...mockOffer.shipment, otpPickup: '123456', otpDelivery: '654321', otpFailedAttempts: 2 } },
      ]);
      const [offer]: any[] = await service.getDriverOffers('acc-driver-1');
      expect(offer.shipment.id).toBe('ship-1');
      expect(offer.shipment).not.toHaveProperty('otpPickup');
      expect(offer.shipment).not.toHaveProperty('otpDelivery');
      expect(offer.shipment).not.toHaveProperty('otpFailedAttempts');
      expect(JSON.stringify(offer)).not.toMatch(/123456|654321/);
    });

    it('should throw ForbiddenException for non-driver accounts', async () => {
      prisma.driverProfile.findUnique.mockResolvedValue(null);

      await expect(service.getDriverOffers('acc-user-1')).rejects.toThrow(ForbiddenException);
    });
  });

  // ─── driverCounterOffer ──────────────────────────────────────

  describe('driverCounterOffer', () => {
    it('should create a counter-offer version with COUNTERED status', async () => {
      prisma.driverProfile.findUnique.mockResolvedValue(mockDriver);
      prisma.offer.findUnique.mockResolvedValue(mockOffer);
      txMock.offer.update.mockResolvedValue({});
      txMock.offerVersion.create.mockResolvedValue({
        id: 'ov-1',
        amount: 500000,
        proposedBy: Role.DRIVER,
      });

      const result = await service.driverCounterOffer('acc-driver-1', 'offer-1', 500000, 'Need more');

      expect(txMock.offer.update).toHaveBeenCalledWith({
        where: { id: 'offer-1' },
        data: { status: OfferStatus.COUNTERED },
      });
      expect(txMock.offerVersion.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            offerId: 'offer-1',
            amount: 500000,
            terms: 'Need more',
            proposedBy: Role.DRIVER,
          }),
        }),
      );
    });

    it('should set 15-minute expiry on counter-offer version', async () => {
      prisma.driverProfile.findUnique.mockResolvedValue(mockDriver);
      prisma.offer.findUnique.mockResolvedValue(mockOffer);
      txMock.offer.update.mockResolvedValue({});
      txMock.offerVersion.create.mockResolvedValue({});

      const before = Date.now();
      await service.driverCounterOffer('acc-driver-1', 'offer-1', 500000);
      const after = Date.now();

      const call = txMock.offerVersion.create.mock.calls[0][0];
      const expiresAt = new Date(call.data.expiresAt).getTime();
      // 15 minutes = 900,000 ms, allow 5s tolerance
      expect(expiresAt).toBeGreaterThanOrEqual(before + 14 * 60000);
      expect(expiresAt).toBeLessThanOrEqual(after + 16 * 60000);
    });

    it('should reject counter-offer from non-owner driver', async () => {
      prisma.driverProfile.findUnique.mockResolvedValue({ id: 'dp-other', accountId: 'acc-other' });
      prisma.offer.findUnique.mockResolvedValue(mockOffer); // driverId = dp-1

      await expect(
        service.driverCounterOffer('acc-other', 'offer-1', 500000),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should reject counter-offer from non-driver account', async () => {
      prisma.driverProfile.findUnique.mockResolvedValue(null);

      await expect(
        service.driverCounterOffer('acc-user-1', 'offer-1', 500000),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  // ─── driverAcceptOffer ───────────────────────────────────────

  describe('driverAcceptOffer', () => {
    it('should atomically assign driver and accept offer', async () => {
      prisma.driverProfile.findUnique.mockResolvedValue(mockDriver);
      prisma.offer.findUnique.mockResolvedValue(mockOffer);
      txMock.shipment.updateMany.mockResolvedValue({ count: 1 });
      txMock.offer.update.mockResolvedValue({});
      txMock.offerVersion.update.mockResolvedValue({});
      txMock.shipment.findUniqueOrThrow.mockResolvedValue({
        ...mockOffer.shipment,
        status: ShipmentStatus.ACCEPTED,
        driverId: 'dp-1',
      });

      const result = await service.driverAcceptOffer('acc-driver-1', 'offer-1');

      expect(result.status).toBe(ShipmentStatus.ACCEPTED);
      expect(txMock.shipment.updateMany).toHaveBeenCalledWith({
        where: { id: 'ship-1', status: ShipmentStatus.PENDING, driverId: null },
        data: { status: ShipmentStatus.ACCEPTED, driverId: 'dp-1', otpPickup: expect.stringMatching(/^\d{6}$/), otpDelivery: expect.stringMatching(/^\d{6}$/), otpFailedAttempts: 0 },
      });
    });

    it('creates the shipment chat in the same transaction as the assignment', async () => {
      prisma.driverProfile.findUnique.mockResolvedValue(mockDriver);
      prisma.offer.findUnique.mockResolvedValue(mockOffer);
      txMock.shipment.updateMany.mockResolvedValue({ count: 1 });
      txMock.offer.update.mockResolvedValue({});
      txMock.offerVersion.update.mockResolvedValue({});
      txMock.shipment.findUniqueOrThrow.mockResolvedValue({ id: 'ship-1', status: ShipmentStatus.ACCEPTED });
      await service.driverAcceptOffer('acc-driver-1', 'offer-1');
      expect(txMock.chat.upsert).toHaveBeenCalledWith({ where: { shipmentId: 'ship-1' }, create: { shipmentId: 'ship-1' }, update: {} });
    });

    it('creates no chat when another driver already won the shipment', async () => {
      prisma.driverProfile.findUnique.mockResolvedValue(mockDriver);
      prisma.offer.findUnique.mockResolvedValue(mockOffer);
      txMock.shipment.updateMany.mockResolvedValue({ count: 0 });
      await expect(service.driverAcceptOffer('acc-driver-1', 'offer-1')).rejects.toThrow();
      expect(txMock.chat.upsert).not.toHaveBeenCalled();
    });

    it('never returns the handover codes to the accepting driver', async () => {
      prisma.driverProfile.findUnique.mockResolvedValue(mockDriver);
      prisma.offer.findUnique.mockResolvedValue(mockOffer);
      txMock.shipment.updateMany.mockResolvedValue({ count: 1 });
      txMock.offer.update.mockResolvedValue({});
      txMock.offerVersion.update.mockResolvedValue({});
      txMock.shipment.findUniqueOrThrow.mockResolvedValue({ id: 'ship-1', status: ShipmentStatus.ACCEPTED, otpPickup: '111111', otpDelivery: '222222', otpFailedAttempts: 0 });
      const result: any = await service.driverAcceptOffer('acc-driver-1', 'offer-1');
      expect(result.otpPickup).toBeUndefined();
      expect(result.otpDelivery).toBeUndefined();
      expect(JSON.stringify(result)).not.toMatch(/111111|222222/);
    });

    it('should reject acceptance from non-owner driver', async () => {
      prisma.driverProfile.findUnique.mockResolvedValue({ id: 'dp-other', accountId: 'acc-other' });
      prisma.offer.findUnique.mockResolvedValue(mockOffer);

      await expect(
        service.driverAcceptOffer('acc-other', 'offer-1'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should reject if offer is already accepted', async () => {
      prisma.driverProfile.findUnique.mockResolvedValue(mockDriver);
      prisma.offer.findUnique.mockResolvedValue({
        ...mockOffer,
        status: OfferStatus.ACCEPTED,
      });

      await expect(
        service.driverAcceptOffer('acc-driver-1', 'offer-1'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject if offer version is expired', async () => {
      prisma.driverProfile.findUnique.mockResolvedValue(mockDriver);
      prisma.offer.findUnique.mockResolvedValue({
        ...mockOffer,
        versions: [{ id: 'ov-1', expiresAt: pastDate }],
      });

      await expect(
        service.driverAcceptOffer('acc-driver-1', 'offer-1'),
      ).rejects.toThrow('expired');
    });

    it('should reject concurrent acceptance (shipment already assigned)', async () => {
      prisma.driverProfile.findUnique.mockResolvedValue(mockDriver);
      prisma.offer.findUnique.mockResolvedValue(mockOffer);
      txMock.shipment.updateMany.mockResolvedValue({ count: 0 });

      await expect(
        service.driverAcceptOffer('acc-driver-1', 'offer-1'),
      ).rejects.toThrow(BadRequestException);
    });
  });

  // ─── userAcceptOffer — Atomic Single-Winner ──────────────────

  describe('userAcceptOffer', () => {
    it('creates the shipment chat when the customer accepts an offer too', async () => {
      prisma.userProfile.findUnique.mockResolvedValue(mockUserProfile);
      prisma.offer.findUnique.mockResolvedValue(mockOffer);
      txMock.shipment.updateMany.mockResolvedValue({ count: 1 });
      txMock.offer.update.mockResolvedValue({});
      txMock.offerVersion.update.mockResolvedValue({});
      txMock.shipment.findUniqueOrThrow.mockResolvedValue({ id: 'ship-1', status: ShipmentStatus.ACCEPTED });
      await service.userAcceptOffer('acc-user-1', 'offer-1');
      expect(txMock.chat.upsert).toHaveBeenCalledWith({ where: { shipmentId: 'ship-1' }, create: { shipmentId: 'ship-1' }, update: {} });
    });

    it('should atomically assign driver and accept offer (single winner)', async () => {
      prisma.userProfile.findUnique.mockResolvedValue(mockUserProfile);
      prisma.offer.findUnique.mockResolvedValue(mockOffer);
      txMock.shipment.updateMany.mockResolvedValue({ count: 1 });
      txMock.shipment.findUniqueOrThrow.mockResolvedValue({
        ...mockOffer.shipment,
        status: ShipmentStatus.ACCEPTED,
        driverId: 'dp-1',
      });
      txMock.offer.update.mockResolvedValue({});
      txMock.offerVersion.findFirst.mockResolvedValue({ id: 'ov-1' });
      txMock.offerVersion.update.mockResolvedValue({});

      const result = await service.userAcceptOffer('acc-user-1', 'offer-1');

      expect(result.status).toBe(ShipmentStatus.ACCEPTED);
      expect(result.driverId).toBe('dp-1');

      // Verify atomic WHERE clause for single-winner
      expect(txMock.shipment.updateMany).toHaveBeenCalledWith({
        where: {
          id: 'ship-1',
          status: ShipmentStatus.PENDING,
          driverId: null,
        },
        data: {
          status: ShipmentStatus.ACCEPTED,
          driverId: 'dp-1',
          otpPickup: expect.stringMatching(/^\d{6}$/),
          otpDelivery: expect.stringMatching(/^\d{6}$/),
          otpFailedAttempts: 0,
        },
      });
    });

    it('should reject if shipment is already assigned (concurrent acceptance)', async () => {
      prisma.userProfile.findUnique.mockResolvedValue(mockUserProfile);
      prisma.offer.findUnique.mockResolvedValue(mockOffer);
      txMock.shipment.updateMany.mockResolvedValue({ count: 0 }); // Already taken

      await expect(
        service.userAcceptOffer('acc-user-1', 'offer-1'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject acceptance from non-owner user', async () => {
      prisma.userProfile.findUnique.mockResolvedValue({ id: 'up-other', accountId: 'acc-other' });
      prisma.offer.findUnique.mockResolvedValue(mockOffer); // shipment.userId = 'up-1'

      await expect(
        service.userAcceptOffer('acc-other', 'offer-1'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should reject acceptance from non-user account', async () => {
      prisma.userProfile.findUnique.mockResolvedValue(null);

      await expect(
        service.userAcceptOffer('acc-driver-1', 'offer-1'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should mark latest offer version as accepted', async () => {
      prisma.userProfile.findUnique.mockResolvedValue(mockUserProfile);
      prisma.offer.findUnique.mockResolvedValue(mockOffer);
      txMock.shipment.updateMany.mockResolvedValue({ count: 1 });
      txMock.shipment.findUniqueOrThrow.mockResolvedValue({
        ...mockOffer.shipment,
        status: ShipmentStatus.ACCEPTED,
        driverId: 'dp-1',
      });
      txMock.offer.update.mockResolvedValue({});
      txMock.offerVersion.update.mockResolvedValue({});

      await service.userAcceptOffer('acc-user-1', 'offer-1');

      expect(txMock.offerVersion.update).toHaveBeenCalledWith({
        where: { id: 'ov-1' },
        data: { isAccepted: true },
      });
    });

    it('should reject sibling offers upon acceptance', async () => {
      prisma.userProfile.findUnique.mockResolvedValue(mockUserProfile);
      prisma.offer.findUnique.mockResolvedValue(mockOffer);
      txMock.shipment.updateMany.mockResolvedValue({ count: 1 });
      txMock.shipment.findUniqueOrThrow.mockResolvedValue({
        ...mockOffer.shipment,
        status: ShipmentStatus.ACCEPTED,
        driverId: 'dp-1',
      });
      txMock.offer.update.mockResolvedValue({});
      txMock.offerVersion.update.mockResolvedValue({});

      await service.userAcceptOffer('acc-user-1', 'offer-1');

      expect(txMock.offer.updateMany).toHaveBeenCalledWith({
        where: {
          shipmentId: 'ship-1',
          id: { not: 'offer-1' },
          status: { in: [OfferStatus.PENDING, OfferStatus.COUNTERED] },
        },
        data: { status: OfferStatus.REJECTED },
      });
    });

    it('should reject expired offer version', async () => {
      prisma.userProfile.findUnique.mockResolvedValue(mockUserProfile);
      const expiredOffer = {
        ...mockOffer,
        versions: [{ id: 'ov-expired', expiresAt: pastDate }],
      };
      prisma.offer.findUnique.mockResolvedValue(expiredOffer);

      await expect(
        service.userAcceptOffer('acc-user-1', 'offer-1'),
      ).rejects.toThrow('expired');
    });

    it('should reject offer in non-actionable state (ACCEPTED)', async () => {
      prisma.userProfile.findUnique.mockResolvedValue(mockUserProfile);
      prisma.offer.findUnique.mockResolvedValue({
        ...mockOffer,
        status: OfferStatus.ACCEPTED,
      });

      await expect(
        service.userAcceptOffer('acc-user-1', 'offer-1'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject offer in non-actionable state (REJECTED)', async () => {
      prisma.userProfile.findUnique.mockResolvedValue(mockUserProfile);
      prisma.offer.findUnique.mockResolvedValue({
        ...mockOffer,
        status: OfferStatus.REJECTED,
      });

      await expect(
        service.userAcceptOffer('acc-user-1', 'offer-1'),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
