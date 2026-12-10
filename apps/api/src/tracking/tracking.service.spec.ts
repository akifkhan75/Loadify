import { encryptHandoverCode } from '../common/security/shipment-secrets.js';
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
    status: 'IN_TRANSIT',
    otpPickup: '123456',
    otpDelivery: '567890',
    otpFailedAttempts: 0,
    user: mockUserProfile,
    driver: mockDriverProfile,
  };

  beforeEach(async () => {
    prisma = {
      driverProfile: { findUnique: vi.fn() },
      shipment: { findUnique: vi.fn(), updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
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

  describe('live-tracking window and input validation', () => {
    beforeEach(() => {
      prisma.driverProfile.findUnique.mockResolvedValue(mockDriverProfile);
    });

    it.each(['ACCEPTED', 'DISPATCHED', 'ARRIVED', 'LOADING', 'IN_TRANSIT'])('records locations while %s', async (status) => {
      prisma.shipment.findUnique.mockResolvedValue({ ...mockShipment, status });
      prisma.locationEvent.create.mockResolvedValue({ id: 'l' });
      expect(await service.saveLocation('acc-driver-1', 'ship-1', { lat: 24.8, lng: 67 })).toEqual({ id: 'l' });
    });

    it.each(['PENDING', 'DELIVERED', 'CANCELLED', 'FAILED'])('refuses to record locations when %s', async (status) => {
      prisma.shipment.findUnique.mockResolvedValue({ ...mockShipment, status });
      expect(await service.saveLocation('acc-driver-1', 'ship-1', { lat: 24.8, lng: 67 })).toBeNull();
      expect(prisma.locationEvent.create).not.toHaveBeenCalled();
    });

    it.each([
      [{ lat: 91, lng: 0 }],
      [{ lat: -91, lng: 0 }],
      [{ lat: 0, lng: 181 }],
      [{ lat: 0, lng: -181 }],
      [{ lat: NaN, lng: 0 }],
      [{ lat: '24', lng: 0 }],
      [{ lat: 0 }],
      [null],
    ])('rejects invalid coordinates %j without touching the database', async (loc) => {
      expect(await service.saveLocation('acc-driver-1', 'ship-1', loc)).toBeNull();
      expect(prisma.driverProfile.findUnique).not.toHaveBeenCalled();
    });

    it('drops non-numeric optional telemetry fields', async () => {
      prisma.shipment.findUnique.mockResolvedValue(mockShipment);
      prisma.locationEvent.create.mockResolvedValue({});
      await service.saveLocation('acc-driver-1', 'ship-1', { lat: 1, lng: 2, heading: 'x', speed: 5, accuracy: NaN });
      expect(prisma.locationEvent.create.mock.calls[0][0].data).toMatchObject({ heading: undefined, speed: 5, accuracy: undefined });
    });

    it.each(['DELIVERED', 'CANCELLED', 'FAILED', 'PENDING'])('hides the last location from participants once %s', async (status) => {
      prisma.shipment.findUnique.mockResolvedValue({ ...mockShipment, status });
      await expect(service.getLatestLocation('acc-user-1', 'ship-1')).rejects.toThrow('not active');
      await expect(service.getLatestLocation('acc-driver-1', 'ship-1')).rejects.toThrow(ForbiddenException);
      expect(prisma.locationEvent.findFirst).not.toHaveBeenCalled();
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

  describe('stored file URLs in proofs', () => {
    const unsafe = ['javascript:alert(1)', 'http://127.0.0.1/x', 'file:///etc/passwd', 'not a url'];

    it.each(unsafe)('rejects unsafe pickup photo %s without writing', async (u) => {
      prisma.shipment.findUnique.mockResolvedValue(mockShipment);
      prisma.proofOfPickup.findUnique.mockResolvedValue(null);
      await expect(service.submitProofOfPickup('acc-driver-1', 'ship-1', { otpProvided: '123456', photos: [u] })).rejects.toThrow(BadRequestException);
      expect(prisma.proofOfPickup.create).not.toHaveBeenCalled();
    });

    it.each(unsafe)('rejects unsafe delivery photo/signature %s without writing', async (u) => {
      prisma.shipment.findUnique.mockResolvedValue(mockShipment);
      prisma.proofOfDelivery.findUnique.mockResolvedValue(null);
      await expect(service.submitProofOfDelivery('acc-driver-1', 'ship-1', { otpProvided: '567890', photos: [u] })).rejects.toThrow(BadRequestException);
      await expect(service.submitProofOfDelivery('acc-driver-1', 'ship-1', { otpProvided: '567890', signatureUrl: u })).rejects.toThrow(BadRequestException);
      expect(prisma.proofOfDelivery.create).not.toHaveBeenCalled();
    });

    it('stores validated (trimmed) URLs and local storage paths', async () => {
      prisma.shipment.findUnique.mockResolvedValue(mockShipment);
      prisma.proofOfDelivery.findUnique.mockResolvedValue(null);
      prisma.proofOfDelivery.create.mockResolvedValue({});
      await service.submitProofOfDelivery('acc-driver-1', 'ship-1', {
        otpProvided: '567890',
        photos: [' https://cdn.example.com/a.jpg ', '/uploads/b.jpg'],
        signatureUrl: '/uploads/sig.png',
      });
      expect(prisma.proofOfDelivery.create.mock.calls[0][0].data).toMatchObject({
        photos: ['https://cdn.example.com/a.jpg', '/uploads/b.jpg'],
        signatureUrl: '/uploads/sig.png',
      });
    });

    it('still checks authorization before looking at the URLs', async () => {
      prisma.shipment.findUnique.mockResolvedValue(mockShipment);
      await expect(service.submitProofOfPickup('acc-other', 'ship-1', { photos: ['javascript:x'] })).rejects.toThrow(ForbiddenException);
    });
  });

  // ─── submitProofOfPickup ─────────────────────────────────────

  describe('encrypted handover codes', () => {
    it('verifies against an encrypted stored code, and never persists the code the driver typed', async () => {
      const enc = encryptHandoverCode('424242', 'ship-1', 'otpPickup');
      prisma.shipment.findUnique.mockResolvedValue({ ...mockShipment, otpPickup: enc });
      prisma.proofOfPickup.findUnique.mockResolvedValue(null);
      prisma.proofOfPickup.create.mockResolvedValue({});
      await service.submitProofOfPickup('acc-driver-1', 'ship-1', { otpProvided: '424242' });
      expect(prisma.proofOfPickup.create.mock.calls[0][0].data).not.toHaveProperty('otpProvided');
      await expect(service.submitProofOfPickup('acc-driver-1', 'ship-1', { otpProvided: '000000' })).rejects.toThrow('Invalid OTP');
    });

    it('a ciphertext moved to another shipment never verifies', async () => {
      const enc = encryptHandoverCode('424242', 'some-other-shipment', 'otpPickup');
      prisma.shipment.findUnique.mockResolvedValue({ ...mockShipment, otpPickup: enc });
      prisma.proofOfPickup.findUnique.mockResolvedValue(null);
      await expect(service.submitProofOfPickup('acc-driver-1', 'ship-1', { otpProvided: '424242' })).rejects.toThrow();
      expect(prisma.proofOfPickup.create).not.toHaveBeenCalled();
    });
  });

  describe('submitProofOfPickup', () => {
    it('should submit proof of pickup with valid OTP', async () => {
      prisma.shipment.findUnique.mockResolvedValue(mockShipment);
      prisma.proofOfPickup.findUnique.mockResolvedValue(null);
      prisma.proofOfPickup.create.mockResolvedValue({ id: 'pop-1' });

      const result = await service.submitProofOfPickup('acc-driver-1', 'ship-1', {
        otpProvided: '123456',
        photos: ['https://example.com/photo.jpg'],
        notes: 'All good',
      });

      expect(result).toBeDefined();
      expect(prisma.proofOfPickup.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            shipmentId: 'ship-1',
            otpUsed: true,
          }),
        }),
      );
    });

    it('should reject proof of pickup with invalid OTP', async () => {
      prisma.shipment.findUnique.mockResolvedValue(mockShipment);
      prisma.proofOfPickup.findUnique.mockResolvedValue(null);

      await expect(
        service.submitProofOfPickup('acc-driver-1', 'ship-1', { otpProvided: '000000' }),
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
        service.submitProofOfPickup('acc-driver-1', 'ship-1', { otpProvided: '123456' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject proof from unauthorized driver', async () => {
      prisma.shipment.findUnique.mockResolvedValue(mockShipment);

      await expect(
        service.submitProofOfPickup('acc-other-driver', 'ship-1', { otpProvided: '123456' }),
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
        otpProvided: '567890',
        photos: ['https://example.com/delivery.jpg'],
        signatureUrl: 'https://example.com/sig.png',
      });

      expect(result).toBeDefined();
      expect(prisma.proofOfDelivery.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            otpUsed: true,
            signatureUrl: 'https://example.com/sig.png',
          }),
        }),
      );
    });

    it('should reject delivery proof with invalid OTP', async () => {
      prisma.shipment.findUnique.mockResolvedValue(mockShipment);
      prisma.proofOfDelivery.findUnique.mockResolvedValue(null);

      await expect(
        service.submitProofOfDelivery('acc-driver-1', 'ship-1', { otpProvided: '000000' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject duplicate proof of delivery', async () => {
      prisma.shipment.findUnique.mockResolvedValue(mockShipment);
      prisma.proofOfDelivery.findUnique.mockResolvedValue({ id: 'pod-existing' });

      await expect(
        service.submitProofOfDelivery('acc-driver-1', 'ship-1', { otpProvided: '567890' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject from unauthorized driver', async () => {
      prisma.shipment.findUnique.mockResolvedValue(mockShipment);

      await expect(
        service.submitProofOfDelivery('acc-other-driver', 'ship-1', { otpProvided: '567890' }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('handover code verification', () => {
    beforeEach(() => {
      prisma.shipment.findUnique.mockResolvedValue(mockShipment);
      prisma.proofOfPickup.findUnique.mockResolvedValue(null);
      prisma.proofOfPickup.create.mockResolvedValue({ id: 'pop' });
      prisma.proofOfDelivery.findUnique.mockResolvedValue(null);
      prisma.proofOfDelivery.create.mockResolvedValue({ id: 'pod' });
    });

    it('claims an attempt before comparing, only while attempts remain, then resets on success', async () => {
      await service.submitProofOfPickup('acc-driver-1', 'ship-1', { otpProvided: '123456' });
      const [claim, reset] = prisma.shipment.updateMany.mock.calls.map((c: any) => c[0]);
      expect(claim).toEqual({ where: { id: 'ship-1', otpFailedAttempts: { lt: 5 } }, data: { otpFailedAttempts: { increment: 1 } } });
      expect(reset).toEqual({ where: { id: 'ship-1' }, data: { otpFailedAttempts: 0 } });
    });

    it('rejects a wrong code and keeps the consumed attempt (no reset)', async () => {
      await expect(service.submitProofOfDelivery('acc-driver-1', 'ship-1', { otpProvided: '000000' })).rejects.toThrow('Invalid OTP');
      expect(prisma.shipment.updateMany).toHaveBeenCalledTimes(1);
      expect(prisma.proofOfDelivery.create).not.toHaveBeenCalled();
    });

    it.each([undefined, '', '12345', '1234567', ' 123456', '123456 ', 123456 as any])('rejects a missing, malformed or wrong-length code (%j)', async (code) => {
      await expect(service.submitProofOfPickup('acc-driver-1', 'ship-1', { otpProvided: code })).rejects.toThrow('Invalid OTP');
      expect(prisma.proofOfPickup.create).not.toHaveBeenCalled();
    });

    it('does not accept the delivery code for pickup, or the pickup code for delivery', async () => {
      await expect(service.submitProofOfPickup('acc-driver-1', 'ship-1', { otpProvided: '567890' })).rejects.toThrow('Invalid OTP');
      await expect(service.submitProofOfDelivery('acc-driver-1', 'ship-1', { otpProvided: '123456' })).rejects.toThrow('Invalid OTP');
    });

    it('locks the handover once the attempt cap is reached, even for the correct code', async () => {
      prisma.shipment.updateMany.mockResolvedValueOnce({ count: 0 });
      await expect(service.submitProofOfDelivery('acc-driver-1', 'ship-1', { otpProvided: '567890' })).rejects.toThrow(ForbiddenException);
      expect(prisma.proofOfDelivery.create).not.toHaveBeenCalled();
    });

    it('lets parallel guesses consume attempts atomically (only the winners of the claim are compared)', async () => {
      let remaining = 5;
      prisma.shipment.updateMany.mockImplementation(async (a: any) => {
        if (a.data.otpFailedAttempts?.increment) {
          if (remaining > 0) { remaining--; return { count: 1 }; }
          return { count: 0 };
        }
        return { count: 1 };
      });
      const guesses = Array.from({ length: 20 }, (_, i) => service.submitProofOfDelivery('acc-driver-1', 'ship-1', { otpProvided: String(i).padStart(6, '1') }).then(() => 'ok', (e) => e.constructor.name));
      const outcomes = await Promise.all(guesses);
      expect(outcomes.filter((o) => o === 'BadRequestException')).toHaveLength(5);
      expect(outcomes.filter((o) => o === 'ForbiddenException')).toHaveLength(15);
    });

    it('requires no code for shipments assigned before codes were issued, and records that none was used', async () => {
      prisma.shipment.findUnique.mockResolvedValue({ ...mockShipment, otpPickup: null, otpDelivery: null });
      await service.submitProofOfPickup('acc-driver-1', 'ship-1', {});
      expect(prisma.shipment.updateMany).not.toHaveBeenCalled();
      expect(prisma.proofOfPickup.create.mock.calls[0][0].data.otpUsed).toBe(false);
    });
  });
});
