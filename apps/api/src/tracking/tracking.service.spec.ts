import { Test, TestingModule } from '@nestjs/testing';
import { TrackingService } from './tracking.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ForbiddenException, NotFoundException, BadRequestException } from '@nestjs/common';

describe('TrackingService', () => {
  let service: TrackingService;
  let prisma: Record<string, any>;

  const mockDriverProfile = { id: 'dp-1', accountId: 'acc-driver-1' };
  const mockUserProfile = { id: 'up-1', accountId: 'acc-user-1' };

  const mockShipment = {
    id: 'ship-1',
    driverId: 'dp-1',
    otpPickup: '1234',
    otpDelivery: '5678',
    user: mockUserProfile,
    driver: mockDriverProfile,
  };

  beforeEach(async () => {
    prisma = {
      driverProfile: { findUnique: vi.fn() },
      shipment: { findUnique: vi.fn() },
      locationEvent: {
        create: vi.fn(),
        findFirst: vi.fn(),
      },
      proofOfPickup: {
        findUnique: vi.fn(),
        create: vi.fn(),
      },
      proofOfDelivery: {
        findUnique: vi.fn(),
        create: vi.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TrackingService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<TrackingService>(TrackingService);
  });

  // ─── saveLocation ────────────────────────────────────────────

  describe('saveLocation', () => {
    it('should save a location event for an authorized driver', async () => {
      prisma.driverProfile.findUnique.mockResolvedValue(mockDriverProfile);
      prisma.shipment.findUnique.mockResolvedValue(mockShipment);
      prisma.locationEvent.create.mockResolvedValue({
        id: 'loc-1',
        lat: 24.86,
        lng: 67.00,
      });

      const result = await service.saveLocation('acc-driver-1', 'ship-1', {
        lat: 24.86,
        lng: 67.00,
        heading: 90,
        speed: 45.5,
        accuracy: 10,
      });

      expect(result).toBeDefined();
      expect(prisma.locationEvent.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            shipmentId: 'ship-1',
            driverId: 'dp-1',
            lat: 24.86,
            lng: 67.00,
            heading: 90,
            speed: 45.5,
            accuracy: 10,
          }),
        }),
      );
    });

    it('should return null for non-driver accounts (silent fail)', async () => {
      prisma.driverProfile.findUnique.mockResolvedValue(null);

      const result = await service.saveLocation('acc-user-1', 'ship-1', { lat: 0, lng: 0 });

      expect(result).toBeNull();
      expect(prisma.locationEvent.create).not.toHaveBeenCalled();
    });

    it('should return null if driver is not assigned to shipment', async () => {
      const otherDriver = { id: 'dp-other', accountId: 'acc-other' };
      prisma.driverProfile.findUnique.mockResolvedValue(otherDriver);
      prisma.shipment.findUnique.mockResolvedValue(mockShipment); // driverId = dp-1

      const result = await service.saveLocation('acc-other', 'ship-1', { lat: 0, lng: 0 });

      expect(result).toBeNull();
    });

    it('should return null for unknown shipment', async () => {
      prisma.driverProfile.findUnique.mockResolvedValue(mockDriverProfile);
      prisma.shipment.findUnique.mockResolvedValue(null);

      const result = await service.saveLocation('acc-driver-1', 'ship-X', { lat: 0, lng: 0 });

      expect(result).toBeNull();
    });
  });

  // ─── getLatestLocation ───────────────────────────────────────

  describe('getLatestLocation', () => {
    it('should return latest location for authorized user', async () => {
      prisma.shipment.findUnique.mockResolvedValue(mockShipment);
      prisma.locationEvent.findFirst.mockResolvedValue({
        id: 'loc-1',
        lat: 24.86,
        lng: 67.00,
      });

      const result = await service.getLatestLocation('acc-user-1', 'ship-1');

      expect(result).toBeDefined();
      expect(prisma.locationEvent.findFirst).toHaveBeenCalledWith({
        where: { shipmentId: 'ship-1' },
        orderBy: { timestamp: 'desc' },
      });
    });

    it('should return latest location for assigned driver', async () => {
      prisma.shipment.findUnique.mockResolvedValue(mockShipment);
      prisma.locationEvent.findFirst.mockResolvedValue({ id: 'loc-1' });

      const result = await service.getLatestLocation('acc-driver-1', 'ship-1');
      expect(result).toBeDefined();
    });

    it('should throw ForbiddenException for unauthorized viewer (privacy)', async () => {
      prisma.shipment.findUnique.mockResolvedValue(mockShipment);

      await expect(
        service.getLatestLocation('acc-random', 'ship-1'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw NotFoundException for unknown shipment', async () => {
      prisma.shipment.findUnique.mockResolvedValue(null);

      await expect(
        service.getLatestLocation('acc-user-1', 'ship-X'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  // ─── submitProofOfPickup ─────────────────────────────────────

  describe('submitProofOfPickup', () => {
    it('should submit proof of pickup with valid OTP', async () => {
      prisma.shipment.findUnique.mockResolvedValue(mockShipment);
      prisma.proofOfPickup.findUnique.mockResolvedValue(null);
      prisma.proofOfPickup.create.mockResolvedValue({ id: 'pop-1' });

      const result = await service.submitProofOfPickup('acc-driver-1', 'ship-1', {
        otpProvided: '1234',
        photos: ['https://example.com/photo.jpg'],
        notes: 'All good',
      });

      expect(result).toBeDefined();
      expect(prisma.proofOfPickup.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            shipmentId: 'ship-1',
            otpUsed: true,
            otpProvided: '1234',
          }),
        }),
      );
    });

    it('should reject proof of pickup with invalid OTP', async () => {
      prisma.shipment.findUnique.mockResolvedValue(mockShipment);
      prisma.proofOfPickup.findUnique.mockResolvedValue(null);

      await expect(
        service.submitProofOfPickup('acc-driver-1', 'ship-1', { otpProvided: '0000' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should accept without OTP if shipment has no OTP set', async () => {
      const noOtpShipment = { ...mockShipment, otpPickup: null };
      prisma.shipment.findUnique.mockResolvedValue(noOtpShipment);
      prisma.proofOfPickup.findUnique.mockResolvedValue(null);
      prisma.proofOfPickup.create.mockResolvedValue({ id: 'pop-1' });

      const result = await service.submitProofOfPickup('acc-driver-1', 'ship-1', {});

      expect(result).toBeDefined();
    });

    it('should reject duplicate proof of pickup', async () => {
      prisma.shipment.findUnique.mockResolvedValue(mockShipment);
      prisma.proofOfPickup.findUnique.mockResolvedValue({ id: 'pop-existing' });

      await expect(
        service.submitProofOfPickup('acc-driver-1', 'ship-1', { otpProvided: '1234' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject proof from unauthorized driver', async () => {
      prisma.shipment.findUnique.mockResolvedValue(mockShipment);

      await expect(
        service.submitProofOfPickup('acc-other-driver', 'ship-1', { otpProvided: '1234' }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  // ─── submitProofOfDelivery ───────────────────────────────────

  describe('submitProofOfDelivery', () => {
    it('should submit proof of delivery with valid OTP', async () => {
      prisma.shipment.findUnique.mockResolvedValue(mockShipment);
      prisma.proofOfDelivery.findUnique.mockResolvedValue(null);
      prisma.proofOfDelivery.create.mockResolvedValue({ id: 'pod-1' });

      const result = await service.submitProofOfDelivery('acc-driver-1', 'ship-1', {
        otpProvided: '5678',
        photos: ['https://example.com/delivery.jpg'],
        signatureUrl: 'https://example.com/sig.png',
      });

      expect(result).toBeDefined();
      expect(prisma.proofOfDelivery.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            otpUsed: true,
            otpProvided: '5678',
            signatureUrl: 'https://example.com/sig.png',
          }),
        }),
      );
    });

    it('should reject delivery proof with invalid OTP', async () => {
      prisma.shipment.findUnique.mockResolvedValue(mockShipment);
      prisma.proofOfDelivery.findUnique.mockResolvedValue(null);

      await expect(
        service.submitProofOfDelivery('acc-driver-1', 'ship-1', { otpProvided: '0000' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject duplicate proof of delivery', async () => {
      prisma.shipment.findUnique.mockResolvedValue(mockShipment);
      prisma.proofOfDelivery.findUnique.mockResolvedValue({ id: 'pod-existing' });

      await expect(
        service.submitProofOfDelivery('acc-driver-1', 'ship-1', { otpProvided: '5678' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject from unauthorized driver', async () => {
      prisma.shipment.findUnique.mockResolvedValue(mockShipment);

      await expect(
        service.submitProofOfDelivery('acc-other-driver', 'ship-1', { otpProvided: '5678' }),
      ).rejects.toThrow(ForbiddenException);
    });
  });
});
