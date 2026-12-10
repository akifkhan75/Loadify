import { RecurringShipmentsTask, MAX_LATE_MS } from './recurring-shipments.task.js';

const NOW = new Date('2026-12-14T04:05:00Z'); // Monday 09:05 in Karachi
const SCHEDULED = new Date('2026-12-14T04:00:00Z');
const payload = { pickupLat: 31.5, pickupLng: 74.3, dropoffLat: 24.8, dropoffLng: 67, cargoWeightKg: 800, leadHours: 24 };
const template = (over: any = {}) => ({
  id: 't1', orgId: 'o1', createdById: 'acc1', cronExpression: '0 9 * * 1', timezone: 'Asia/Karachi', payloadTemplate: payload, nextRunAt: SCHEDULED, ...over,
});

function setup(t: any = template(), extra: any = {}) {
  const tx: any = {
    recurringRun: { findUnique: vi.fn().mockResolvedValue(null), create: vi.fn() },
    recurringTemplate: { update: vi.fn() },
    organizationMembership: { findFirst: vi.fn().mockResolvedValue({ role: 'DISPATCHER' }) },
    userProfile: { findUnique: vi.fn().mockResolvedValue({ id: 'up1' }) },
    shipment: { create: vi.fn().mockResolvedValue({ id: 'ship1' }) },
    notification: { create: vi.fn() },
    $queryRaw: vi.fn().mockResolvedValue([{ locked: true }]),
    ...extra,
  };
  const prisma: any = { recurringTemplate: { findMany: vi.fn().mockResolvedValue([t]) }, $transaction: vi.fn((cb: any) => cb(tx)) };
  return { task: new RecurringShipmentsTask(prisma), prisma, tx };
}

describe('RecurringShipmentsTask', () => {
  it('drafts a PENDING shipment for the occurrence, records the run, notifies the creator and schedules the next one', async () => {
    const { task, tx, prisma } = setup();
    expect(await task.run(NOW)).toEqual({ created: 1, skipped: 0, failed: 0 });
    const data = tx.shipment.create.mock.calls[0][0].data;
    expect(data).toMatchObject({ userId: 'up1', status: 'PENDING', pickupLat: 31.5 });
    expect(data.pickupTime).toEqual(new Date(SCHEDULED.getTime() + 24 * 3_600_000));
    expect(tx.recurringRun.create.mock.calls[0][0].data).toMatchObject({ templateId: 't1', scheduledFor: SCHEDULED, status: 'CREATED', shipmentId: 'ship1' });
    expect(tx.recurringTemplate.update.mock.calls[0][0].data.nextRunAt).toEqual(new Date('2026-12-21T04:00:00Z'));
    expect(tx.notification.create.mock.calls[0][0].data).toMatchObject({ userId: 'acc1' });
    expect(prisma.recurringTemplate.findMany.mock.calls[0][0].where).toMatchObject({ isActive: true });
  });

  it('is idempotent: an occurrence already recorded creates nothing and just moves the schedule on', async () => {
    const { task, tx } = setup();
    tx.recurringRun.findUnique.mockResolvedValue({ id: 'r1' });
    expect(await task.run(NOW)).toEqual({ created: 0, skipped: 1, failed: 0 });
    expect(tx.shipment.create).not.toHaveBeenCalled();
    expect(tx.recurringTemplate.update).toHaveBeenCalledTimes(1);
  });

  it('skips an occurrence found too late instead of bursting after downtime', async () => {
    const { task, tx } = setup();
    await task.run(new Date(SCHEDULED.getTime() + MAX_LATE_MS + 60_000));
    expect(tx.shipment.create).not.toHaveBeenCalled();
    expect(tx.recurringRun.create.mock.calls[0][0].data).toMatchObject({ status: 'SKIPPED', reason: 'missed_window' });
  });

  it.each([
    ['left the organization', (tx: any) => tx.organizationMembership.findFirst.mockResolvedValue(null)],
    ['was demoted to member', (tx: any) => tx.organizationMembership.findFirst.mockResolvedValue({ role: 'MEMBER' })],
    ['has no user profile', (tx: any) => tx.userProfile.findUnique.mockResolvedValue(null)],
  ])('re-checks authority: a creator who %s creates nothing and the template is switched off', async (_n, arrange) => {
    const { task, tx } = setup();
    arrange(tx);
    expect(await task.run(NOW)).toEqual({ created: 0, skipped: 1, failed: 0 });
    expect(tx.shipment.create).not.toHaveBeenCalled();
    expect(tx.recurringRun.create.mock.calls[0][0].data).toMatchObject({ status: 'SKIPPED', reason: 'creator_not_authorized' });
    expect(tx.recurringTemplate.update.mock.calls[0][0].data).toMatchObject({ isActive: false, nextRunAt: null });
  });

  it('treats a tampered payload as untrusted: records a failure, creates nothing, switches the template off', async () => {
    const { task, tx } = setup(template({ payloadTemplate: { ...payload, pickupLat: 500 } }));
    expect(await task.run(NOW)).toEqual({ created: 0, skipped: 0, failed: 1 });
    expect(tx.shipment.create).not.toHaveBeenCalled();
    expect(tx.recurringRun.create.mock.calls[0][0].data).toMatchObject({ status: 'FAILED', reason: 'Invalid coordinate data' });
    expect(tx.recurringTemplate.update.mock.calls[0][0].data.isActive).toBe(false);
  });

  it('one broken template never stops the others, and database errors are contained', async () => {
    const { task, prisma, tx } = setup();
    prisma.recurringTemplate.findMany.mockResolvedValue([template({ id: 'bad' }), template({ id: 'good' })]);
    tx.shipment.create.mockRejectedValueOnce(new Error('db down')).mockResolvedValue({ id: 's2' });
    expect(await task.run(NOW)).toEqual({ created: 1, skipped: 0, failed: 1 });
    prisma.recurringTemplate.findMany.mockRejectedValue(new Error('db'));
    expect(await task.run(NOW)).toEqual({ created: 0, skipped: 0, failed: 0 });
  });

  it('runs under the advisory lock and does nothing when another replica holds it', async () => {
    const { task, tx } = setup();
    expect(await task.handleDueTemplates()).toEqual(expect.objectContaining({ created: expect.any(Number) }));
    tx.$queryRaw.mockResolvedValue([{ locked: false }]);
    expect(await task.handleDueTemplates()).toEqual({ created: 0, skipped: 0, failed: 0 });
  });
});
