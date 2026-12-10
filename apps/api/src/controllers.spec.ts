import 'reflect-metadata';
import { ServiceUnavailableException } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AiController } from './ai/ai.controller.js';
import { BusinessController } from './business/business.controller.js';
import { CargoController } from './cargo/cargo.controller.js';
import { ChatController } from './chat/chat.controller.js';
import { CountriesController } from './countries/countries.controller.js';
import { DriverController } from './driver/driver.controller.js';
import { OffersController } from './offers/offers.controller.js';
import { OrganizationsController } from './organizations/organizations.controller.js';
import { ServiceAreasController } from './service-areas/service-areas.controller.js';
import { ShipmentsController } from './shipments/shipments.controller.js';
import { PricingController } from './pricing/pricing.controller.js';
import { BookingsController } from './bookings/bookings.controller.js';
import { StorageController } from './storage/storage.controller.js';
import { SupportController } from './support/support.controller.js';
import { TrackingController } from './tracking/tracking.controller.js';
import { VehiclesController } from './vehicles/vehicles.controller.js';
import { VerificationsController } from './verifications/verifications.controller.js';
import { ROLES_KEY } from './common/decorators/roles.decorator.js';
import { PERMISSIONS_KEY } from './common/decorators/permissions.decorator.js';

const user = { id: 'u1', role: 'USER', mobile: '+92' };
const guardNames = (target: any, method?: string): string[] =>
  (Reflect.getMetadata('__guards__', method ? target.prototype[method] : target) ?? []).map((g: any) => g.name);
const mock = (...names: string[]) => Object.fromEntries(names.map((n) => [n, vi.fn().mockResolvedValue({ n })])) as any;

describe('PricingController', () => {
  it('is admin-only behind the full guard stack and always passes the acting admin', async () => {
    const s = mock('listRateCards', 'createRateCard', 'updateRateCard');
    const c = new PricingController(s);
    await c.list();
    await c.create({ id: 'adm' }, { currency: 'PKR', baseFareMinor: 1, perKmMinor: 1, perExtraKgMinor: 1 });
    expect(s.createRateCard).toHaveBeenCalledWith('adm', expect.objectContaining({ currency: 'PKR' }));
    await c.update({ id: 'adm' }, 'rc1', { perKmMinor: 9 });
    expect(s.updateRateCard).toHaveBeenCalledWith('adm', 'rc1', { perKmMinor: 9 });
    expect(guardNames(PricingController)).toEqual(['JwtAuthGuard', 'RolesGuard', 'PermissionsGuard', 'AdminIpAllowlistGuard', 'MfaGuard']);
    expect(Reflect.getMetadata(ROLES_KEY, PricingController)).toEqual(['ADMIN']);
    expect(Reflect.getMetadata(PERMISSIONS_KEY, PricingController)).toEqual(['pricing.manage']);
  });
});

describe('AppController', () => {
  it('serves hello and liveness', () => {
    const c = new AppController({ getHello: () => 'hi' } as any, {} as any);
    expect(c.getHello()).toBe('hi');
    expect(c.getHealth()).toMatchObject({ status: 'OK' });
  });

  it('reports ready when the database answers and 503s with details when it does not', async () => {
    const ok = new AppController({} as any, { $queryRaw: vi.fn().mockResolvedValue([1]) } as any);
    expect(await ok.getReadiness()).toMatchObject({ status: 'READY', checks: { database: 'up' } });
    const down = new AppController({} as any, { $queryRaw: vi.fn().mockRejectedValue(new Error('x')) } as any);
    const err: any = await down.getReadiness().catch((e) => e);
    expect(err).toBeInstanceOf(ServiceUnavailableException);
    expect(err.getResponse()).toMatchObject({ status: 'NOT_READY', checks: { database: 'down' } });
  });
});

