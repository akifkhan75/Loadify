import { Module } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { RedisThrottlerStorage } from './common/throttler/redis-throttler.storage.js';
import { LoggerModule } from 'nestjs-pino';
import { ClassSerializerInterceptor } from '@nestjs/common';
import { resolveRequestId } from './common/middleware/request-id.middleware.js';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AuthModule } from './auth/auth.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { BookingsModule } from './bookings/bookings.module.js';
import { ChatModule } from './chat/chat.module.js';
import { DriverModule } from './driver/driver.module.js';
import { OrganizationsModule } from './organizations/organizations.module.js';
import { VerificationsModule } from './verifications/verifications.module.js';
import { VehiclesModule } from './vehicles/vehicles.module.js';
import { CargoModule } from './cargo/cargo.module.js';
import { ServiceAreasModule } from './service-areas/service-areas.module.js';
import { ShipmentsModule } from './shipments/shipments.module.js';
import { PricingModule } from './pricing/pricing.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { OffersModule } from './offers/offers.module.js';
import { TrackingModule } from './tracking/tracking.module.js';
import { PaymentsModule } from './payments/payments.module.js';
import { BusinessModule } from './business/business.module.js';
import { AiModule } from './ai/ai.module.js';
import { SupportModule } from './support/support.module.js';
import { CountriesModule } from './countries/countries.module.js';
import { StorageModule } from './storage/storage.module.js';
import { IdempotencyInterceptor } from './common/interceptors/idempotency.interceptor.js';

@Module({
  imports: [
    LoggerModule.forRoot({
      pinoHttp: {
        genReqId: (req, res) => {
          const id = resolveRequestId(req.headers['x-request-id']);
          res.setHeader('x-request-id', id);
          return id;
        },
        redact: {
          paths: [
            'req.headers.authorization',
            'req.headers.cookie',
            'req.headers["x-csrf-token"]',
            'req.headers["x-signature"]',
            'req.headers["stripe-signature"]',
            'req.body.newPassword',
            'req.body.code',
            'req.body.token',
            'req.body.idToken',
            'req.body.password',
            'req.body.refreshToken',
            'req.body.otp',
            'req.body.clientSecret',
            'res.headers["set-cookie"]',
          ],
          remove: true,
        },
        transport:
          process.env.NODE_ENV !== 'production'
            ? { target: 'pino-pretty', options: { singleLine: true } }
            : undefined,
      },
    }),
    ThrottlerModule.forRootAsync({
      useFactory: () => {
        const storage = new RedisThrottlerStorage();
        return {
          throttlers: [
            { name: 'default', ttl: 60000, limit: 100 },
            { name: 'auth', ttl: 60000, limit: 20 },
          ],
          storage,
        };
      },
    }),
    AuthModule,
    PrismaModule,
    BookingsModule,
    ChatModule,
    DriverModule,
    OrganizationsModule,
    VerificationsModule,
    VehiclesModule,
    CargoModule,
    ServiceAreasModule,
    ShipmentsModule,
    PricingModule,
    NotificationsModule,
    OffersModule,
    TrackingModule,
    PaymentsModule,
    BusinessModule,
    AiModule,
    SupportModule,
    CountriesModule,
    StorageModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: ClassSerializerInterceptor,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: IdempotencyInterceptor,
    },
  ],
})
export class AppModule {}
