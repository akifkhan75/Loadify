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

  const mockOffer = {
    id: 'offer-1',
    shipmentId: 'ship-1',
    driverId: 'dp-1',
    status: OfferStatus.PENDING,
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
      offer: { update: vi.fn() },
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
    it('should mark offer as ACCEPTED', async () => {
      prisma.driverProfile.findUnique.mockResolvedValue(mockDriver);
      prisma.offer.findUnique.mockResolvedValue(mockOffer);
      prisma.offer.update.mockResolvedValue({ ...mockOffer, status: OfferStatus.ACCEPTED });

      const result = await service.driverAcceptOffer('acc-driver-1', 'offer-1');

      expect(result.status).toBe(OfferStatus.ACCEPTED);
    });

    it('should reject acceptance from non-owner driver', async () => {
      prisma.driverProfile.findUnique.mockResolvedValue({ id: 'dp-other', accountId: 'acc-other' });
      prisma.offer.findUnique.mockResolvedValue(mockOffer);

      await expect(
        service.driverAcceptOffer('acc-other', 'offer-1'),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  // ─── userAcceptOffer — Atomic Single-Winner ──────────────────

  describe('userAcceptOffer', () => {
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
      txMock.offerVersion.findFirst.mockResolvedValue({ id: 'ov-latest' });
      txMock.offerVersion.update.mockResolvedValue({});

      await service.userAcceptOffer('acc-user-1', 'offer-1');

      expect(txMock.offerVersion.update).toHaveBeenCalledWith({
        where: { id: 'ov-latest' },
        data: { isAccepted: true },
      });
    });
  });
});
