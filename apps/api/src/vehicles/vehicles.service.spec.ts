import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { VehiclesService } from './vehicles.service.js';

describe('VehiclesService', () => {
  let prisma: any;
  let service: VehiclesService;

  beforeEach(() => {
    prisma = {
      vehicle: { create: vi.fn(), findMany: vi.fn(), findUnique: vi.fn(), update: vi.fn() },
      vehicleDocument: { create: vi.fn() },
      organizationMembership: { findUnique: vi.fn(), findMany: vi.fn() },
      auditLog: { create: vi.fn().mockResolvedValue({}) },
    };
    service = new VehiclesService(prisma);
  });

  describe('createVehicle', () => {
    const data = { categoryId: 'c', make: 'Suzuki', model: 'Bolan', year: 2020, licensePlate: 'ABC-123' };

    it('always creates vehicles as PENDING, ignoring client-supplied status', async () => {
      await service.createVehicle('u1', { ...data, status: 'APPROVED' });
      const created = prisma.vehicle.create.mock.calls[0][0].data;
      expect(created.status).toBe('PENDING');
      expect(created.ownerId).toBe('u1');
      expect(created.organizationId).toBeNull();
    });

    it('requires org membership when attaching to an organization', async () => {
      prisma.organizationMembership.findUnique.mockResolvedValue(null);
      await expect(service.createVehicle('u1', { ...data, organizationId: 'o1' })).rejects.toThrow(ForbiddenException);
      expect(prisma.vehicle.create).not.toHaveBeenCalled();
    });

    it('attaches to the org for members', async () => {
      prisma.organizationMembership.findUnique.mockResolvedValue({ role: 'MEMBER' });
      await service.createVehicle('u1', { ...data, organizationId: 'o1' });
      expect(prisma.vehicle.create.mock.calls[0][0].data.organizationId).toBe('o1');
    });
  });

  it('lists vehicles owned by the user or by their organizations', async () => {
    prisma.organizationMembership.findMany.mockResolvedValue([{ organizationId: 'o1' }, { organizationId: 'o2' }]);
    await service.getMyVehicles('u1');
    expect(prisma.vehicle.findMany.mock.calls[0][0].where).toEqual({
      OR: [{ ownerId: 'u1' }, { organizationId: { in: ['o1', 'o2'] } }],
    });
  });

  describe('uploadDocument', () => {
    const exp = new Date('2030-01-01');

    it('404s on an unknown vehicle', async () => {
      prisma.vehicle.findUnique.mockResolvedValue(null);
      await expect(service.uploadDocument('u', 'v', 'INSURANCE' as any, 'https://cdn.example.com/doc.pdf', exp)).rejects.toThrow(NotFoundException);
    });

    it.each(['javascript:alert(1)', 'not a url', 'http://169.254.169.254/latest', '/uploads/../../etc/passwd'])('rejects unsafe file URL %s before touching the database', async (url) => {
      await expect(service.uploadDocument('u', 'v', 'INSURANCE' as any, url, exp)).rejects.toThrow(BadRequestException);
      expect(prisma.vehicle.findUnique).not.toHaveBeenCalled();
    });

    it('lets the owner upload', async () => {
      prisma.vehicle.findUnique.mockResolvedValue({ ownerId: 'u' });
      await service.uploadDocument('u', 'v', 'INSURANCE' as any, 'https://cdn.example.com/doc.pdf', exp);
      expect(prisma.vehicleDocument.create).toHaveBeenCalledWith({
        data: { vehicleId: 'v', documentType: 'INSURANCE', fileUrl: 'https://cdn.example.com/doc.pdf', expiresAt: exp },
      });
    });

    it('rejects a stranger on a personally-owned vehicle', async () => {
      prisma.vehicle.findUnique.mockResolvedValue({ ownerId: 'other', organizationId: null });
      await expect(service.uploadDocument('u', 'v', 'INSURANCE' as any, 'https://cdn.example.com/doc.pdf', exp)).rejects.toThrow(ForbiddenException);
    });

    it('rejects a non-member of the owning organization', async () => {
      prisma.vehicle.findUnique.mockResolvedValue({ ownerId: 'other', organizationId: 'o1' });
      prisma.organizationMembership.findUnique.mockResolvedValue(null);
      await expect(service.uploadDocument('u', 'v', 'INSURANCE' as any, 'https://cdn.example.com/doc.pdf', exp)).rejects.toThrow(ForbiddenException);
    });

    it('allows an organization member', async () => {
      prisma.vehicle.findUnique.mockResolvedValue({ ownerId: 'other', organizationId: 'o1' });
      prisma.organizationMembership.findUnique.mockResolvedValue({ role: 'MEMBER' });
      await service.uploadDocument('u', 'v', 'INSURANCE' as any, 'https://cdn.example.com/doc.pdf', exp);
      expect(prisma.vehicleDocument.create).toHaveBeenCalled();
    });
  });

  it('approves a vehicle and writes an audit entry', async () => {
    prisma.vehicle.update.mockResolvedValue({ id: 'v1', status: 'APPROVED' });
    expect(await service.approveVehicle('adm', 'v1')).toEqual({ id: 'v1', status: 'APPROVED' });
    expect(prisma.auditLog.create.mock.calls[0][0].data).toMatchObject({
      actorId: 'adm',
      action: 'APPROVE_VEHICLE',
      entityId: 'v1',
    });
  });
});
