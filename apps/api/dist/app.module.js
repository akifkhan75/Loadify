var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AuthModule } from './auth/auth.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { UsersModule } from './users/users.module.js';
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
import { OffersModule } from './offers/offers.module.js';
import { TrackingModule } from './tracking/tracking.module.js';
import { PaymentsModule } from './payments/payments.module.js';
import { BusinessModule } from './business/business.module.js';
import { AiModule } from './ai/ai.module.js';
import { SupportModule } from './support/support.module.js';
import { CountriesModule } from './countries/countries.module.js';
let AppModule = class AppModule {
};
AppModule = __decorate([
    Module({
        imports: [
            ThrottlerModule.forRoot([{ ttl: 60000, limit: 100 }]),
            AuthModule, PrismaModule, UsersModule, BookingsModule, ChatModule, DriverModule, OrganizationsModule, VerificationsModule, VehiclesModule, CargoModule, ServiceAreasModule, ShipmentsModule, PricingModule, OffersModule, TrackingModule, PaymentsModule, BusinessModule, AiModule, SupportModule, CountriesModule
        ],
        controllers: [AppController],
        providers: [
            AppService,
            {
                provide: APP_GUARD,
                useClass: ThrottlerGuard,
            },
        ],
    })
], AppModule);
export { AppModule };
//# sourceMappingURL=app.module.js.map