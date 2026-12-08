import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { BusinessService } from './business.service.js';

describe('BusinessService', () => {
  let prisma: any;
  let service: BusinessService;
  const good = { pickupLat: '24.86', pickupLng: '67.0', dropoffLat: '31.5', dropoffLng: '74.3' };

  beforeEach(() => {
    prisma = {
      organizationMembership: { findFirst: vi.fn().mockResolvedValue({ role: 'MEMBER' }), findMany: vi.fn() },
      shipmentImportBatch: {
        create: vi.fn().mockResolvedValue({ id: 'b1' }),
        update: vi.fn().mockImplementation(async (a: any) => ({ id: 'b1', ...a.data })),
        findMany: vi.fn(),
      },
      shipmentImportRow: { create: vi.fn().mockResolvedValue({}) },
      userProfile: { findUnique: vi.fn().mockResolvedValue({ id: 'p1' }), findMany: vi.fn() },
      shipment: { create: vi.fn().mockResolvedValue({ id: 's1' }), findMany: vi.fn() },
      recurringTemplate: { create: vi.fn(), findMany: vi.fn() },
    };
    service = new BusinessService(prisma);
  });

  it('denies every org operation to non-members', async () => {
    prisma.organizationMembership.findFirst.mockResolvedValue(null);
    await expect(service.checkOrgAccess('o', 'a')).rejects.toThrow(ForbiddenException);
    await expect(service.uploadShipmentsCsv('o', 'a', [good])).rejects.toThrow(ForbiddenException);
    await expect(service.getImportBatches('o', 'a')).rejects.toThrow(ForbiddenException);
    await expect(service.createRecurringTemplate('o', 'a', '* * * * *', {})).rejects.toThrow(ForbiddenException);
    await expect(service.getRecurringTemplates('o', 'a')).rejects.toThrow(ForbiddenException);
    await expect(service.getOrgShipments('o', 'a')).rejects.toThrow(ForbiddenException);
    expect(prisma.shipmentImportBatch.create).not.toHaveBeenCalled();
  });

  describe('uploadShipmentsCsv', () => {
    it.each([[[]], [null], ['x']])('rejects empty/invalid rows (%j)', async (rows) => {
      await expect(service.uploadShipmentsCsv('o', 'a', rows as any)).rejects.toThrow(BadRequestException);
    });

    it('imports valid rows as PENDING shipments owned by the uploader profile', async () => {
      const res: any = await service.uploadShipmentsCsv('o', 'a', [good, good]);
      expect(prisma.shipment.create).toHaveBeenCalledTimes(2);
      expect(prisma.shipment.create.mock.calls[0][0].data).toMatchObject({
        userId: 'p1',
        pickupLat: 24.86,
        dropoffLng: 74.3,
        status: 'PENDING',
      });
      expect(res).toMatchObject({ successfulRows: 2, failedRows: 0 });
    });

    it('records per-row failures without aborting the batch', async () => {
      const res: any = await service.uploadShipmentsCsv('o', 'a', [{ pickupLat: '1' }, good]);
      expect(res).toMatchObject({ successfulRows: 1, failedRows: 1 });
      const rowCalls = prisma.shipmentImportRow.create.mock.calls.map((c: any) => c[0].data);
      expect(rowCalls[0]).toMatchObject({ rowIndex: 0, status: 'FAILED', errorMsg: 'Missing coordinate data' });
      expect(rowCalls[1]).toMatchObject({ rowIndex: 1, status: 'COMPLETED', shipmentId: 's1' });
    });

    it.each([
      ['non-numeric', { ...good, pickupLat: 'abc' }],
      ['latitude out of range', { ...good, pickupLat: '91' }],
      ['longitude out of range', { ...good, dropoffLng: '-181' }],
    ])('rejects %s coordinates', async (_n, row) => {
      const res: any = await service.uploadShipmentsCsv('o', 'a', [row]);
      expect(res.failedRows).toBe(1);
      expect(prisma.shipment.create).not.toHaveBeenCalled();
      expect(prisma.shipmentImportRow.create.mock.calls[0][0].data.errorMsg).toBe('Invalid coordinate data');
    });

    it('fails rows when the uploader has no user profile', async () => {
      prisma.userProfile.findUnique.mockResolvedValue(null);
      const res: any = await service.uploadShipmentsCsv('o', 'a', [good]);
      expect(res.failedRows).toBe(1);
      expect(prisma.shipmentImportRow.create.mock.calls[0][0].data.errorMsg).toBe('UserProfile not found');
    });
  });

  it('lists batches and templates scoped to the org', async () => {
    await service.getImportBatches('o1', 'a');
    expect(prisma.shipmentImportBatch.findMany).toHaveBeenCalledWith({ where: { orgId: 'o1' }, orderBy: { createdAt: 'desc' } });
    await service.getRecurringTemplates('o1', 'a');
    expect(prisma.recurringTemplate.findMany).toHaveBeenCalledWith({ where: { orgId: 'o1' }, orderBy: { createdAt: 'desc' } });
  });

  it('creates a recurring template attributed to the caller', async () => {
    await service.createRecurringTemplate('o1', 'a', '0 9 * * 1', { x: 1 });
    expect(prisma.recurringTemplate.create).toHaveBeenCalledWith({
      data: { orgId: 'o1', createdById: 'a', cronExpression: '0 9 * * 1', payloadTemplate: { x: 1 } },
    });
  });

  it('returns shipments created by org members only', async () => {
    prisma.organizationMembership.findMany.mockResolvedValue([{ accountId: 'a1' }, { accountId: 'a2' }]);
    prisma.userProfile.findMany.mockResolvedValue([{ id: 'p1' }, { id: 'p2' }]);
    await service.getOrgShipments('o1', 'a1');
    expect(prisma.userProfile.findMany).toHaveBeenCalledWith({ where: { accountId: { in: ['a1', 'a2'] } } });
    expect(prisma.shipment.findMany).toHaveBeenCalledWith({ where: { userId: { in: ['p1', 'p2'] } }, orderBy: { createdAt: 'desc' } });
  });
});
