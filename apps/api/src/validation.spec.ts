import 'reflect-metadata';
import { ArgumentMetadata, BadRequestException, ValidationPipe } from '@nestjs/common';
import { ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import { RouteParamtypes } from '@nestjs/common/enums/route-paramtypes.enum';

import { AuthController } from './auth/auth.controller.js';
import { AiController } from './ai/ai.controller.js';
import { BookingsController } from './bookings/bookings.controller.js';
import { BusinessController } from './business/business.controller.js';
import { CargoController } from './cargo/cargo.controller.js';
import { ChatController } from './chat/chat.controller.js';
import { CountriesController } from './countries/countries.controller.js';
import { DriverController } from './driver/driver.controller.js';
import { OffersController } from './offers/offers.controller.js';
import { OrganizationsController } from './organizations/organizations.controller.js';
import { PaymentsController } from './payments/payments.controller.js';
import { ServiceAreasController } from './service-areas/service-areas.controller.js';
import { ShipmentsController } from './shipments/shipments.controller.js';
import { StorageController } from './storage/storage.controller.js';
import { SupportController } from './support/support.controller.js';
import { TrackingController } from './tracking/tracking.controller.js';
import { VehiclesController } from './vehicles/vehicles.controller.js';
import { VerificationsController } from './verifications/verifications.controller.js';

import { CreateShipmentDto, ResetHandoverDto, SaveLocationDto } from './shipments/dto/shipment.dto.js';
import { CargoProfileDto } from './cargo/dto/cargo.dto.js';
import { DriverCounterOfferDto } from './offers/dto/offer.dto.js';
import { CreateVehicleDto, UploadVehicleDocumentDto } from './vehicles/dto/vehicle.dto.js';
import { TransitionBookingDto } from './bookings/dto/booking.dto.js';
import { CashCollectDto, CreatePaymentIntentDto } from './payments/dto/payment.dto.js';
import { CreateReviewDto, CreateSupportCaseDto, ModerateReviewDto, UpdateSupportCaseDto } from './support/dto/support.dto.js';
import { ProofOfDeliveryDto, ProofOfPickupDto } from './tracking/dto/proof.dto.js';
import { ParseBookingDto } from './ai/dto/ai.dto.js';
import { CreateCountryDto, UpdateCountryDto } from './countries/dto/country.dto.js';
import { CreateServiceAreaDto } from './service-areas/dto/service-area.dto.js';
import { SetOnlineDto } from './driver/dto/driver.dto.js';
import { RegisterDeviceDto, UnregisterDeviceDto } from './notifications/dto/notifications.dto.js';
import { CreateRateCardDto, UpdateRateCardDto } from './pricing/dto/rate-card.dto.js';
import { CreateRecurringTemplateDto, UploadShipmentsCsvDto } from './business/dto/business.dto.js';
import { SendMessageDto } from './chat/dto/chat.dto.js';
import { isIanaTimezone } from './common/validation/iana-timezone.js';
import { VerifySignedUrlQueryDto } from './storage/dto/storage-query.dto.js';
import { ParseUUIDPipe } from '@nestjs/common';

const pipe = new ValidationPipe({ whitelist: true, transform: true });
const meta = (metatype: any): ArgumentMetadata => ({ type: 'body', metatype });
const run = (dto: any, value: unknown) => pipe.transform(value, meta(dto));
const ok = async (dto: any, value: unknown) => expect(await run(dto, value)).toBeDefined();
const bad = async (dto: any, value: unknown, re?: RegExp) => {
  const err: any = await run(dto, value).then(() => null, (e) => e);
  expect(err, `expected ${JSON.stringify(value)} to be rejected`).toBeInstanceOf(BadRequestException);
  if (re) expect(JSON.stringify(err.getResponse())).toMatch(re);
};

function bodyParamTypes(controller: any): { where: string; type: any }[] {
  const found: { where: string; type: any }[] = [];
  for (const method of Object.getOwnPropertyNames(controller.prototype)) {
    if (method === 'constructor') continue;
    const args = Reflect.getMetadata(ROUTE_ARGS_METADATA, controller, method) ?? {};
    const types = Reflect.getMetadata('design:paramtypes', controller.prototype, method) ?? [];
    for (const [key, value] of Object.entries<any>(args)) {
      if (Number(key.split(':')[0]) === RouteParamtypes.BODY && !value.data) {
        found.push({ where: `${controller.name}.${method}`, type: types[value.index] });
      }
    }
  }
  return found;
}

describe('every @Body() is a validated DTO class', () => {
  const controllers: any[] = [
    AuthController, AiController, BookingsController, BusinessController, CargoController, ChatController,
    CountriesController, DriverController, OffersController, OrganizationsController, PaymentsController,
    ServiceAreasController, ShipmentsController, StorageController, SupportController, TrackingController,
    VehiclesController, VerificationsController,
  ];
  // Raw provider payload: authenticity comes from the HMAC signature, not DTO validation.
  const exempt = new Set(['PaymentsController.handleWebhook']);

  const isUnvalidated = (t: any) => !t || [Object, Array, String, Number, Boolean].includes(t);

  it.each(controllers.map((c) => [c.name, c]))('%s', (_name, controller) => {
    const offenders = bodyParamTypes(controller)
      .filter(({ where, type }) => isUnvalidated(type) && !exempt.has(where))
      .map((o) => o.where);
    expect(offenders).toEqual([]);
  });

  it('actually inspects the controllers (guard against a vacuous pass)', () => {
    const all = controllers.flatMap(bodyParamTypes);
    expect(all.length).toBeGreaterThanOrEqual(25);
    expect(all.some(({ where }) => where === 'PaymentsController.handleWebhook')).toBe(true);
  });

  it('flags an untyped body when one is introduced', () => {
    class Sloppy {
      handler(_body: any) {}
    }
    Reflect.defineMetadata('design:paramtypes', [Object], Sloppy.prototype, 'handler');
    Reflect.defineMetadata(ROUTE_ARGS_METADATA, { [`${RouteParamtypes.BODY}:0`]: { index: 0, data: undefined, pipes: [] } }, Sloppy, 'handler');
    const found = bodyParamTypes(Sloppy);
    expect(found).toHaveLength(1);
    expect(isUnvalidated(found[0].type)).toBe(true);
  });
});

describe('every id path parameter is UUID-validated', () => {
  const controllers: any[] = [
    AuthController, BookingsController, BusinessController, CargoController, ChatController, CountriesController,
    DriverController, OffersController, OrganizationsController, PaymentsController, ShipmentsController,
    SupportController, TrackingController, VehiclesController, VerificationsController,
  ];

  function idParams(controller: any): { where: string; name: string; pipes: any[] }[] {
    const found: { where: string; name: string; pipes: any[] }[] = [];
    for (const method of Object.getOwnPropertyNames(controller.prototype)) {
      if (method === 'constructor') continue;
      const args = Reflect.getMetadata(ROUTE_ARGS_METADATA, controller, method) ?? {};
      for (const [key, value] of Object.entries<any>(args)) {
        if (Number(key.split(':')[0]) !== RouteParamtypes.PARAM) continue;
        if (typeof value.data === 'string' && /^(id|\w+Id)$/.test(value.data)) {
          found.push({ where: `${controller.name}.${method}`, name: value.data, pipes: value.pipes ?? [] });
        }
      }
    }
    return found;
  }

  it.each(controllers.map((c) => [c.name, c]))('%s', (_n, controller) => {
    const offenders = idParams(controller)
      .filter(({ pipes }) => !pipes.some((p: any) => p instanceof ParseUUIDPipe))
      .map((o) => `${o.where}(${o.name})`);
    expect(offenders).toEqual([]);
  });

  it('actually inspects the id params (guard against a vacuous pass)', () => {
    expect(controllers.flatMap(idParams).length).toBeGreaterThanOrEqual(25);
  });

  it('ParseUUIDPipe rejects non-UUIDs with a 400', async () => {
    const p = new ParseUUIDPipe();
    await expect(p.transform("1; DROP TABLE", { type: 'param' })).rejects.toBeInstanceOf(BadRequestException);
    await expect(p.transform('active-job-1', { type: 'param' })).rejects.toBeInstanceOf(BadRequestException);
    expect(await p.transform('33333333-3333-4333-8333-333333333333', { type: 'param' })).toBe('33333333-3333-4333-8333-333333333333');
  });
});

describe('storage verify query', () => {
  it('requires bounded strings', async () => {
    const q = (v: unknown) => pipe.transform(v, { type: 'query', metatype: VerifySignedUrlQueryDto });
    expect(await q({ objectKey: 'k', op: 'upload', exp: '1', sig: 'abc' })).toBeDefined();
    await expect(q({ objectKey: 'k', op: 'upload', exp: '1' })).rejects.toBeInstanceOf(BadRequestException);
    await expect(q({ objectKey: 'x'.repeat(513), op: 'u', exp: '1', sig: 's' })).rejects.toBeInstanceOf(BadRequestException);
    await expect(q({ objectKey: ['a', 'b'], op: 'u', exp: '1', sig: 's' })).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('CreateShipmentDto', () => {
  const valid = { pickupLat: 31.5, pickupLng: 74.3, dropoffLat: 24.8, dropoffLng: 67 };

  it('vehicleCategoryId must be a UUID when given', async () => {
    await ok(CreateShipmentDto, { ...valid, vehicleCategoryId: '3f2b1c9e-8d4a-4f6b-9c1e-2a7d5e8f0b13' });
    await bad(CreateShipmentDto, { ...valid, vehicleCategoryId: 'truck' });
    await bad(CreateShipmentDto, { ...valid, vehicleCategoryId: 5 });
  });

  it('accepts a minimal and a full shipment', async () => {
    await ok(CreateShipmentDto, valid);
    await ok(CreateShipmentDto, { ...valid, scheduledPickupTime: '2030-01-01T10:00:00Z' });
    expect(((await run(CreateShipmentDto, { ...valid, pickupAddress: 'Lahore', dropoffAddress: 'Karachi' })) as any).pickupAddress).toBe('Lahore');
    await bad(CreateShipmentDto, { ...valid, pickupAddress: 'x'.repeat(301) });
    await bad(CreateShipmentDto, { ...valid, scheduledPickupTime: 'whenever' });
    await ok(CreateShipmentDto, {
      ...valid,
      pickupTime: '2030-01-01T10:00:00Z',
      cargo: { weight: 100, cargoType: 'FRAGILE', description: 'boxes' },
      stops: [{ lat: 30, lng: 70, address: 'x' }],
    });
  });

  it.each([
    ['string coordinate', { ...valid, pickupLat: '31.5' }],
    ['latitude out of range', { ...valid, pickupLat: 91 }],
    ['longitude out of range', { ...valid, dropoffLng: -181 }],
    ['NaN coordinate', { ...valid, pickupLng: NaN }],
    ['missing coordinate', { pickupLat: 1, pickupLng: 1, dropoffLat: 1 }],
    ['bad pickupTime', { ...valid, pickupTime: 'tomorrow-ish' }],
    ['negative cargo weight', { ...valid, cargo: { weight: -5 } }],
    ['unknown cargo type', { ...valid, cargo: { weight: 5, cargoType: 'NUCLEAR' } }],
    ['invalid stop coordinate', { ...valid, stops: [{ lat: 200, lng: 0 }] }],
    ['too many stops', { ...valid, stops: Array.from({ length: 21 }, () => ({ lat: 1, lng: 1 })) }],
  ])('rejects %s', async (_n, v) => bad(CreateShipmentDto, v));

  it('strips unknown properties instead of passing them on (no mass assignment)', async () => {
    const out: any = await run(CreateShipmentDto, { ...valid, status: 'DELIVERED', userId: 'someone-else', price: 1 });
    expect(out.status).toBeUndefined();
    expect(out.userId).toBeUndefined();
    expect(out.price).toBeUndefined();
  });
});

describe('small body DTOs', () => {
  it('ResetHandoverDto requires a meaningful reason', async () => {
    await ok(ResetHandoverDto, { reason: 'driver locked out; identity confirmed' });
    await ok(ResetHandoverDto, { reason: 'customer reports the code leaked', regenerate: true });
    await bad(ResetHandoverDto, {});
    await bad(ResetHandoverDto, { reason: 'ok' });
    await bad(ResetHandoverDto, { reason: 'x'.repeat(501) });
    await bad(ResetHandoverDto, { reason: 'long enough reason', regenerate: 'yes' });
  });

  it('SaveLocationDto', async () => {
    await ok(SaveLocationDto, { name: 'Home', lat: 1, lng: 2 });
    await bad(SaveLocationDto, { name: '', lat: 1, lng: 2 });
    await bad(SaveLocationDto, { name: 'x', lat: 100, lng: 2 });
  });

  it('CargoProfileDto', async () => {
    await ok(CargoProfileDto, { weight: 1 });
    await bad(CargoProfileDto, { weight: 0 });
    await bad(CargoProfileDto, { weight: 'heavy' });
    await bad(CargoProfileDto, { weight: 1, length: -1 });
  });

  it('DriverCounterOfferDto: integer minor units only', async () => {
    await ok(DriverCounterOfferDto, { amount: 150000, terms: 'x', proposedSchedule: '2030-01-01T00:00:00Z' });
    await bad(DriverCounterOfferDto, { amount: 10.5 });
    await bad(DriverCounterOfferDto, { amount: 0 });
    await bad(DriverCounterOfferDto, { amount: -5 });
    await bad(DriverCounterOfferDto, { amount: '100' });
    await bad(DriverCounterOfferDto, { amount: 1, proposedSchedule: 'soon' });
  });

  it('vehicle DTOs', async () => {
    const v = { categoryId: 'c', make: 'Suzuki', model: 'Bolan', year: 2020, licensePlate: 'ABC-123' };
    await ok(CreateVehicleDto, v);
    await bad(CreateVehicleDto, { ...v, year: 1900 });
    await bad(CreateVehicleDto, { ...v, year: 2020.5 });
    await bad(CreateVehicleDto, { ...v, organizationId: 'not-a-uuid' });
    await bad(CreateVehicleDto, { ...v, make: '' });
    const out: any = await run(CreateVehicleDto, { ...v, status: 'APPROVED', ownerId: 'x' });
    expect(out.status).toBeUndefined();
    await ok(UploadVehicleDocumentDto, { type: 'INSURANCE', fileUrl: 'https://x/y', expiresAt: '2030-01-01' });
    await bad(UploadVehicleDocumentDto, { type: 'SELFIE', fileUrl: 'u', expiresAt: '2030-01-01' });
    await bad(UploadVehicleDocumentDto, { type: 'INSURANCE', fileUrl: 'u', expiresAt: 'never' });
  });

  it('TransitionBookingDto only accepts real statuses', async () => {
    await ok(TransitionBookingDto, { status: 'IN_TRANSIT', reason: 'r' });
    await bad(TransitionBookingDto, { status: 'TELEPORTED' });
    await bad(TransitionBookingDto, {});
  });

  it('payment DTOs', async () => {
    await ok(CreatePaymentIntentDto, { shipmentId: 's', method: 'ONLINE' });
    await ok(CreatePaymentIntentDto, { shipmentId: 's', method: 'CASH', amount: 5000 });
    await bad(CreatePaymentIntentDto, { shipmentId: 's', method: 'BITCOIN' });
    await bad(CreatePaymentIntentDto, { shipmentId: 's', method: 'CASH', amount: 50.5 });
    await bad(CreatePaymentIntentDto, { shipmentId: 's', method: 'CASH', amount: -1 });
    await ok(CashCollectDto, { shipmentId: 's' });
    await bad(CashCollectDto, {});
  });

  it('support DTOs', async () => {
    await ok(CreateSupportCaseDto, { type: 'DISPUTE', subject: 's', description: 'd' });
    await bad(CreateSupportCaseDto, { type: 'FRAUD', subject: 's', description: 'd' });
    await bad(CreateSupportCaseDto, { type: 'DISPUTE', subject: '', description: 'd' });
    await ok(UpdateSupportCaseDto, { status: 'RESOLVED', resolution: 'ok' });
    await ok(UpdateSupportCaseDto, {});
    await bad(UpdateSupportCaseDto, { status: 'DONE' });
    await ok(CreateReviewDto, { shipmentId: 's', revieweeId: 'r', rating: 5 });
    for (const rating of [0, 6, 4.5, '5']) await bad(CreateReviewDto, { shipmentId: 's', revieweeId: 'r', rating });
    await ok(ModerateReviewDto, { isModerated: false, moderationReason: '' });
    await bad(ModerateReviewDto, { isModerated: 'yes', moderationReason: '' });
  });

  it('proof DTOs bound photo counts', async () => {
    await ok(ProofOfPickupDto, { otpProvided: '1234', photos: ['/uploads/a.png'] });
    expect(((await run(ProofOfPickupDto, { otpCode: '1234' })) as any).otpCode).toBe('1234');
    await bad(ProofOfPickupDto, { otpCode: '1'.repeat(13) });
    await bad(ProofOfPickupDto, { photos: Array.from({ length: 11 }, () => 'x') });
    await bad(ProofOfPickupDto, { photos: [123] });
    await ok(ProofOfDeliveryDto, { signatureUrl: '/uploads/sig.png' });
  });

  it('ParseBookingDto, SendMessageDto', async () => {
    await ok(ParseBookingDto, { prompt: 'Lahore to Karachi' });
    await bad(ParseBookingDto, { prompt: 'x'.repeat(2001) });
    await bad(ParseBookingDto, { prompt: { $ne: 1 } });
    await ok(SendMessageDto, { text: 'hi' });
    await bad(SendMessageDto, { text: 'x'.repeat(2001) });
    await bad(SendMessageDto, { text: 42 });
  });

  it('rate card DTOs accept whole minor-unit amounts only', async () => {
    const valid = { currency: 'PKR', baseFareMinor: 200000, perKmMinor: 15000, perExtraKgMinor: 1000 };
    await ok(CreateRateCardDto, valid);
    await ok(CreateRateCardDto, { ...valid, countryId: '3f2b1c9e-8d4a-4f6b-9c1e-2a7d5e8f0b13', vehicleCategoryId: '3f2b1c9e-8d4a-4f6b-9c1e-2a7d5e8f0b13', freeWeightKg: 500.5, minimumFareMinor: 10, isActive: false });
    for (const [label, body] of [
      ['fractional amount', { ...valid, baseFareMinor: 10.5 }],
      ['negative amount', { ...valid, perKmMinor: -1 }],
      ['absurd amount', { ...valid, baseFareMinor: 2_000_000_000 }],
      ['bad currency', { ...valid, currency: 'RUPEES' }],
      ['missing field', { currency: 'PKR', baseFareMinor: 1, perKmMinor: 1 }],
      ['non-uuid country', { ...valid, countryId: 'PK' }],
      ['string amount', { ...valid, perExtraKgMinor: '5' }],
      ['negative free weight', { ...valid, freeWeightKg: -1 }],
    ] as const) {
      await bad(CreateRateCardDto, body as object);
      void label;
    }
    await ok(UpdateRateCardDto, {});
    await ok(UpdateRateCardDto, { perKmMinor: 5, isActive: false });
    await bad(UpdateRateCardDto, { perKmMinor: 0.5 });
    expect(((await run(UpdateRateCardDto, { perKmMinor: 5, currency: 'USD', countryId: 'x' })) as any).currency).toBeUndefined();
  });

  it('device registration needs a plausible token and a known platform', async () => {
    const token = 'fcm-token-abcdefghijklmnop';
    await ok(RegisterDeviceDto, { token, platform: 'android' });
    await bad(RegisterDeviceDto, { token: 'short', platform: 'ios' });
    await bad(RegisterDeviceDto, { token, platform: 'blackberry' });
    await bad(RegisterDeviceDto, { token: 'x'.repeat(5000), platform: 'web' });
    await ok(UnregisterDeviceDto, { token });
    await bad(UnregisterDeviceDto, {});
  });

  it('SetOnlineDto requires a real boolean', async () => {
    await ok(SetOnlineDto, { isOnline: true });
    await ok(SetOnlineDto, { isOnline: false });
    await bad(SetOnlineDto, {});
    await bad(SetOnlineDto, { isOnline: 'true' });
    await bad(SetOnlineDto, { isOnline: 1 });
  });

  it('CreateServiceAreaDto', async () => {
    await ok(CreateServiceAreaDto, { name: 'Lahore', polygon: { type: 'Polygon' } });
    await bad(CreateServiceAreaDto, { name: 'Lahore', polygon: 'x' });
  });

  it('business DTOs bound CSV size and require a cron-shaped expression', async () => {
    await ok(UploadShipmentsCsvDto, { rows: [{ pickupLat: '1' }] });
    await bad(UploadShipmentsCsvDto, { rows: [] });
    await bad(UploadShipmentsCsvDto, { rows: Array.from({ length: 1001 }, () => ({})) });
    await bad(UploadShipmentsCsvDto, { rows: ['not an object'] });
    await ok(CreateRecurringTemplateDto, { cronExpression: '0 9 * * 1', payloadTemplate: { a: 1 } });
    await bad(CreateRecurringTemplateDto, { cronExpression: 'daily', payloadTemplate: {} });
    await bad(CreateRecurringTemplateDto, { cronExpression: '0 9 * * 1', payloadTemplate: 'x' });
  });
});

describe('country DTOs (admin config)', () => {
  const valid = {
    code: 'PK', name: 'Pakistan', currencyCode: 'PKR', currencySymbol: 'Rs', timezone: 'Asia/Karachi',
    locale: 'en-PK', distanceUnit: 'km', taxRatePercent: 18,
  };

  it('accepts a complete config', async () => {
    await ok(CreateCountryDto, valid);
    await ok(CreateCountryDto, { ...valid, isActive: true, supportEmail: 'help@loadify.pk' });
  });

  it.each([
    ['lowercase country code', { code: 'pk' }],
    ['3-letter country code', { code: 'PAK' }],
    ['malformed currency', { currencyCode: 'rupee' }],
    ['non-IANA timezone', { timezone: 'Karachi Time' }],
    ['unknown distance unit', { distanceUnit: 'furlong' }],
    ['tax over 100%', { taxRatePercent: 150 }],
    ['negative tax', { taxRatePercent: -1 }],
    ['bad support email', { supportEmail: 'nope' }],
  ])('rejects %s', async (_n, over) => bad(CreateCountryDto, { ...valid, ...over }));

  it('strips unknown fields so admin input cannot write arbitrary columns', async () => {
    const out: any = await run(CreateCountryDto, { ...valid, id: 'forced-id', createdAt: '2000-01-01' });
    expect(out.id).toBeUndefined();
    expect(out.createdAt).toBeUndefined();
  });

  it('updates are partial but validated, and the immutable code is dropped', async () => {
    await ok(UpdateCountryDto, {});
    await ok(UpdateCountryDto, { taxRatePercent: 17 });
    await bad(UpdateCountryDto, { taxRatePercent: 'lots' });
    await bad(UpdateCountryDto, { timezone: 'nowhere' });
    const out: any = await run(UpdateCountryDto, { code: 'XX', name: 'New' });
    expect(out.code).toBeUndefined();
    expect(out.name).toBe('New');
  });

  it('isIanaTimezone handles non-strings', () => {
    expect(isIanaTimezone('Asia/Karachi')).toBe(true);
    expect(isIanaTimezone('UTC')).toBe(true);
    expect(isIanaTimezone('')).toBe(false);
    expect(isIanaTimezone(5)).toBe(false);
  });
});
