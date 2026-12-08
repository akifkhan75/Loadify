import { ForbiddenException } from '@nestjs/common';
import { OrganizationsService } from './organizations.service.js';

describe('OrganizationsService', () => {
  let prisma: any;
  let service: OrganizationsService;

  beforeEach(() => {
    prisma = {
      organization: { create: vi.fn(), findUnique: vi.fn() },
      organizationMembership: { findUnique: vi.fn(), create: vi.fn() },
    };
    service = new OrganizationsService(prisma);
  });

  it('creates the organization with the caller as OWNER', async () => {
    prisma.organization.create.mockResolvedValue({ id: 'o1' });
    await service.createOrganization('u1', 'Acme', 'TAX1');
    expect(prisma.organization.create.mock.calls[0][0].data).toMatchObject({
      name: 'Acme',
      taxId: 'TAX1',
      members: { create: { accountId: 'u1', role: 'OWNER' } },
    });
  });

  describe('listMyOrganizations', () => {
    it("returns only the caller's memberships, flattened, ordered by join date", async () => {
      prisma.organizationMembership.findMany = vi.fn().mockResolvedValue([
        { role: 'OWNER', organization: { id: 'o1', name: 'Acme', taxId: 'T1' } },
        { role: 'DISPATCHER', organization: { id: 'o2', name: 'Beta', taxId: null } },
      ]);
      expect(await service.listMyOrganizations('u1')).toEqual([
        { id: 'o1', name: 'Acme', taxId: 'T1', role: 'OWNER' },
        { id: 'o2', name: 'Beta', taxId: undefined, role: 'DISPATCHER' },
      ]);
      const args = prisma.organizationMembership.findMany.mock.calls[0][0];
      expect(args.where).toEqual({ accountId: 'u1' });
      expect(args.orderBy).toEqual({ createdAt: 'asc' });
    });

    it('returns an empty list for users with no organizations', async () => {
      prisma.organizationMembership.findMany = vi.fn().mockResolvedValue([]);
      expect(await service.listMyOrganizations('u1')).toEqual([]);
    });
  });

  describe('getOrganization', () => {
    it('denies non-members (tenant isolation)', async () => {
      prisma.organizationMembership.findUnique.mockResolvedValue(null);
      await expect(service.getOrganization('o1', 'outsider')).rejects.toThrow(ForbiddenException);
      expect(prisma.organization.findUnique).not.toHaveBeenCalled();
    });

    it('scopes the membership lookup to the org and caller', async () => {
      prisma.organizationMembership.findUnique.mockResolvedValue({ role: 'MEMBER' });
      prisma.organization.findUnique.mockResolvedValue({ id: 'o1' });
      expect(await service.getOrganization('o1', 'u1')).toEqual({ id: 'o1' });
      expect(prisma.organizationMembership.findUnique).toHaveBeenCalledWith({
        where: { organizationId_accountId: { organizationId: 'o1', accountId: 'u1' } },
      });
    });
  });

  describe('addMember', () => {
    it.each(['MEMBER', 'DISPATCHER'])('rejects a %s caller', async (role) => {
      prisma.organizationMembership.findUnique.mockResolvedValue({ role });
      await expect(service.addMember('o1', 'c', 'n')).rejects.toThrow('Only owners and admins');
    });

    it('rejects callers who are not in the org', async () => {
      prisma.organizationMembership.findUnique.mockResolvedValue(null);
      await expect(service.addMember('o1', 'c', 'n')).rejects.toThrow(ForbiddenException);
    });

    it('lets an owner add a member, defaulting to MEMBER', async () => {
      prisma.organizationMembership.findUnique.mockResolvedValue({ role: 'OWNER' });
      await service.addMember('o1', 'c', 'n');
      expect(prisma.organizationMembership.create).toHaveBeenCalledWith({
        data: { organizationId: 'o1', accountId: 'n', role: 'MEMBER' },
      });
    });

    it('lets an owner grant OWNER', async () => {
      prisma.organizationMembership.findUnique.mockResolvedValue({ role: 'OWNER' });
      await service.addMember('o1', 'c', 'n', 'OWNER' as any);
      expect(prisma.organizationMembership.create).toHaveBeenCalled();
    });

    it('prevents an org ADMIN from escalating anyone to OWNER', async () => {
      prisma.organizationMembership.findUnique.mockResolvedValue({ role: 'ADMIN' });
      await expect(service.addMember('o1', 'c', 'n', 'OWNER' as any)).rejects.toThrow('Only owners can grant');
      expect(prisma.organizationMembership.create).not.toHaveBeenCalled();
    });

    it('lets an org ADMIN add lower roles', async () => {
      prisma.organizationMembership.findUnique.mockResolvedValue({ role: 'ADMIN' });
      await service.addMember('o1', 'c', 'n', 'DISPATCHER' as any);
      expect(prisma.organizationMembership.create).toHaveBeenCalled();
    });
  });
});