describe('thin controllers pass the authenticated identity, never a client-supplied one', () => {
  it('ai', async () => {
    const s = mock('parseBookingPrompt');
    await new AiController(s).parseBooking(user, { prompt: 'Lahore to Karachi' });
    expect(s.parseBookingPrompt).toHaveBeenCalledWith('u1', 'Lahore to Karachi');
  });

  it('business', async () => {
    const s = mock('uploadShipmentsCsv', 'getImportBatches', 'createRecurringTemplate', 'getRecurringTemplates', 'getOrgShipments', 'getDashboard');
    const c = new BusinessController(s);
    await c.uploadCsv('o1', user, { rows: [{ a: 1 }] as any });
    expect(s.uploadShipmentsCsv).toHaveBeenCalledWith('o1', 'u1', [{ a: 1 }]);
    await c.getImports('o1', user);
    expect(s.getImportBatches).toHaveBeenCalledWith('o1', 'u1');
    await c.createRecurring('o1', user, { cronExpression: '0 9 * * 1', payloadTemplate: { a: 1 }, timezone: 'Asia/Karachi' });
    expect(s.createRecurringTemplate).toHaveBeenCalledWith('o1', 'u1', '0 9 * * 1', { a: 1 }, 'Asia/Karachi');
    await c.getRecurring('o1', user);
    expect(s.getRecurringTemplates).toHaveBeenCalledWith('o1', 'u1');
    await c.getDashboard('o1', user);
    expect(s.getDashboard).toHaveBeenCalledWith('o1', 'u1');
    await c.getShipments('o1', user);
    expect(s.getOrgShipments).toHaveBeenCalledWith('o1', 'u1');
  });

  it('cargo', async () => {
    const s = mock('createCargoProfile', 'checkCompatibility');
    const c = new CargoController(s);
    await c.createCargoProfile(user, 's1', { weight: 1 });
    expect(s.createCargoProfile).toHaveBeenCalledWith('u1', 's1', { weight: 1 });
    await c.checkCompatibility('c1', 'v1');
    expect(s.checkCompatibility).toHaveBeenCalledWith('c1', 'v1');
  });

  it('chat takes the sender from the JWT and ignores any senderId in the body', async () => {
    const s = mock('getChatHistory', 'sendMessage');
    const c = new ChatController(s);
    await c.getChatHistory('c1', user);
    expect(s.getChatHistory).toHaveBeenCalledWith('c1', 'u1');
    await c.sendMessage('c1', user, { text: 'hi', senderId: 'victim' } as any);
    expect(s.sendMessage).toHaveBeenCalledWith('c1', 'u1', 'hi');
  });

  it('countries: public reads, admin writes behind JWT + IP + MFA', async () => {
    const s = mock('getActiveCountries', 'getCountryByCode', 'createCountry', 'updateCountry');
    const c = new CountriesController(s);
    await c.getActiveCountries();
    await c.getCountryByCode('PK');
    expect(s.getCountryByCode).toHaveBeenCalledWith('PK');
    await c.createCountry({ id: 'adm', role: 'ADMIN' }, { code: 'PK' } as any);
    expect(s.createCountry).toHaveBeenCalledWith('adm', 'ADMIN', { code: 'PK' });
    await c.updateCountry('c1', { id: 'adm', role: 'ADMIN' }, { x: 1 } as any);
    expect(s.updateCountry).toHaveBeenCalledWith('adm', 'ADMIN', 'c1', { x: 1 });
    for (const m of ['createCountry', 'updateCountry']) {
      expect(guardNames(CountriesController, m)).toEqual(['JwtAuthGuard', 'AdminIpAllowlistGuard', 'MfaGuard']);
    }
  });

  it('driver: DRIVER-only, uses the JWT identity', async () => {
    const s = mock('getDashboard', 'listMyJobs', 'listOpenOffers', 'setOnline');
    const c = new DriverController(s);
    await c.getDashboard({ id: 'drv' });
    expect(s.getDashboard).toHaveBeenCalledWith('drv');
    await c.setStatus({ id: 'drv' }, { isOnline: true });
    expect(s.setOnline).toHaveBeenCalledWith('drv', true);
    await c.listJobs({ id: 'drv' });
    expect(s.listMyJobs).toHaveBeenCalledWith('drv');
    await c.listOffers({ id: 'drv' });
    expect(s.listOpenOffers).toHaveBeenCalledWith('drv');
    expect(Reflect.getMetadata(ROLES_KEY, DriverController)).toEqual(['DRIVER']);
    expect(guardNames(DriverController)).toEqual(['JwtAuthGuard', 'RolesGuard']);
  });

  it('offers', async () => {
    const s = mock('getDriverOffers', 'driverCounterOffer', 'driverAcceptOffer', 'userAcceptOffer');
    const c = new OffersController(s);
    await c.getDriverOffers(user);
    expect(s.getDriverOffers).toHaveBeenCalledWith('u1');
    await c.driverCounterOffer(user, 'o1', { amount: 5, terms: 't' });
    expect(s.driverCounterOffer).toHaveBeenCalledWith('u1', 'o1', 5, 't', undefined);
    await c.driverCounterOffer(user, 'o1', { amount: 5, proposedSchedule: '2030-01-01T10:00:00Z' });
    expect(s.driverCounterOffer).toHaveBeenLastCalledWith('u1', 'o1', 5, undefined, new Date('2030-01-01T10:00:00Z'));
    await c.driverAcceptOffer(user, 'o1');
    expect(s.driverAcceptOffer).toHaveBeenCalledWith('u1', 'o1');
    await c.userAcceptOffer(user, 'o1');
    expect(s.userAcceptOffer).toHaveBeenCalledWith('u1', 'o1');
  });

  it('organizations', async () => {
    const s = mock('createOrganization', 'getOrganization', 'addMember', 'listMyOrganizations');
    const c = new OrganizationsController(s);
    await c.createOrg(user, { name: 'Acme', taxId: 'T' } as any);
    expect(s.createOrganization).toHaveBeenCalledWith('u1', 'Acme', 'T');
    await c.listMine(user);
    expect(s.listMyOrganizations).toHaveBeenCalledWith('u1');
    await c.getOrg(user, 'o1');
    expect(s.getOrganization).toHaveBeenCalledWith('o1', 'u1');
    await c.addMember(user, 'o1', { accountId: 'a2', role: 'MEMBER' } as any);
    expect(s.addMember).toHaveBeenCalledWith('o1', 'u1', 'a2', 'MEMBER');
  });

  it('service areas: public list, admin-only create behind the full guard stack', async () => {
    const s = mock('getActiveServiceAreas', 'createServiceArea');
    const c = new ServiceAreasController(s);
    await c.getActiveServiceAreas();
    await c.createServiceArea({ name: 'Lahore', polygon: { a: 1 } });
    expect(s.createServiceArea).toHaveBeenCalledWith('Lahore', { a: 1 });
    expect(guardNames(ServiceAreasController, 'createServiceArea')).toEqual(['JwtAuthGuard', 'RolesGuard', 'AdminIpAllowlistGuard', 'MfaGuard']);
    expect(Reflect.getMetadata(ROLES_KEY, ServiceAreasController.prototype.createServiceArea)).toEqual(['ADMIN']);
  });

  it('shipments', async () => {
    const s = mock('createShipment', 'requestQuote', 'confirmShipment', 'saveLocation', 'getHandoverCodes', 'resetHandover', 'listMyShipments', 'getMyShipment', 'listOffersForMyShipment', 'listVehicleCategories', 'listSavedLocations', 'deleteSavedLocation');
    const c = new ShipmentsController(s);
    await c.createShipment(user, { a: 1 } as any);
    expect(s.createShipment).toHaveBeenCalledWith('u1', { a: 1, pickupTime: undefined });
    await c.createShipment(user, { scheduledPickupTime: '2030-01-01T10:00:00Z' } as any);
    expect(s.createShipment).toHaveBeenLastCalledWith('u1', { pickupTime: '2030-01-01T10:00:00Z' });
    await c.createShipment(user, { pickupTime: 'A', scheduledPickupTime: 'B' } as any);
    expect(s.createShipment).toHaveBeenLastCalledWith('u1', { pickupTime: 'A' });
    await c.requestQuote(user, 's1');
    expect(s.requestQuote).toHaveBeenCalledWith('u1', 's1');
    await c.confirmShipment(user, 's1');
    expect(s.confirmShipment).toHaveBeenCalledWith('u1', 's1');
    await c.resetHandover({ id: 'adm' }, 's1', { reason: 'driver locked out, verified' });
    expect(s.resetHandover).toHaveBeenLastCalledWith('adm', 's1', 'driver locked out, verified', false);
    await c.resetHandover({ id: 'adm' }, 's1', { reason: 'code leaked in public chat', regenerate: true });
    expect(s.resetHandover).toHaveBeenLastCalledWith('adm', 's1', 'code leaked in public chat', true);
    expect(guardNames(ShipmentsController, 'resetHandover')).toEqual(['RolesGuard', 'PermissionsGuard', 'AdminIpAllowlistGuard', 'MfaGuard']);
    expect(Reflect.getMetadata(ROLES_KEY, ShipmentsController.prototype.resetHandover)).toEqual(['ADMIN']);
    expect(Reflect.getMetadata(PERMISSIONS_KEY, ShipmentsController.prototype.resetHandover)).toEqual(['support.resolve']);
    expect(guardNames(ShipmentsController)).toEqual(['JwtAuthGuard']);
    await c.listLocations(user);
    expect(s.listSavedLocations).toHaveBeenCalledWith('u1');
    await c.deleteLocation(user, 'l1');
    expect(s.deleteSavedLocation).toHaveBeenCalledWith('u1', 'l1');
    await c.vehicleCategories();
    expect(s.listVehicleCategories).toHaveBeenCalled();
    await c.listMine(user);
    expect(s.listMyShipments).toHaveBeenCalledWith('u1');
    await c.getMine(user, 's1');
    expect(s.getMyShipment).toHaveBeenCalledWith('u1', 's1');
    await c.offers(user, 's1');
    expect(s.listOffersForMyShipment).toHaveBeenCalledWith('u1', 's1');
    await c.getHandoverCodes(user, 's1');
    expect(s.getHandoverCodes).toHaveBeenCalledWith('u1', 's1');
    await c.saveLocation(user, { lat: 1 } as any);
    expect(s.saveLocation).toHaveBeenCalledWith('u1', { lat: 1 });
  });

  it('bookings pass id, actor and role to the state machine', async () => {
    const s = mock('transition', 'getEvents');
    const c = new BookingsController(s);
    await c.transition({ id: 'drv', role: 'DRIVER' }, 'b1', { status: 'IN_TRANSIT' as any, reason: 'r' });
    expect(s.transition).toHaveBeenCalledWith('b1', 'drv', 'DRIVER', 'IN_TRANSIT', 'r');
    await c.getEvents({ id: 'drv', role: 'DRIVER' }, 'b1');
    expect(s.getEvents).toHaveBeenCalledWith('b1', 'drv', 'DRIVER');
  });

  it('tracking', async () => {
    const s = mock('getLatestLocation', 'submitProofOfPickup', 'submitProofOfDelivery');
    const c = new TrackingController(s);
    await c.getLatestLocation(user, 's1');
    expect(s.getLatestLocation).toHaveBeenCalledWith('u1', 's1');
    await c.submitProofOfPickup(user, 's1', { otpProvided: '1' });
    expect(s.submitProofOfPickup).toHaveBeenCalledWith('u1', 's1', { otpProvided: '1' });
    await c.submitProofOfDelivery(user, 's1', { otpProvided: '2' });
    expect(s.submitProofOfDelivery).toHaveBeenCalledWith('u1', 's1', { otpProvided: '2' });
    // the mobile app / api-client send `otpCode`
    await c.submitProofOfDelivery(user, 's1', { otpCode: '9999', notes: 'n' });
    expect(s.submitProofOfDelivery).toHaveBeenLastCalledWith('u1', 's1', { notes: 'n', otpProvided: '9999' });
    await c.submitProofOfPickup(user, 's1', { otpCode: '8888' });
    expect(s.submitProofOfPickup).toHaveBeenLastCalledWith('u1', 's1', { otpProvided: '8888' });
  });

  it('vehicles: admin approval is fully guarded', async () => {
    const s = mock('createVehicle', 'getMyVehicles', 'uploadDocument', 'approveVehicle');
    const c = new VehiclesController(s);
    await c.createVehicle(user, { make: 'x' } as any);
    expect(s.createVehicle).toHaveBeenCalledWith('u1', { make: 'x' });
    await c.getMyVehicles(user);
    expect(s.getMyVehicles).toHaveBeenCalledWith('u1');
    await c.uploadDocument(user, 'v1', { type: 'INSURANCE' as any, fileUrl: 'u', expiresAt: '2030-01-01' });
    expect(s.uploadDocument).toHaveBeenCalledWith('u1', 'v1', 'INSURANCE', 'u', new Date('2030-01-01'));
    await c.approveVehicle({ id: 'adm' }, 'v1');
    expect(s.approveVehicle).toHaveBeenCalledWith('adm', 'v1');
    expect(guardNames(VehiclesController, 'approveVehicle')).toEqual(['JwtAuthGuard', 'RolesGuard', 'AdminIpAllowlistGuard', 'MfaGuard']);
    expect(Reflect.getMetadata(ROLES_KEY, VehiclesController.prototype.approveVehicle)).toEqual(['ADMIN']);
  });

  it('verifications: review needs ADMIN, permission, IP allowlist and MFA', async () => {
    const s = mock('submitDocument', 'getMyDocuments', 'reviewDocument');
    const c = new VerificationsController(s);
    await c.submitDocument(user, { documentType: 'CNIC', fileUrl: 'u' } as any);
    expect(s.submitDocument).toHaveBeenCalledWith('u1', 'CNIC', 'u');
    await c.getMyDocuments(user);
    expect(s.getMyDocuments).toHaveBeenCalledWith('u1');
    await c.reviewDocument({ id: 'adm' }, 'd1', { status: 'APPROVED', reason: 'ok' } as any);
    expect(s.reviewDocument).toHaveBeenCalledWith('adm', 'd1', 'APPROVED', 'ok');
    expect(guardNames(VerificationsController, 'reviewDocument')).toEqual(['PermissionsGuard', 'AdminIpAllowlistGuard', 'MfaGuard']);
    expect(Reflect.getMetadata(PERMISSIONS_KEY, VerificationsController.prototype.reviewDocument)).toEqual(['verification.review']);
  });

  it('support: every admin action carries the IP + MFA guards', async () => {
    const s = mock('createCase', 'getCases', 'updateCase', 'createReview', 'moderateReview');
    const c = new SupportController(s);
    await c.createCase(user, { type: 'DAMAGE' as any, subject: 's', description: 'd' });
    expect(s.createCase).toHaveBeenCalledWith('u1', { type: 'DAMAGE', subject: 's', description: 'd' });
    await c.getCases(user);
    expect(s.getCases).toHaveBeenCalledWith('u1', 'USER');
    await c.updateCase('c1', { id: 'adm', role: 'ADMIN' }, { status: 'RESOLVED' as any });
    expect(s.updateCase).toHaveBeenCalledWith('adm', 'ADMIN', 'c1', { status: 'RESOLVED' });
    await c.createReview(user, { shipmentId: 's', revieweeId: 'r', rating: 5 });
    expect(s.createReview).toHaveBeenCalledWith('u1', { shipmentId: 's', revieweeId: 'r', rating: 5 });
    await c.moderateReview('r1', { id: 'adm', role: 'ADMIN' }, { isModerated: true, moderationReason: 'x' });
    expect(s.moderateReview).toHaveBeenCalledWith('adm', 'ADMIN', 'r1', { isModerated: true, moderationReason: 'x' });
    for (const m of ['updateCase', 'moderateReview']) {
      expect(guardNames(SupportController, m)).toEqual(expect.arrayContaining(['AdminIpAllowlistGuard', 'MfaGuard']));
    }
  });

  it('storage: validates meta, issues keys under allowed prefixes, and verifies signatures', () => {
    const s: any = {
      validateUploadMeta: vi.fn(),
      newObjectKey: vi.fn().mockReturnValue('uploads/k'),
      createSignedUrl: vi.fn().mockReturnValue({ url: 'u' }),
      verifySignedUrl: vi.fn().mockReturnValue(true),
    };
    const c = new StorageController(s);
    expect(c.presign({ filename: 'a.png', mimeType: 'image/png', sizeBytes: 5, operation: 'upload', prefix: '' })).toEqual({ url: 'u' });
    expect(s.validateUploadMeta).toHaveBeenCalledWith('image/png', 5);
    expect(s.newObjectKey).toHaveBeenCalledWith('uploads', 'a.png');
    expect(s.createSignedUrl).toHaveBeenCalledWith('uploads/k', 'upload');
    c.presign({ filename: 'a.png', mimeType: 'image/png', sizeBytes: 5, operation: 'upload', prefix: 'documents' });
    expect(s.newObjectKey).toHaveBeenLastCalledWith('documents', 'a.png');
    expect(c.verify({ objectKey: 'k', op: 'upload', exp: '1', sig: 's' })).toEqual({ valid: true });
    expect(guardNames(StorageController)).toEqual(['JwtAuthGuard']);
  });
});
