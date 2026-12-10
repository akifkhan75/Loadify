import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { CountriesService } from './countries.service.js';

describe('CountriesService', () => {
  let prisma: any;
  let service: CountriesService;

  beforeEach(() => {
    prisma = {
      countryConfig: { create: vi.fn(), findUnique: vi.fn(), update: vi.fn(), findMany: vi.fn() },
      auditLog: { create: vi.fn().mockResolvedValue({}) },
    };
    service = new CountriesService(prisma);
  });

  it.each(['USER', 'DRIVER'])('forbids %s from creating or updating configs', async (role) => {
    await expect(service.createCountry('a', role as any, {})).rejects.toThrow(ForbiddenException);
    await expect(service.updateCountry('a', role as any, 'id', {})).rejects.toThrow(ForbiddenException);
    expect(prisma.countryConfig.create).not.toHaveBeenCalled();
  });

  it('creates a config and audits it', async () => {
    prisma.countryConfig.create.mockResolvedValue({ id: 'c1', code: 'PK' });
    expect(await service.createCountry('adm', 'ADMIN' as any, { code: 'PK' })).toEqual({ id: 'c1', code: 'PK' });
    expect(prisma.auditLog.create.mock.calls[0][0].data).toMatchObject({
      actorId: 'adm',
      action: 'CREATE_COUNTRY_CONFIG',
      entityId: 'c1',
      details: { code: 'PK' },
    });
  });

  it('404s when updating a missing config', async () => {
    prisma.countryConfig.findUnique.mockResolvedValue(null);
    await expect(service.updateCountry('adm', 'ADMIN' as any, 'x', {})).rejects.toThrow(NotFoundException);
    expect(prisma.countryConfig.update).not.toHaveBeenCalled();
  });

  it('updates a config, recording the changes in the audit log', async () => {
    prisma.countryConfig.findUnique.mockResolvedValue({ id: 'c1' });
    prisma.countryConfig.update.mockResolvedValue({ id: 'c1', code: 'PK' });
    await service.updateCountry('adm', 'ADMIN' as any, 'c1', { taxRatePercent: 18 });
    expect(prisma.auditLog.create.mock.calls[0][0].data).toMatchObject({
      action: 'UPDATE_COUNTRY_CONFIG',
      details: { code: 'PK', changes: { taxRatePercent: 18 } },
    });
  });

  it('lists only active countries with their service areas', async () => {
    await service.getActiveCountries();
    expect(prisma.countryConfig.findMany).toHaveBeenCalledWith({ where: { isActive: true }, include: { serviceAreas: true } });
  });

  it('looks up a country by code or 404s', async () => {
    prisma.countryConfig.findUnique.mockResolvedValueOnce({ code: 'PK' });
    expect(await service.getCountryByCode('PK')).toEqual({ code: 'PK' });
    prisma.countryConfig.findUnique.mockResolvedValueOnce(null);
    await expect(service.getCountryByCode('ZZ')).rejects.toThrow(NotFoundException);
  });
});
