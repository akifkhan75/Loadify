import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class PricingService {
  constructor(private prisma: PrismaService) {}

  // Simple haversine formula for distance calculation in kilometers
  private calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371; // Earth's radius in km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = 
      Math.sin(dLat/2) * Math.sin(dLat/2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
      Math.sin(dLon/2) * Math.sin(dLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c;
  }

  async generateQuote(shipmentId: string, vehicleCategoryId?: string) {
    const shipment = await this.prisma.shipment.findUnique({
      where: { id: shipmentId },
      include: { stops: true, cargoProfile: true }
    });

    if (!shipment) {
      throw new BadRequestException('Shipment not found');
    }

    if (!shipment.pickupLat || !shipment.pickupLng || !shipment.dropoffLat || !shipment.dropoffLng) {
      throw new BadRequestException('Pickup and Dropoff locations are required to generate a quote');
    }

    // Sort stops
    const stops = shipment.stops.sort((a, b) => a.orderIndex - b.orderIndex);

    let totalDistanceKm = 0;
    let currentLat = shipment.pickupLat;
    let currentLng = shipment.pickupLng;

    for (const stop of stops) {
      totalDistanceKm += this.calculateDistance(currentLat, currentLng, stop.lat, stop.lng);
      currentLat = stop.lat;
      currentLng = stop.lng;
    }

    totalDistanceKm += this.calculateDistance(currentLat, currentLng, shipment.dropoffLat, shipment.dropoffLng);

    // Look up currency and rate card from CountryConfig
    // TODO: Replace with a proper RateCard model per vehicle class / service area
    const countryConfig = await this.prisma.countryConfig.findFirst({
      where: { isActive: true },
    });
    const currency = countryConfig?.currencyCode ?? 'PKR';

    // Basic fare logic: Base fare + per-km rate (in minor units)
    // These defaults should come from a RateCard table, not hardcoded values
    const baseFareMinorUnits = 2000 * 100; // 2000 major units in minor
    const perKmMinorUnits = 150 * 100;     // 150 major units per km in minor
    const perExtraKgMinorUnits = 10 * 100; // 10 major units per extra kg in minor

    let baseFare = baseFareMinorUnits;
    let distanceFare = totalDistanceKm * perKmMinorUnits;
    let weightSurcharge = 0;

    if (shipment.cargoProfile && shipment.cargoProfile.weight > 1000) {
      weightSurcharge = (shipment.cargoProfile.weight - 1000) * perExtraKgMinorUnits;
    }

    const totalAmount = Math.round(baseFare + distanceFare + weightSurcharge);

    // Quotes are valid for 15 minutes
    const expiresAt = new Date();
    expiresAt.setMinutes(expiresAt.getMinutes() + 15);

    return this.prisma.priceQuote.upsert({
      where: { shipmentId },
      update: {
        amount: totalAmount,
        currency,
        components: { baseFare, distanceFare, weightSurcharge, totalDistanceKm },
        expiresAt,
      },
      create: {
        shipmentId,
        amount: totalAmount,
        currency,
        components: { baseFare, distanceFare, weightSurcharge, totalDistanceKm },
        expiresAt,
      }
    });
  }

  async validateQuote(shipmentId: string): Promise<boolean> {
    const quote = await this.prisma.priceQuote.findUnique({ where: { shipmentId } });
    if (!quote) return false;
    
    // Check expiry
    if (new Date() > quote.expiresAt) {
      return false;
    }

    return true;
  }
}
