import { NotFoundException } from '@nestjs/common';
import { DriverService } from './driver.service.js';

describe('DriverService', () => {
  let prisma: any;
  let service: DriverService;

  beforeEach(() => {
    prisma = {
      driverProfile: { findUnique: vi.fn().mockResolvedValue({ id: 'dp1', isOnline: true, verificationStatus: 'APPROVED', driverOffers: [{ id: 'o1' }] }), update: vi.fn().mockResolvedValue({}) },
      shipment: { findMany: vi.fn().mockResolvedValue([]) },
      offer: { findMany: vi.fn().mockResolvedValue([]) },
    };
    service = new DriverService(prisma);
  });

  describe('getDashboard', () => {
    it('returns online state and offers for the driver account', async () => {
      expect(await service.getDashboard('acc1')).toEqual({ isOnline: true, verificationStatus: 'APPROVED', requests: [{ id: 'o1' }] });
      expect(prisma.driverProfile.findUnique.mock.calls[0][0].where).toEqual({ accountId: 'acc1' });
    });

    it('returns an offline empty dashboard when the profile is missing', async () => {
      prisma.driverProfile.findUnique.mockResolvedValue(null);
      expect(await service.getDashboard('acc1')).toEqual({ isOnline: false, verificationStatus: null, requests: [] });
    });
  });

  describe('setOnline', () => {
    it('lets an approved driver go online and offline', async () => {
      expect(await service.setOnline('acc1', true)).toEqual({ isOnline: true });
      expect(prisma.driverProfile.update).toHaveBeenCalledWith({ where: { id: 'dp1' }, data: { isOnline: true } });
      expect(await service.setOnline('acc1', false)).toEqual({ isOnline: false });
      expect(prisma.driverProfile.update).toHaveBeenLastCalledWith({ where: { id: 'dp1' }, data: { isOnline: false } });
    });

    it.each(['PENDING', 'REJECTED', 'EXPIRED'])('will not put a %s driver online (offers go only to approved drivers)', async (status) => {
      prisma.driverProfile.findUnique.mockResolvedValue({ id: 'dp1', verificationStatus: status });
      await expect(service.setOnline('acc1', true)).rejects.toThrow('must be approved');
      expect(prisma.driverProfile.update).not.toHaveBeenCalled();
    });

    it('always lets any driver go offline, and 404s without a driver profile', async () => {
      prisma.driverProfile.findUnique.mockResolvedValue({ id: 'dp1', verificationStatus: 'PENDING' });
      await expect(service.setOnline('acc1', false)).resolves.toEqual({ isOnline: false });
      prisma.driverProfile.findUnique.mockResolvedValue(null);
      await expect(service.setOnline('acc1', true)).rejects.toThrow(NotFoundException);
    });
  });

  describe('listMyJobs', () => {
    const row = (over: any = {}) => ({
      id: 's1',
      status: 'ACCEPTED',
      updatedAt: new Date('2026-12-01T00:00:00Z'),
      pickupAddress: 'Lahore',
      dropoffAddress: null,
      pickupLat: 31.5, pickupLng: 74.3, dropoffLat: 24.8, dropoffLng: 67,
      pickupTime: null,
      user: { account: { firstName: 'Hira' } },
      quote: { amount: 900000, currency: 'PKR' },
      payment: { amount: 950000, currency: 'PKR', method: 'CASH', status: 'PENDING' },
      cargoProfile: { cargoType: 'GENERAL', weight: 1200, description: 'boxes' },
      proofOfPickup: null,
      proofOfDelivery: null,
      chat: { id: 'chat-1' },
      ...over,
    });

    it('returns empty lists for accounts without a driver profile', async () => {
      prisma.driverProfile.findUnique.mockResolvedValue(null);
      expect(await service.listMyJobs('acc1')).toEqual({ active: [], recent: [] });
      expect(prisma.shipment.findMany).not.toHaveBeenCalled();
    });

    it("only queries this driver's shipments, split into the live window and finished", async () => {
      await service.listMyJobs('acc1');
      const [active, recent] = prisma.shipment.findMany.mock.calls.map((c: any) => c[0]);
      expect(active.where.driverId).toBe('dp1');
      expect(active.where.status.in.sort()).toEqual(['ACCEPTED', 'ARRIVED', 'DISPATCHED', 'IN_TRANSIT', 'LOADING']);
      expect(recent.where.driverId).toBe('dp1');
      expect(recent.where.status.in.sort()).toEqual(['CANCELLED', 'DELIVERED', 'FAILED']);
      expect(recent.take).toBe(10);
    });

    it('maps rows with fare (payment over quote), payment method, proof flags and the customer first name only', async () => {
      prisma.shipment.findMany.mockResolvedValueOnce([row(), row({ id: 's2', payment: null, user: null, cargoProfile: null, proofOfPickup: { id: 'p' }, proofOfDelivery: { id: 'd' } })]).mockResolvedValueOnce([]);
      const { active } = await service.listMyJobs('acc1');
      expect(active[0]).toMatchObject({
        id: 's1',
        customerFirstName: 'Hira',
        fare: { amountMinor: 950000, currency: 'PKR' },
        payment: { method: 'CASH', status: 'PENDING' },
        cargo: { type: 'GENERAL', weightKg: 1200, description: 'boxes' },
        chatId: 'chat-1',
        pickupProofSubmitted: false,
        deliveryProofSubmitted: false,
      });
      expect(active[1]).toMatchObject({ chatId: 'chat-1', customerFirstName: null, fare: { amountMinor: 900000, currency: 'PKR' }, payment: null, cargo: null, pickupProofSubmitted: true, deliveryProofSubmitted: true });
    });

    it('never selects or returns handover codes or customer contact details', async () => {
      prisma.shipment.findMany.mockResolvedValue([{ ...row(), otpPickup: '123456', otpDelivery: '654321', otpFailedAttempts: 2 }]);
      const res = await service.listMyJobs('acc1');
      const includes = prisma.shipment.findMany.mock.calls.map((c: any) => JSON.stringify(c[0].include));
      for (const inc of includes) expect(inc).not.toMatch(/otp|mobile|password|email/i);
      expect(JSON.stringify(res)).not.toMatch(/123456|654321|otp|mobile/i);
    });
  });

  describe('listOpenOffers', () => {
    const offer = (over: any = {}) => ({
      id: 'o1',
      status: 'PENDING',
      createdAt: new Date('2026-12-01T00:00:00Z'),
      versions: [{ amount: 500000, currency: 'PKR', proposedBy: 'USER', proposedSchedule: null, expiresAt: new Date(Date.now() + 600_000) }],
      shipment: { pickupAddress: 'A', dropoffAddress: 'B', pickupLat: 1, pickupLng: 2, dropoffLat: 3, dropoffLng: 4, pickupTime: null, cargoProfile: { cargoType: 'FRAGILE', weight: 50 } },
      ...over,
    });

    it('returns [] for non-drivers', async () => {
      prisma.driverProfile.findUnique.mockResolvedValue(null);
      expect(await service.listOpenOffers('acc1')).toEqual([]);
    });

    it("lists only this driver's pending/countered offers with the latest terms", async () => {
      prisma.offer.findMany.mockResolvedValue([offer()]);
      const res: any[] = await service.listOpenOffers('acc1');
      const where = prisma.offer.findMany.mock.calls[0][0].where;
      expect(where.driverId).toBe('dp1');
      expect(where.status.in.sort()).toEqual(['COUNTERED', 'PENDING']);
      expect(res[0]).toMatchObject({ id: 'o1', pickupAddress: 'A', cargo: { type: 'FRAGILE', weightKg: 50 }, terms: { amountMinor: 500000, currency: 'PKR', proposedBy: 'USER' } });
    });

    it('hides offers whose latest version has expired, and tolerates offers with no version or cargo', async () => {
      prisma.offer.findMany.mockResolvedValue([
        offer({ id: 'expired', versions: [{ amount: 1, currency: 'PKR', proposedBy: 'USER', expiresAt: new Date(Date.now() - 1000) }] }),
        offer({ id: 'bare', versions: [], shipment: { pickupAddress: null, dropoffAddress: null, pickupLat: null, pickupLng: null, dropoffLat: null, dropoffLng: null, pickupTime: null, cargoProfile: null } }),
      ]);
      const res: any[] = await service.listOpenOffers('acc1');
      expect(res.map((o) => o.id)).toEqual(['bare']);
      expect(res[0]).toMatchObject({ terms: null, cargo: null, pickupAddress: null });
    });
  });
});
