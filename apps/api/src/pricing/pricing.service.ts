import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

export interface RateCardLike {
  id: string;
  countryId: string | null;
  vehicleCategoryId: string | null;
  currency: string;
  baseFareMinor: number;
  perKmMinor: number;
  perExtraKgMinor: number;
  freeWeightKg: number;
  minimumFareMinor: number;
  updatedAt?: Date;
}

/**
 * The most specific card for this shipment: a card for the requested vehicle category beats a generic one, and a
 * card for the country beats a global one. Ties go to the most recently updated. Pure so it can be tested exhaustively.
 */
export function pickRateCard<T extends RateCardLike>(
  cards: T[],
  countryId: string | null,
  vehicleCategoryId: string | null,
): T | null {
  const eligible = cards.filter(
    (c) =>
      (c.vehicleCategoryId === null || c.vehicleCategoryId === vehicleCategoryId) &&
      (c.countryId === null || c.countryId === countryId),
  );
  const score = (c: T) => (c.vehicleCategoryId ? 2 : 0) + (c.countryId ? 1 : 0);
  eligible.sort((a, b) => score(b) - score(a) || (b.updatedAt?.getTime() ?? 0) - (a.updatedAt?.getTime() ?? 0));
  return eligible[0] ?? null;
}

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

  async generateQuote(shipmentId: string) {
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

    // Pricing comes from configuration only. With no active country or no matching card we refuse to quote:
    // an invented price (or an invented currency) is worse than no price.
    const country = await this.prisma.countryConfig.findFirst({ where: { isActive: true } });
    if (!country) throw new BadRequestException('Pricing is not configured: no active country');
    const cards = await this.prisma.rateCard.findMany({
      where: {
        isActive: true,
        OR: [{ countryId: null }, { countryId: country.id }],
        AND: [{ OR: [{ vehicleCategoryId: null }, ...(shipment.requestedCategoryId ? [{ vehicleCategoryId: shipment.requestedCategoryId }] : [])] }],
      },
    });
    const card = pickRateCard(cards, country.id, shipment.requestedCategoryId ?? null);
    if (!card) throw new BadRequestException('Pricing is not configured for this route or vehicle type');

    // Each component is rounded to whole minor units on its own so the stored parts always sum to the total.
    const baseFare = card.baseFareMinor;
    const distanceFare = Math.round(totalDistanceKm * card.perKmMinor);
    const extraKg = Math.max(0, (shipment.cargoProfile?.weight ?? 0) - card.freeWeightKg);
    const weightSurcharge = Math.round(extraKg * card.perExtraKgMinor);
    const subtotal = baseFare + distanceFare + weightSurcharge;
    const totalAmount = Math.max(subtotal, card.minimumFareMinor);
    const minimumFareAdjustment = totalAmount - subtotal;
    const components = {
      baseFare,
      distanceFare,
      weightSurcharge,
      minimumFareAdjustment,
      totalDistanceKm: Math.round(totalDistanceKm * 1000) / 1000,
      rateCardId: card.id,
    };
    const currency = card.currency;

    // Quotes are valid for 15 minutes
    const expiresAt = new Date();
    expiresAt.setMinutes(expiresAt.getMinutes() + 15);

    return this.prisma.priceQuote.upsert({
      where: { shipmentId },
      update: { amount: totalAmount, currency, components, expiresAt },
      create: { shipmentId, amount: totalAmount, currency, components, expiresAt },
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

  // ─── Rate card administration (callers are behind the admin guard stack) ───

  listRateCards() {
    return this.prisma.rateCard.findMany({ orderBy: [{ isActive: 'desc' }, { updatedAt: 'desc' }] });
  }

  async createRateCard(adminId: string, data: {
    countryId?: string; vehicleCategoryId?: string; currency: string; baseFareMinor: number; perKmMinor: number;
    perExtraKgMinor: number; freeWeightKg?: number; minimumFareMinor?: number; isActive?: boolean;
  }) {
    if (data.countryId && !(await this.prisma.countryConfig.findUnique({ where: { id: data.countryId } }))) {
      throw new BadRequestException('Unknown country');
    }
    if (data.vehicleCategoryId && !(await this.prisma.vehicleCategory.findUnique({ where: { id: data.vehicleCategoryId } }))) {
      throw new BadRequestException('Unknown vehicle category');
    }
    const currency = data.currency.toUpperCase();
    return this.prisma.$transaction(async (tx) => {
      const card = await tx.rateCard.create({ data: { ...data, currency } });
      await tx.auditLog.create({
        data: { actorId: adminId, action: 'RATE_CARD_CREATED', entityType: 'RateCard', entityId: card.id, details: { ...data, currency } },
      });
      return card;
    });
  }

  async updateRateCard(adminId: string, id: string, changes: Record<string, number | boolean>) {
    const before = await this.prisma.rateCard.findUnique({ where: { id } });
    if (!before) throw new NotFoundException('Rate card not found');
    return this.prisma.$transaction(async (tx) => {
      const card = await tx.rateCard.update({ where: { id }, data: changes });
      await tx.auditLog.create({
        data: { actorId: adminId, action: 'RATE_CARD_UPDATED', entityType: 'RateCard', entityId: id, details: { before: JSON.parse(JSON.stringify(before)), changes } },
      });
      return card;
    });
  }
}
