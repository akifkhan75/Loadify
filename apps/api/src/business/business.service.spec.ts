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
      shipment: { create: vi.fn().mockResolvedValue({ id: 's1' }), findMany: vi.fn(), count: vi.fn().mockResolvedValue(0), findFirst: vi.fn().mockResolvedValue(null) },
      payment: { groupBy: vi.fn().mockResolvedValue([]) },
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
    await expect(service.getDashboard('o', 'a')).rejects.toThrow(ForbiddenException);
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

  describe('recurring templates', () => {
    const payload = { pickupLat: 31.5, pickupLng: 74.3, dropoffLat: 24.8, dropoffLng: 67, cargoWeightKg: 500, junk: 'dropped' };

    beforeEach(() => {
      prisma.organizationMembership.findFirst.mockResolvedValue({ role: 'DISPATCHER' });
      prisma.recurringTemplate.count = vi.fn().mockResolvedValue(0);
      prisma.countryConfig = { findFirst: vi.fn().mockResolvedValue({ timezone: 'Asia/Karachi' }) };
    });

    it('stores a validated schedule with its zone and first run, keeping only known payload fields', async () => {
      await service.createRecurringTemplate('o1', 'a', '0 9 * * 1', payload);
      const data = prisma.recurringTemplate.create.mock.calls[0][0].data;
      expect(data).toMatchObject({ orgId: 'o1', createdById: 'a', cronExpression: '0 9 * * 1', timezone: 'Asia/Karachi' });
      expect(data.nextRunAt).toBeInstanceOf(Date);
      expect(data.nextRunAt.getTime()).toBeGreaterThan(Date.now());
      expect(data.payloadTemplate).not.toHaveProperty('junk');
      expect(data.payloadTemplate.pickupLat).toBe(31.5);
    });

    it('refuses roles that may not schedule, bad schedules, too-frequent schedules, bad payloads and unknown zones', async () => {
      prisma.organizationMembership.findFirst.mockResolvedValueOnce({ role: 'MEMBER' });
      await expect(service.createRecurringTemplate('o1', 'a', '0 9 * * 1', payload)).rejects.toThrow('cannot schedule');
      await expect(service.createRecurringTemplate('o1', 'a', 'not a cron', payload)).rejects.toThrow();
      await expect(service.createRecurringTemplate('o1', 'a', '*/5 * * * *', payload)).rejects.toThrow('more often than');
      await expect(service.createRecurringTemplate('o1', 'a', '0 9 * * 1', { ...payload, pickupLat: 999 })).rejects.toThrow('Invalid coordinate');
      await expect(service.createRecurringTemplate('o1', 'a', '0 9 * * 1', { ...payload, leadHours: -1 })).rejects.toThrow('leadHours');
      await expect(service.createRecurringTemplate('o1', 'a', '0 9 * * 1', payload, 'Mars/Base')).rejects.toThrow('time zone');
      expect(prisma.recurringTemplate.create).not.toHaveBeenCalled();
    });

    it('caps active templates per organization', async () => {
      prisma.recurringTemplate.count.mockResolvedValue(50);
      await expect(service.createRecurringTemplate('o1', 'a', '0 9 * * 1', payload)).rejects.toThrow('at most 50');
    });
  });

  it('returns shipments created by org members only', async () => {
    prisma.organizationMembership.findMany.mockResolvedValue([{ accountId: 'a1' }, { accountId: 'a2' }]);
    prisma.userProfile.findMany.mockResolvedValue([{ id: 'p1' }, { id: 'p2' }]);
    prisma.shipment.findMany.mockResolvedValue([]);
    await service.getOrgShipments('o1', 'a1');
    expect(prisma.userProfile.findMany).toHaveBeenCalledWith({ where: { accountId: { in: ['a1', 'a2'] } } });
    expect(prisma.shipment.findMany.mock.calls[0][0]).toMatchObject({ where: { userId: { in: ['p1', 'p2'] } }, orderBy: { createdAt: 'desc' }, take: 200 });
  });

  describe('getDashboard', () => {
    const row = (over: any = {}) => ({
      id: 's1',
      status: 'IN_TRANSIT',
      pickupAddress: 'Lahore',
      dropoffAddress: null,
      pickupLat: 31.5,
      pickupLng: 74.3,
      dropoffLat: 24.8,
      dropoffLng: 67,
      pickupTime: null,
      updatedAt: new Date('2026-12-01T00:00:00Z'),
      driver: { account: { firstName: 'Rashid', lastName: 'Khan' } },
      quote: { amount: 900000, currency: 'PKR' },
      payment: null,
      cargoProfile: { cargoType: 'GENERAL', weight: 1200 },
      ...over,
    });

    beforeEach(() => {
      prisma.organizationMembership.findMany.mockResolvedValue([{ accountId: 'a1' }, { accountId: 'a2' }]);
      prisma.userProfile.findMany.mockResolvedValue([{ id: 'p1' }, { id: 'p2' }]);
      prisma.shipment.findMany.mockResolvedValue([]);
    });

    it('is scoped to shipments created by members of the organization', async () => {
      await service.getDashboard('o1', 'a1');
      expect(prisma.userProfile.findMany.mock.calls[0][0].where).toEqual({ accountId: { in: ['a1', 'a2'] } });
      for (const call of [...prisma.shipment.findMany.mock.calls, ...prisma.shipment.count.mock.calls, ...prisma.shipment.findFirst.mock.calls]) {
        expect(call[0].where.userId).toEqual({ in: ['p1', 'p2'] });
      }
      expect(prisma.payment.groupBy.mock.calls[0][0].where.shipment).toEqual({ userId: { in: ['p1', 'p2'] } });
    });

    it('never selects OTP fields or driver contact details', async () => {
      await service.getDashboard('o1', 'a1');
      const includes = prisma.shipment.findMany.mock.calls.map((c: any) => JSON.stringify(c[0].include));
      for (const inc of includes) {
        expect(inc).not.toMatch(/otp|mobile|password/i);
      }
      prisma.shipment.findMany.mockResolvedValue([{ ...row(), otpPickup: '1234', otpDelivery: '5678' }]);
      const res: any = await service.getDashboard('o1', 'a1');
      expect(JSON.stringify(res)).not.toMatch(/1234|5678|otp/i);
    });

    it('maps rows: driver name, cargo, and prefers the payment amount over the quote', async () => {
      prisma.shipment.findMany
        .mockResolvedValueOnce([row({ payment: { amount: 950000, currency: 'PKR' } }), row({ id: 's2', driver: null, quote: null, payment: null, cargoProfile: null, pickupAddress: undefined })])
        .mockResolvedValueOnce([]);
      const res: any = await service.getDashboard('o1', 'a1');
      expect(res.activeShipments[0]).toMatchObject({
        id: 's1',
        driverName: 'Rashid Khan',
        fare: { amountMinor: 950000, currency: 'PKR' },
        cargo: { type: 'GENERAL', weightKg: 1200 },
        pickupAddress: 'Lahore',
        dropoffAddress: null,
      });
      expect(res.activeShipments[1]).toMatchObject({ driverName: null, fare: null, cargo: null, pickupAddress: null });
    });

    it('falls back to the quote and handles drivers with only a first name or no name', async () => {
      prisma.shipment.findMany
        .mockResolvedValueOnce([row({ driver: { account: { firstName: 'Ali', lastName: null } } }), row({ id: 's3', driver: { account: { firstName: null, lastName: null } } })])
        .mockResolvedValueOnce([]);
      const res: any = await service.getDashboard('o1', 'a1');
      expect(res.activeShipments[0].fare).toEqual({ amountMinor: 900000, currency: 'PKR' });
      expect(res.activeShipments[0].driverName).toBe('Ali');
      expect(res.activeShipments[1].driverName).toBeNull();
    });

    it('reports counts, next scheduled pickup and per-currency spend in minor units', async () => {
      const next = new Date('2026-12-20T08:00:00Z');
      prisma.shipment.count.mockResolvedValueOnce(7).mockResolvedValueOnce(3).mockResolvedValueOnce(41);
      prisma.shipment.findFirst.mockResolvedValue({ pickupTime: next });
      prisma.payment.groupBy.mockResolvedValue([
        { currency: 'PKR', _sum: { amount: 2450000 } },
        { currency: 'AED', _sum: { amount: null } },
      ]);
      const res: any = await service.getDashboard('o1', 'a1');
      expect(res.counts).toEqual({ active: 7, scheduled: 3, deliveredLast30Days: 41 });
      expect(res.nextScheduledPickup).toEqual(next);
      expect(res.spendThisMonth).toEqual([{ currency: 'PKR', amountMinor: 2450000 }, { currency: 'AED', amountMinor: 0 }]);
    });

    it('counts only live statuses as active, only future pickups as scheduled, and only paid states as spend', async () => {
      await service.getDashboard('o1', 'a1');
      const countWheres = prisma.shipment.count.mock.calls.map((c: any) => c[0].where);
      expect(countWheres[0].status.in.sort()).toEqual(['ACCEPTED', 'ARRIVED', 'DISPATCHED', 'IN_TRANSIT', 'LOADING']);
      expect(countWheres[1].status.in.sort()).toEqual(['ACCEPTED', 'PENDING']);
      expect(countWheres[1].pickupTime.gt).toBeInstanceOf(Date);
      expect(countWheres[2].status).toBe('DELIVERED');
      const spend = prisma.payment.groupBy.mock.calls[0][0].where;
      expect(spend.status.in.sort()).toEqual(['CAPTURED', 'CASH_COLLECTED', 'RECONCILED', 'SETTLED']);
      expect(spend.status.in).not.toContain('PENDING');
    });

    it('measures the month from the first instant of the current UTC month', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-12-31T23:30:00Z'));
      try {
        const res: any = await service.getDashboard('o1', 'a1');
        expect(res.periodStartUtc).toEqual(new Date('2026-12-01T00:00:00Z'));
        expect(prisma.payment.groupBy.mock.calls[0][0].where.createdAt.gte).toEqual(new Date('2026-12-01T00:00:00Z'));
        expect(res.generatedAt).toEqual(new Date('2026-12-31T23:30:00Z'));
      } finally {
        vi.useRealTimers();
      }
    });

    it('limits list sizes and returns finished shipments separately', async () => {
      await service.getDashboard('o1', 'a1');
      const [active, recent] = prisma.shipment.findMany.mock.calls.map((c: any) => c[0]);
      expect(active.take).toBe(10);
      expect(recent.take).toBe(5);
      expect(recent.where.status.in.sort()).toEqual(['CANCELLED', 'DELIVERED', 'FAILED']);
    });

    it('returns an empty but well-formed dashboard for an organization with no shipments', async () => {
      prisma.shipment.findMany.mockResolvedValue([]);
      prisma.userProfile.findMany.mockResolvedValue([]);
      const res: any = await service.getDashboard('o1', 'a1');
      expect(res.activeShipments).toEqual([]);
      expect(res.recentShipments).toEqual([]);
      expect(res.counts).toEqual({ active: 0, scheduled: 0, deliveredLast30Days: 0 });
      expect(res.nextScheduledPickup).toBeNull();
      expect(res.spendThisMonth).toEqual([]);
    });
  });

  it('getOrgShipments never returns handover codes to organization members', async () => {
    prisma.organizationMembership.findMany.mockResolvedValue([{ accountId: 'a1' }]);
    prisma.userProfile.findMany.mockResolvedValue([{ id: 'p1' }]);
    prisma.shipment.findMany.mockResolvedValue([{ id: 's1', status: 'ACCEPTED', otpPickup: '123456', otpDelivery: '654321', otpFailedAttempts: 1 }]);
    const rows: any[] = await service.getOrgShipments('o1', 'a1');
    expect(JSON.stringify(rows)).not.toMatch(/123456|654321|otp/i);
    expect(rows[0]).toMatchObject({ id: 's1', status: 'ACCEPTED', driverName: null, fare: null, cargo: null });
  });

  it('getOrgShipments shapes fare, cargo and the driver name only, and selects no contact details', async () => {
    prisma.organizationMembership.findMany.mockResolvedValue([{ accountId: 'a1' }]);
    prisma.userProfile.findMany.mockResolvedValue([{ id: 'p1' }]);
    prisma.shipment.findMany.mockResolvedValue([{
      id: 's2', status: 'DELIVERED', pickupAddress: 'A', quote: { amount: 900, currency: 'PKR' }, payment: null,
      driver: { account: { firstName: 'Rashid', lastName: 'Khan' } }, cargoProfile: { cargoType: 'GENERAL', weight: 500 },
    }]);
    const rows: any[] = await service.getOrgShipments('o1', 'a1');
    expect(rows[0]).toMatchObject({ driverName: 'Rashid Khan', fare: { amountMinor: 900, currency: 'PKR' }, cargo: { type: 'GENERAL', weightKg: 500 } });
    const include = prisma.shipment.findMany.mock.calls.at(-1)![0].include;
    expect(JSON.stringify(include)).not.toMatch(/mobile|phone|email/i);
  });

  describe('uploadShipmentsCsv — row mapping and reporting', () => {
    const base = { pickupLat: 24.86, pickupLng: 67.0, dropoffLat: 31.5, dropoffLng: 74.3 };

    it('stores trimmed addresses and creates a cargo profile from the weight and description', async () => {
      await service.uploadShipmentsCsv('o', 'a', [
        { ...base, pickupAddress: '  Plot 42, SITE Area ', dropoffAddress: 'Sundar Estate', cargoWeightKg: '2400', cargoDescription: ' Textile cartons ' },
      ]);
      const data = prisma.shipment.create.mock.calls[0][0].data;
      expect(data).toMatchObject({
        userId: 'p1',
        status: 'PENDING',
        pickupAddress: 'Plot 42, SITE Area',
        dropoffAddress: 'Sundar Estate',
        cargoProfile: { create: { weight: 2400, cargoType: 'GENERAL', description: 'Textile cartons' } },
      });
    });

    it('treats a zero coordinate as valid (only blank values are "missing")', async () => {
      const res: any = await service.uploadShipmentsCsv('o', 'a', [{ pickupLat: 0, pickupLng: 0, dropoffLat: '0', dropoffLng: '0' }]);
      expect(res).toMatchObject({ successfulRows: 1, failedRows: 0 });
    });

    it('creates shipments without a cargo profile when no weight is given, and nulls blank addresses', async () => {
      await service.uploadShipmentsCsv('o', 'a', [{ ...base, pickupAddress: '   ', cargoDescription: 'orphan description' }]);
      const data = prisma.shipment.create.mock.calls[0][0].data;
      expect(data.cargoProfile).toBeUndefined();
      expect(data.pickupAddress).toBeNull();
      expect(data.dropoffAddress).toBeNull();
    });

    it.each([['0'], ['-5'], ['abc'], ['50001'], [999999]])('rejects an invalid cargo weight (%j) on the server too', async (w) => {
      const res: any = await service.uploadShipmentsCsv('o', 'a', [{ ...base, cargoWeightKg: w }]);
      expect(res.failedRows).toBe(1);
      expect(res.failures[0].message).toMatch(/weight/i);
      expect(prisma.shipment.create).not.toHaveBeenCalled();
    });

    it('truncates over-long text instead of storing it unbounded', async () => {
      await service.uploadShipmentsCsv('o', 'a', [{ ...base, pickupAddress: 'x'.repeat(1000), cargoWeightKg: 10, cargoDescription: 'y'.repeat(1000) }]);
      const data = prisma.shipment.create.mock.calls[0][0].data;
      expect(data.pickupAddress).toHaveLength(300);
      expect(data.cargoProfile.create.description).toHaveLength(500);
    });

    it('reports which rows failed and why, without aborting the batch', async () => {
      const res: any = await service.uploadShipmentsCsv('o', 'a', [base, { ...base, pickupLat: 95 }, { pickupLat: 1 }, base]);
      expect(res).toMatchObject({ successfulRows: 2, failedRows: 2 });
      expect(res.failures).toEqual([
        { rowIndex: 1, message: 'Invalid coordinate data' },
        { rowIndex: 2, message: 'Missing coordinate data' },
      ]);
    });

    it('marks the batch FAILED only when no shipment was created, COMPLETED otherwise', async () => {
      const allBad: any = await service.uploadShipmentsCsv('o', 'a', [{}, {}]);
      expect(allBad.status).toBe('FAILED');
      const mixed: any = await service.uploadShipmentsCsv('o', 'a', [{}, base]);
      expect(mixed).toMatchObject({ status: 'COMPLETED', successfulRows: 1, failedRows: 1 });
    });

    it('rejects non-object rows', async () => {
      const res: any = await service.uploadShipmentsCsv('o', 'a', [null, 'text', 7]);
      expect(res.failures.map((f: any) => f.message)).toEqual(['Row is not an object', 'Row is not an object', 'Row is not an object']);
    });

    it('does not leak internal errors to the uploader but still records the failed row', async () => {
      prisma.shipment.create.mockRejectedValueOnce(new Error('connection to "db-prod-3.internal:5432" refused'));
      const res: any = await service.uploadShipmentsCsv('o', 'a', [base]);
      expect(res.failures).toEqual([{ rowIndex: 0, message: 'Could not create this shipment' }]);
      expect(JSON.stringify(res)).not.toContain('db-prod-3');
      expect(prisma.shipmentImportRow.create.mock.calls[0][0].data.errorMsg).toBe('Could not create this shipment');
    });

    it('looks up the uploader profile once per batch, and caps the number of reported failures', async () => {
      const rows = Array.from({ length: 80 }, () => ({}));
      const res: any = await service.uploadShipmentsCsv('o', 'a', rows);
      expect(prisma.userProfile.findUnique).toHaveBeenCalledTimes(1);
      expect(res.failedRows).toBe(80);
      expect(res.failures).toHaveLength(50);
      expect(prisma.shipmentImportRow.create).toHaveBeenCalledTimes(80);
    });
  });
});
