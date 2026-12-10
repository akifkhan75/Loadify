import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { SupportService } from './support.service.js';

describe('SupportService', () => {
  let prisma: any;
  let service: SupportService;

  beforeEach(() => {
    prisma = {
      shipment: { findUnique: vi.fn() },
      supportCase: { create: vi.fn(), findUnique: vi.fn(), update: vi.fn(), findMany: vi.fn() },
      review: { create: vi.fn(), update: vi.fn() },
      auditLog: { create: vi.fn().mockResolvedValue({}) },
    };
    service = new SupportService(prisma);
  });

  describe('createCase', () => {
    const base = { type: 'DAMAGE' as any, subject: 's', description: 'd' };

    it('creates a case owned by the caller without a shipment', async () => {
      await service.createCase('a1', base);
      expect(prisma.shipment.findUnique).not.toHaveBeenCalled();
      expect(prisma.supportCase.create).toHaveBeenCalledWith({ data: { accountId: 'a1', ...base } });
    });

    it('rejects an unknown shipment', async () => {
      prisma.shipment.findUnique.mockResolvedValue(null);
      await expect(service.createCase('a1', { ...base, shipmentId: 'x' })).rejects.toThrow(NotFoundException);
    });

    it.each(['javascript:alert(document.cookie)', 'data:text/html;base64,AAAA', 'http://localhost:8080/x', 'not a url'])('rejects unsafe evidence URL %s', async (evidenceUrl) => {
      await expect(service.createCase('a1', { ...base, evidenceUrl })).rejects.toThrow(BadRequestException);
      expect(prisma.supportCase.create).not.toHaveBeenCalled();
    });

    it('stores a safe evidence URL (trimmed)', async () => {
      await service.createCase('a1', { ...base, evidenceUrl: '  https://cdn.example.com/e.png ' });
      expect(prisma.supportCase.create.mock.calls[0][0].data.evidenceUrl).toBe('https://cdn.example.com/e.png');
    });

    it('accepts a known shipment', async () => {
      prisma.shipment.findUnique.mockResolvedValue({ id: 's1' });
      await service.createCase('a1', { ...base, shipmentId: 's1' });
      expect(prisma.supportCase.create).toHaveBeenCalled();
    });
  });

  describe('updateCase', () => {
    it.each(['USER', 'DRIVER'])('forbids %s from updating cases', async (role) => {
      await expect(service.updateCase('a', role as any, 'c1', {})).rejects.toThrow(ForbiddenException);
    });

    it('404s on an unknown case', async () => {
      prisma.supportCase.findUnique.mockResolvedValue(null);
      await expect(service.updateCase('a', 'ADMIN' as any, 'c1', {})).rejects.toThrow(NotFoundException);
    });

    it('requires a resolution to resolve or close', async () => {
      prisma.supportCase.findUnique.mockResolvedValue({ status: 'OPEN', resolution: null });
      for (const status of ['RESOLVED', 'CLOSED']) {
        await expect(service.updateCase('a', 'ADMIN' as any, 'c1', { status } as any)).rejects.toThrow(BadRequestException);
      }
      expect(prisma.auditLog.create).not.toHaveBeenCalled();
    });

    it('resolves with a new resolution, stamps resolvedAt, and writes an audit entry', async () => {
      prisma.supportCase.findUnique.mockResolvedValue({ status: 'OPEN', resolution: null });
      await service.updateCase('adm', 'ADMIN' as any, 'c1', { status: 'RESOLVED' as any, resolution: 'refunded' });
      expect(prisma.auditLog.create.mock.calls[0][0].data).toMatchObject({
        actorId: 'adm',
        action: 'UPDATE_SUPPORT_CASE',
        details: { previousStatus: 'OPEN', newStatus: 'RESOLVED' },
      });
      const upd = prisma.supportCase.update.mock.calls[0][0];
      expect(upd.data.resolvedAt).toBeInstanceOf(Date);
    });

    it('allows closing when a resolution already exists', async () => {
      prisma.supportCase.findUnique.mockResolvedValue({ status: 'RESOLVED', resolution: 'done' });
      await service.updateCase('adm', 'ADMIN' as any, 'c1', { status: 'CLOSED' as any });
      expect(prisma.supportCase.update).toHaveBeenCalled();
    });

    it('does not stamp resolvedAt for non-terminal updates', async () => {
      prisma.supportCase.findUnique.mockResolvedValue({ status: 'OPEN' });
      await service.updateCase('adm', 'ADMIN' as any, 'c1', { status: 'IN_PROGRESS' as any });
      expect(prisma.supportCase.update.mock.calls[0][0].data.resolvedAt).toBeUndefined();
    });
  });

  describe('getCases', () => {
    it('returns all cases to admins', async () => {
      await service.getCases('adm', 'ADMIN' as any);
      expect(prisma.supportCase.findMany).toHaveBeenCalledWith({ orderBy: { createdAt: 'desc' } });
    });

    it("scopes non-admins to their own cases", async () => {
      await service.getCases('u1', 'USER' as any);
      expect(prisma.supportCase.findMany).toHaveBeenCalledWith({ where: { accountId: 'u1' }, orderBy: { createdAt: 'desc' } });
    });
  });

  describe('createReview', () => {
    const delivered = {
      status: 'DELIVERED',
      user: { accountId: 'cust' },
      driver: { accountId: 'drv' },
    };
    const input = { shipmentId: 's1', revieweeId: 'drv', rating: 5 };

    it('404s on an unknown shipment', async () => {
      prisma.shipment.findUnique.mockResolvedValue(null);
      await expect(service.createReview('cust', input)).rejects.toThrow(NotFoundException);
    });

    it('only allows reviews of delivered shipments', async () => {
      prisma.shipment.findUnique.mockResolvedValue({ ...delivered, status: 'IN_TRANSIT' });
      await expect(service.createReview('cust', input)).rejects.toThrow('completed/delivered');
    });

    it('rejects non-participants as reviewer or reviewee', async () => {
      prisma.shipment.findUnique.mockResolvedValue(delivered);
      await expect(service.createReview('stranger', input)).rejects.toThrow(ForbiddenException);
      await expect(service.createReview('cust', { ...input, revieweeId: 'stranger' })).rejects.toThrow(ForbiddenException);
    });

    it('handles shipments with no assigned driver', async () => {
      prisma.shipment.findUnique.mockResolvedValue({ ...delivered, driver: null });
      await expect(service.createReview('cust', input)).rejects.toThrow(ForbiddenException);
    });

    it('rejects self-reviews', async () => {
      prisma.shipment.findUnique.mockResolvedValue(delivered);
      await expect(service.createReview('cust', { ...input, revieweeId: 'cust' })).rejects.toThrow('yourself');
    });

    it.each([0, 6, -1])('rejects out-of-range rating %s', async (rating) => {
      prisma.shipment.findUnique.mockResolvedValue(delivered);
      await expect(service.createReview('cust', { ...input, rating })).rejects.toThrow('between 1 and 5');
    });

    it('creates the review for valid participants', async () => {
      prisma.shipment.findUnique.mockResolvedValue(delivered);
      await service.createReview('cust', input);
      expect(prisma.review.create).toHaveBeenCalledWith({ data: { reviewerId: 'cust', ...input } });
    });
  });

  describe('moderateReview', () => {
    it('is admin-only', async () => {
      await expect(
        service.moderateReview('u', 'USER' as any, 'r1', { isModerated: true, moderationReason: 'x' }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('requires a reason when moderating', async () => {
      await expect(
        service.moderateReview('adm', 'ADMIN' as any, 'r1', { isModerated: true, moderationReason: '' }),
      ).rejects.toThrow('Moderation reason required');
      expect(prisma.review.update).not.toHaveBeenCalled();
    });

    it('updates the review and audits it', async () => {
      prisma.review.update.mockResolvedValue({ id: 'r1' });
      const res = await service.moderateReview('adm', 'ADMIN' as any, 'r1', { isModerated: true, moderationReason: 'abuse' });
      expect(res).toEqual({ id: 'r1' });
      expect(prisma.auditLog.create.mock.calls[0][0].data).toMatchObject({ action: 'MODERATE_REVIEW', entityId: 'r1' });
    });

    it('allows un-moderating without a reason', async () => {
      prisma.review.update.mockResolvedValue({});
      await service.moderateReview('adm', 'ADMIN' as any, 'r1', { isModerated: false, moderationReason: '' });
      expect(prisma.review.update).toHaveBeenCalled();
    });
  });
});
