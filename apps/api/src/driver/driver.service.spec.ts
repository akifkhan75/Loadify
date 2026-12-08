import { DriverService } from './driver.service.js';

describe('DriverService', () => {
  it('returns online state and offers for the driver account', async () => {
    const prisma: any = { driverProfile: { findUnique: vi.fn().mockResolvedValue({ isOnline: true, driverOffers: [{ id: 'o1' }] }) } };
    const res = await new DriverService(prisma).getDashboard('acc1');
    expect(res).toEqual({ isOnline: true, requests: [{ id: 'o1' }] });
    expect(prisma.driverProfile.findUnique.mock.calls[0][0].where).toEqual({ accountId: 'acc1' });
  });

  it('returns an offline empty dashboard when the profile is missing', async () => {
    const prisma: any = { driverProfile: { findUnique: vi.fn().mockResolvedValue(null) } };
    expect(await new DriverService(prisma).getDashboard('acc1')).toEqual({ isOnline: false, requests: [] });
  });
});
