import { ServiceAreasService } from './service-areas.service.js';

describe('ServiceAreasService', () => {
  it('lists only active areas and creates areas with an optional polygon', async () => {
    const prisma: any = { serviceArea: { findMany: vi.fn().mockResolvedValue([]), create: vi.fn().mockResolvedValue({ id: 'a' }) } };
    const service = new ServiceAreasService(prisma);
    await service.getActiveServiceAreas();
    expect(prisma.serviceArea.findMany).toHaveBeenCalledWith({ where: { isActive: true } });
    await service.createServiceArea('Lahore', { type: 'Polygon' });
    expect(prisma.serviceArea.create).toHaveBeenCalledWith({ data: { name: 'Lahore', polygon: { type: 'Polygon' } } });
  });
});
