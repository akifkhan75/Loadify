import { Test, TestingModule } from '@nestjs/testing';
import { BookingsService } from './bookings.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { ShipmentStatus, Role } from '@prisma/client';

describe('BookingsService', () => {
  let service: BookingsService;
  let prisma: Record<string, any>;

  const mockUserProfile = { id: 'up-1', accountId: 'acc-user-1' };
  const mockDriverProfile = { id: 'dp-1', accountId: 'acc-driver-1' };

  const baseShipment = {
    id: 'ship-1',
    status: ShipmentStatus.ACCEPTED,
    userId: 'up-1',
    driverId: 'dp-1',
    user: mockUserProfile,
    driver: mockDriverProfile,
  };

  let txMock: Record<string, any>;

  beforeEach(async () => {
    txMock = {
      shipment: {
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        findUniqueOrThrow: vi.fn(),
      },
      shipmentEvent: { create: vi.fn() },
      outboxEvent: { create: vi.fn() },
    };

    prisma = {
      shipment: {
        findUnique: vi.fn(),
      },
      shipmentEvent: {
        findMany: vi.fn(),
      },
      $transaction: vi.fn((cb: (tx: any) => Promise<any>) => cb(txMock)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BookingsService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<BookingsService>(BookingsService);
  });

  // ─── State Machine Transitions ───────────────────────────────

  describe('transition — state machine', () => {
    it('should allow ACCEPTED → DISPATCHED', async () => {
      prisma.shipment.findUnique.mockResolvedValue(baseShipment);
      txMock.shipment.findUniqueOrThrow.mockResolvedValue({ ...baseShipment, status: ShipmentStatus.DISPATCHED });
      txMock.shipmentEvent.create.mockResolvedValue({});
      txMock.outboxEvent.create.mockResolvedValue({});

      const result = await service.transition('ship-1', 'acc-driver-1', Role.DRIVER, ShipmentStatus.DISPATCHED);

      expect(result.status).toBe(ShipmentStatus.DISPATCHED);
      expect(txMock.shipment.updateMany).toHaveBeenCalledWith({
        where: { id: 'ship-1', status: ShipmentStatus.ACCEPTED },
        data: { status: ShipmentStatus.DISPATCHED },
      });
      expect(txMock.shipmentEvent.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            shipmentId: 'ship-1',
            status: ShipmentStatus.DISPATCHED,
            actorRole: Role.DRIVER,
          }),
        }),
      );
    });

    it('never returns handover codes from a transition (drivers perform most transitions)', async () => {
      prisma.shipment.findUnique.mockResolvedValue(baseShipment);
      txMock.shipment.findUniqueOrThrow.mockResolvedValue({ ...baseShipment, status: ShipmentStatus.DISPATCHED, otpPickup: '123456', otpDelivery: '654321', otpFailedAttempts: 1 });
      txMock.shipmentEvent.create.mockResolvedValue({});
      txMock.outboxEvent.create.mockResolvedValue({});

      const result: any = await service.transition('ship-1', 'acc-driver-1', Role.DRIVER, ShipmentStatus.DISPATCHED);

      expect(result.status).toBe(ShipmentStatus.DISPATCHED);
      expect(result).not.toHaveProperty('otpPickup');
      expect(result).not.toHaveProperty('otpDelivery');
      expect(JSON.stringify(result)).not.toMatch(/123456|654321/);
    });

    it('should allow DISPATCHED → ARRIVED', async () => {
      const dispatched = { ...baseShipment, status: ShipmentStatus.DISPATCHED };
      prisma.shipment.findUnique.mockResolvedValue(dispatched);
      txMock.shipment.findUniqueOrThrow.mockResolvedValue({ ...dispatched, status: ShipmentStatus.ARRIVED });
      txMock.shipmentEvent.create.mockResolvedValue({});
      txMock.outboxEvent.create.mockResolvedValue({});

      const result = await service.transition('ship-1', 'acc-driver-1', Role.DRIVER, ShipmentStatus.ARRIVED);
      expect(result.status).toBe(ShipmentStatus.ARRIVED);
    });

    it('should allow ARRIVED → LOADING', async () => {
      const arrived = { ...baseShipment, status: ShipmentStatus.ARRIVED };
      prisma.shipment.findUnique.mockResolvedValue(arrived);
      txMock.shipment.findUniqueOrThrow.mockResolvedValue({ ...arrived, status: ShipmentStatus.LOADING });
      txMock.shipmentEvent.create.mockResolvedValue({});
      txMock.outboxEvent.create.mockResolvedValue({});

      const result = await service.transition('ship-1', 'acc-driver-1', Role.DRIVER, ShipmentStatus.LOADING);
      expect(result.status).toBe(ShipmentStatus.LOADING);
    });

    it('refuses LOADING → IN_TRANSIT until the pickup handover has been verified', async () => {
      prisma.shipment.findUnique.mockResolvedValue({ ...baseShipment, status: ShipmentStatus.LOADING, proofOfPickup: null });
      await expect(
        service.transition('ship-1', 'acc-driver-1', Role.DRIVER, ShipmentStatus.IN_TRANSIT),
      ).rejects.toThrow('Proof of pickup must be submitted');
      expect(txMock.shipment.updateMany).not.toHaveBeenCalled();
    });

    it('should allow LOADING → IN_TRANSIT once proof of pickup exists', async () => {
      const loading = { ...baseShipment, status: ShipmentStatus.LOADING, proofOfPickup: { id: 'pop-1' } };
      prisma.shipment.findUnique.mockResolvedValue(loading);
      txMock.shipment.findUniqueOrThrow.mockResolvedValue({ ...loading, status: ShipmentStatus.IN_TRANSIT });
      txMock.shipmentEvent.create.mockResolvedValue({});
      txMock.outboxEvent.create.mockResolvedValue({});

      const result = await service.transition('ship-1', 'acc-driver-1', Role.DRIVER, ShipmentStatus.IN_TRANSIT);
      expect(result.status).toBe(ShipmentStatus.IN_TRANSIT);
    });

    it('should allow IN_TRANSIT → DELIVERED with proof of delivery', async () => {
      const inTransit = { ...baseShipment, status: ShipmentStatus.IN_TRANSIT, proofOfDelivery: { id: 'pod-1' } };
      prisma.shipment.findUnique.mockResolvedValue(inTransit);
      txMock.shipment.findUniqueOrThrow.mockResolvedValue({ ...inTransit, status: ShipmentStatus.DELIVERED });
      txMock.shipmentEvent.create.mockResolvedValue({});
      txMock.outboxEvent.create.mockResolvedValue({});

      const result = await service.transition('ship-1', 'acc-driver-1', Role.DRIVER, ShipmentStatus.DELIVERED);
      expect(result.status).toBe(ShipmentStatus.DELIVERED);
    });

    it('should reject DELIVERED without proof of delivery', async () => {
      const inTransit = { ...baseShipment, status: ShipmentStatus.IN_TRANSIT, proofOfDelivery: null };
      prisma.shipment.findUnique.mockResolvedValue(inTransit);

      await expect(
        service.transition('ship-1', 'acc-driver-1', Role.DRIVER, ShipmentStatus.DELIVERED),
      ).rejects.toThrow(BadRequestException);
    });

    it('should allow cancellation from ACCEPTED', async () => {
      prisma.shipment.findUnique.mockResolvedValue(baseShipment);
      txMock.shipment.findUniqueOrThrow.mockResolvedValue({ ...baseShipment, status: ShipmentStatus.CANCELLED });
      txMock.shipmentEvent.create.mockResolvedValue({});
      txMock.outboxEvent.create.mockResolvedValue({});

      const result = await service.transition('ship-1', 'acc-user-1', Role.USER, ShipmentStatus.CANCELLED, 'Changed mind');
      expect(result.status).toBe(ShipmentStatus.CANCELLED);
    });

    it('should allow FAILED from DISPATCHED', async () => {
      const dispatched = { ...baseShipment, status: ShipmentStatus.DISPATCHED };
      prisma.shipment.findUnique.mockResolvedValue(dispatched);
      txMock.shipment.findUniqueOrThrow.mockResolvedValue({ ...dispatched, status: ShipmentStatus.FAILED });
      txMock.shipmentEvent.create.mockResolvedValue({});
      txMock.outboxEvent.create.mockResolvedValue({});

      const result = await service.transition('ship-1', 'acc-driver-1', Role.DRIVER, ShipmentStatus.FAILED);
      expect(result.status).toBe(ShipmentStatus.FAILED);
    });

    it('should detect concurrent status change via atomic updateMany', async () => {
      prisma.shipment.findUnique.mockResolvedValue(baseShipment);
      txMock.shipment.updateMany.mockResolvedValue({ count: 0 });

      await expect(
        service.transition('ship-1', 'acc-driver-1', Role.DRIVER, ShipmentStatus.DISPATCHED),
      ).rejects.toThrow('Booking status has changed concurrently');
    });

    // Illegal transitions
    it('should reject ACCEPTED → DELIVERED (skip states)', async () => {
      prisma.shipment.findUnique.mockResolvedValue(baseShipment);

      await expect(
        service.transition('ship-1', 'acc-driver-1', Role.DRIVER, ShipmentStatus.DELIVERED),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject ACCEPTED → IN_TRANSIT (skip states)', async () => {
      prisma.shipment.findUnique.mockResolvedValue(baseShipment);

      await expect(
        service.transition('ship-1', 'acc-driver-1', Role.DRIVER, ShipmentStatus.IN_TRANSIT),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject IN_TRANSIT → CANCELLED (no cancel after departure)', async () => {
      const inTransit = { ...baseShipment, status: ShipmentStatus.IN_TRANSIT };
      prisma.shipment.findUnique.mockResolvedValue(inTransit);

      await expect(
        service.transition('ship-1', 'acc-driver-1', Role.DRIVER, ShipmentStatus.CANCELLED),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject any transition from terminal DELIVERED', async () => {
      const delivered = { ...baseShipment, status: ShipmentStatus.DELIVERED };
      prisma.shipment.findUnique.mockResolvedValue(delivered);

      await expect(
        service.transition('ship-1', 'acc-driver-1', Role.DRIVER, ShipmentStatus.DISPATCHED),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject any transition from terminal CANCELLED', async () => {
      const cancelled = { ...baseShipment, status: ShipmentStatus.CANCELLED };
      prisma.shipment.findUnique.mockResolvedValue(cancelled);

      await expect(
        service.transition('ship-1', 'acc-driver-1', Role.DRIVER, ShipmentStatus.DISPATCHED),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject any transition from terminal FAILED', async () => {
      const failed = { ...baseShipment, status: ShipmentStatus.FAILED };
      prisma.shipment.findUnique.mockResolvedValue(failed);

      await expect(
        service.transition('ship-1', 'acc-driver-1', Role.DRIVER, ShipmentStatus.DISPATCHED),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject transition from PENDING (no transitions defined)', async () => {
      const pending = { ...baseShipment, status: ShipmentStatus.PENDING };
      prisma.shipment.findUnique.mockResolvedValue(pending);

      await expect(
        service.transition('ship-1', 'acc-driver-1', Role.DRIVER, ShipmentStatus.DISPATCHED),
      ).rejects.toThrow(BadRequestException);
    });
  });

  // ─── Authorization ───────────────────────────────────────────

  describe('transition — authorization', () => {
    it('should throw NotFoundException for unknown booking', async () => {
      prisma.shipment.findUnique.mockResolvedValue(null);

      await expect(
        service.transition('unknown', 'acc-1', Role.DRIVER, ShipmentStatus.DISPATCHED),
      ).rejects.toThrow(NotFoundException);
    });

    it('should reject driver not assigned to the booking', async () => {
      prisma.shipment.findUnique.mockResolvedValue(baseShipment);

      await expect(
        service.transition('ship-1', 'acc-other-driver', Role.DRIVER, ShipmentStatus.DISPATCHED),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should reject user who does not own the booking', async () => {
      prisma.shipment.findUnique.mockResolvedValue(baseShipment);

      await expect(
        service.transition('ship-1', 'acc-other-user', Role.USER, ShipmentStatus.CANCELLED),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should allow the owning user to cancel', async () => {
      prisma.shipment.findUnique.mockResolvedValue(baseShipment);
      txMock.shipment.findUniqueOrThrow.mockResolvedValue({ ...baseShipment, status: ShipmentStatus.CANCELLED });
      txMock.shipmentEvent.create.mockResolvedValue({});
      txMock.outboxEvent.create.mockResolvedValue({});

      await expect(
        service.transition('ship-1', 'acc-user-1', Role.USER, ShipmentStatus.CANCELLED),
      ).resolves.toBeDefined();
    });

    it('should reject USER role from operational transitions (DISPATCHED)', async () => {
      prisma.shipment.findUnique.mockResolvedValue(baseShipment);

      await expect(
        service.transition('ship-1', 'acc-user-1', Role.USER, ShipmentStatus.DISPATCHED),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  // ─── Outbox Event Creation ──────────────────────────────────

  describe('transition — outbox events', () => {
    it('should create an outbox notification for the counterpart', async () => {
      prisma.shipment.findUnique.mockResolvedValue(baseShipment);
      txMock.shipment.findUniqueOrThrow.mockResolvedValue({ ...baseShipment, status: ShipmentStatus.DISPATCHED });
      txMock.shipmentEvent.create.mockResolvedValue({});
      txMock.outboxEvent.create.mockResolvedValue({});

      await service.transition('ship-1', 'acc-driver-1', Role.DRIVER, ShipmentStatus.DISPATCHED);

      // Driver acts → user gets notified
      expect(txMock.outboxEvent.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            type: 'NOTIFICATION_SEND',
            payload: expect.objectContaining({
              userId: 'acc-user-1',
              bookingId: 'ship-1',
            }),
          }),
        }),
      );
    });

    it('should create outbox notification for driver when user acts', async () => {
      prisma.shipment.findUnique.mockResolvedValue(baseShipment);
      txMock.shipment.findUniqueOrThrow.mockResolvedValue({ ...baseShipment, status: ShipmentStatus.CANCELLED });
      txMock.shipmentEvent.create.mockResolvedValue({});
      txMock.outboxEvent.create.mockResolvedValue({});

      await service.transition('ship-1', 'acc-user-1', Role.USER, ShipmentStatus.CANCELLED);

      expect(txMock.outboxEvent.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            payload: expect.objectContaining({
              userId: 'acc-driver-1',
            }),
          }),
        }),
      );
    });
  });

  // ─── getEvents ───────────────────────────────────────────────

  describe('getEvents', () => {
    it('should return events for the booking owner', async () => {
      prisma.shipment.findUnique.mockResolvedValue(baseShipment);
      prisma.shipmentEvent.findMany.mockResolvedValue([{ id: 'evt-1' }]);

      const events = await service.getEvents('ship-1', 'acc-user-1', Role.USER);

      expect(events).toHaveLength(1);
    });

    it('should return events for the assigned driver', async () => {
      prisma.shipment.findUnique.mockResolvedValue(baseShipment);
      prisma.shipmentEvent.findMany.mockResolvedValue([{ id: 'evt-1' }]);

      const events = await service.getEvents('ship-1', 'acc-driver-1', Role.DRIVER);
      expect(events).toHaveLength(1);
    });

    it('should return events for ADMIN regardless of ownership', async () => {
      prisma.shipment.findUnique.mockResolvedValue(baseShipment);
      prisma.shipmentEvent.findMany.mockResolvedValue([{ id: 'evt-1' }]);

      const events = await service.getEvents('ship-1', 'acc-admin-1', Role.ADMIN);
      expect(events).toHaveLength(1);
    });

    it('should throw ForbiddenException for unrelated user', async () => {
      prisma.shipment.findUnique.mockResolvedValue(baseShipment);

      await expect(
        service.getEvents('ship-1', 'acc-random', Role.USER),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw NotFoundException for missing booking', async () => {
      prisma.shipment.findUnique.mockResolvedValue(null);

      await expect(
        service.getEvents('missing', 'acc-user-1', Role.USER),
      ).rejects.toThrow(NotFoundException);
    });
  });
});
