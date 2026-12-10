import { Injectable, BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { PricingService } from '../pricing/pricing.service.js';
import { OfferStatus, ShipmentStatus, VehicleStatus } from '@prisma/client';
import { LIVE_TRACKING_STATUSES } from '../tracking/tracking.service.js';
import { decryptHandoverCode, encryptHandoverCode, isEncryptedHandoverCode, issueHandoverCodes } from '../common/security/shipment-secrets.js';

@Injectable()
export class ShipmentsService {
  constructor(
    private prisma: PrismaService,
    private pricingService: PricingService
  ) {}

  async createShipment(userId: string, data: any) {
    const userProfile = await this.prisma.userProfile.findUnique({ where: { accountId: userId } });
    if (!userProfile) throw new BadRequestException('User profile required');

    // Make sure pickupTime respects UTC
    let pickupTime = null;
    if (data.pickupTime) {
      pickupTime = new Date(data.pickupTime);
      if (isNaN(pickupTime.getTime())) throw new BadRequestException('Invalid pickupTime format');
    }

    let requestedCategoryId: string | null = null;
    if (data.vehicleCategoryId) {
      const category = await this.prisma.vehicleCategory.findUnique({ where: { id: data.vehicleCategoryId } });
      if (!category || !category.isActive) throw new BadRequestException('That vehicle type is not available');
      const weight = data.cargo?.weight;
      if (weight && weight > category.maxPayloadCapacity) {
        throw new BadRequestException(`${category.name} cannot carry ${weight} kg; choose a larger vehicle type`);
      }
      requestedCategoryId = category.id;
    }

    return this.prisma.$transaction(async (tx) => {
      const shipment = await tx.shipment.create({
        data: {
          userId: userProfile.id,
          requestedCategoryId,
          pickupAddress: data.pickupAddress?.trim() || null,
          dropoffAddress: data.dropoffAddress?.trim() || null,
          pickupLat: data.pickupLat,
          pickupLng: data.pickupLng,
          dropoffLat: data.dropoffLat,
          dropoffLng: data.dropoffLng,
          pickupTime,
          status: ShipmentStatus.PENDING, // PENDING acts as DRAFT until confirmed
          cargoProfile: data.cargo ? {
            create: {
              weight: data.cargo.weight,
              length: data.cargo.length,
              width: data.cargo.width,
              height: data.cargo.height,
              cargoType: data.cargo.cargoType || 'GENERAL',
              description: data.cargo.description,
            }
          } : undefined
        }
      });

      if (data.stops && Array.isArray(data.stops)) {
        await tx.shipmentStop.createMany({
          data: data.stops.map((stop: any, index: number) => ({
            shipmentId: shipment.id,
            lat: stop.lat,
            lng: stop.lng,
            address: stop.address,
            contact: stop.contact,
            orderIndex: index
          }))
        });
      }

      return shipment;
    });
  }

  private static readonly CUSTOMER_SHIPMENT_INCLUDE = {
    driver: { select: { account: { select: { id: true, firstName: true, lastName: true } } } },
    quote: { select: { amount: true, currency: true, expiresAt: true } },
    payment: { select: { amount: true, currency: true, method: true, status: true } },
    cargoProfile: { select: { cargoType: true, weight: true, description: true } },
    chat: { select: { id: true } },
  } as const;

  /** What a customer may see of their own shipment: never handover codes, never a driver's contact details. */
  private toCustomerShipment(s: any) {
    const person = s.driver?.account;
    const driverName = person ? [person.firstName, person.lastName].filter(Boolean).join(' ') || null : null;
    const money = s.payment ?? s.quote ?? null;
    return {
      id: s.id,
      status: s.status,
      createdAt: s.createdAt,
      updatedAt: s.updatedAt,
      pickupAddress: s.pickupAddress ?? null,
      dropoffAddress: s.dropoffAddress ?? null,
      pickupLat: s.pickupLat ?? null,
      pickupLng: s.pickupLng ?? null,
      dropoffLat: s.dropoffLat ?? null,
      dropoffLng: s.dropoffLng ?? null,
      pickupTime: s.pickupTime ?? null,
      driver: person ? { accountId: person.id, name: driverName } : null,
      chatId: s.chat?.id ?? null,
      fare: money ? { amountMinor: money.amount, currency: money.currency } : null,
      quote: s.quote ? { amountMinor: s.quote.amount, currency: s.quote.currency, expiresAt: s.quote.expiresAt } : null,
      payment: s.payment ? { method: s.payment.method, status: s.payment.status } : null,
      cargo: s.cargoProfile ? { type: s.cargoProfile.cargoType, weightKg: s.cargoProfile.weight, description: s.cargoProfile.description ?? null } : null,
    };
  }

  /** The caller's own shipments, newest first. */
  async listMyShipments(userId: string, limit = 50) {
    const profile = await this.prisma.userProfile.findUnique({ where: { accountId: userId } });
    if (!profile) return [];
    const rows = await this.prisma.shipment.findMany({
      where: { userId: profile.id },
      orderBy: { createdAt: 'desc' },
      take: Math.min(Math.max(limit, 1), 100),
      include: ShipmentsService.CUSTOMER_SHIPMENT_INCLUDE,
    });
    return rows.map((r) => this.toCustomerShipment(r));
  }

  async getMyShipment(userId: string, shipmentId: string) {
    const profile = await this.prisma.userProfile.findUnique({ where: { accountId: userId } });
    const row = await this.prisma.shipment.findUnique({
      where: { id: shipmentId },
      include: ShipmentsService.CUSTOMER_SHIPMENT_INCLUDE,
    });
    if (!row) throw new NotFoundException();
    if (!profile || row.userId !== profile.id) throw new ForbiddenException();
    return this.toCustomerShipment(row);
  }

  /** Driver offers on the caller's shipment, with each offer's latest terms. Owner only. */
  async listOffersForMyShipment(userId: string, shipmentId: string) {
    const profile = await this.prisma.userProfile.findUnique({ where: { accountId: userId } });
    const shipment = await this.prisma.shipment.findUnique({ where: { id: shipmentId }, select: { id: true, userId: true } });
    if (!shipment) throw new NotFoundException();
    if (!profile || shipment.userId !== profile.id) throw new ForbiddenException();

    const offers = await this.prisma.offer.findMany({
      where: { shipmentId, status: { in: [OfferStatus.PENDING, OfferStatus.COUNTERED, OfferStatus.ACCEPTED] } },
      orderBy: { createdAt: 'asc' },
      include: {
        versions: { orderBy: { createdAt: 'desc' }, take: 1 },
        driver: { select: { account: { select: { firstName: true, lastName: true } } } },
      },
    });
    const vehicleIds = [...new Set(offers.map((o) => o.vehicleId))];
    const vehicles = vehicleIds.length
      ? await this.prisma.vehicle.findMany({
          where: { id: { in: vehicleIds } },
          select: { id: true, make: true, model: true, year: true, category: { select: { name: true } } },
        })
      : [];
    const byId = new Map(vehicles.map((v) => [v.id, v]));

    return offers.map((o) => {
      const v = o.versions[0];
      const person = o.driver?.account;
      const veh = byId.get(o.vehicleId);
      return {
        id: o.id,
        status: o.status,
        createdAt: o.createdAt,
        driverName: person ? [person.firstName, person.lastName].filter(Boolean).join(' ') || null : null,
        vehicle: veh ? { make: veh.make, model: veh.model, year: veh.year, category: veh.category?.name ?? null } : null,
        terms: v
          ? {
              amountMinor: v.amount,
              currency: v.currency,
              note: v.terms ?? null,
              proposedBy: v.proposedBy,
              proposedSchedule: v.proposedSchedule ?? null,
              expiresAt: v.expiresAt,
              expired: v.expiresAt < new Date(),
            }
          : null,
      };
    });
  }

  /** Vehicle types a customer can choose from. */
  async listVehicleCategories() {
    const categories = await this.prisma.vehicleCategory.findMany({
      where: { isActive: true },
      orderBy: { maxPayloadCapacity: 'asc' },
      select: { id: true, name: true, minPayloadCapacity: true, maxPayloadCapacity: true },
    });
    return categories;
  }

  async requestQuote(userId: string, shipmentId: string) {
    const userProfile = await this.prisma.userProfile.findUnique({ where: { accountId: userId } });
    const shipment = await this.prisma.shipment.findUnique({ where: { id: shipmentId } });

    if (!shipment) throw new NotFoundException();
    if (shipment.userId !== userProfile?.id) throw new ForbiddenException();

    return this.pricingService.generateQuote(shipmentId);
  }

  /**
   * Broadcasts the quoted shipment to matching drivers. Safe to retry after a lost response: a driver who
   * already has an offer on this shipment is never offered again, and only unassigned shipments qualify.
   */
  async confirmShipment(userId: string, shipmentId: string) {
    const userProfile = await this.prisma.userProfile.findUnique({ where: { accountId: userId } });
    const shipment = await this.prisma.shipment.findUnique({
      where: { id: shipmentId },
      include: { cargoProfile: { select: { weight: true } } },
    });

    if (!shipment) throw new NotFoundException();
    if (shipment.userId !== userProfile?.id) throw new ForbiddenException();
    if (shipment.status !== ShipmentStatus.PENDING || shipment.driverId) {
      throw new BadRequestException('This shipment is already assigned or finished and cannot be confirmed again');
    }

    const isQuoteValid = await this.pricingService.validateQuote(shipmentId);
    if (!isQuoteValid) {
      throw new BadRequestException('Quote expired or not found. Please request a new quote.');
    }

    // In a real flow, this changes status to something like "SEARCHING_FOR_DRIVER".
    // We will leave it as PENDING and add a flag or just consider PENDING + Quote = confirmed.
    // Let's just update updatedAt to signal it's active.
    const updatedShipment = await this.prisma.shipment.update({
      where: { id: shipmentId },
      data: {
        updatedAt: new Date()
      },
      include: { quote: true }
    });

    // Broadcast: find verified, online drivers
    const drivers = await this.prisma.driverProfile.findMany({
      where: { isOnline: true, verificationStatus: 'APPROVED' }
    });

    const alreadyOffered = new Set(
      (await this.prisma.offer.findMany({ where: { shipmentId }, select: { driverId: true } })).map((o) => o.driverId),
    );
    const cargoWeight = shipment.cargoProfile?.weight;

    for (const driver of drivers) {
      if (alreadyOffered.has(driver.id)) continue;
      // Only approved vehicles that can carry the cargo are matched.
      const vehicle = await this.prisma.vehicle.findFirst({
        where: {
          ownerId: driver.accountId,
          status: VehicleStatus.APPROVED,
          ...(shipment.requestedCategoryId
            ? { categoryId: shipment.requestedCategoryId }
            : cargoWeight
              ? { category: { maxPayloadCapacity: { gte: cargoWeight } } }
              : {}),
        },
      });
      if (vehicle) {
        try {
          await this.prisma.offer.create({
            data: {
              shipmentId,
              driverId: driver.id,
              vehicleId: vehicle.id,
              status: 'PENDING',
              versions: {
                create: {
                  amount: updatedShipment.quote!.amount,
                  currency: updatedShipment.quote!.currency,
                  proposedBy: 'USER',
                  expiresAt: new Date(Date.now() + 15 * 60000)
                }
              }
            }
          });
        } catch (err: any) {
          // A concurrent confirm created this driver's offer first (unique per shipment+driver): nothing to do.
          if (err?.code !== 'P2002') throw err;
        }
      }
    }

    return updatedShipment;
  }

  /**
   * The pickup/delivery handover codes, for the shipment's owner only. Each code is withheld once its
   * proof has been submitted, and both are withheld outside the active window.
   */
  async getHandoverCodes(userId: string, shipmentId: string) {
    const userProfile = await this.prisma.userProfile.findUnique({ where: { accountId: userId } });
    const shipment = await this.prisma.shipment.findUnique({
      where: { id: shipmentId },
      include: { proofOfPickup: { select: { id: true } }, proofOfDelivery: { select: { id: true } } },
    });
    if (!shipment) throw new NotFoundException();
    if (!userProfile || shipment.userId !== userProfile.id) throw new ForbiddenException();

    const active = LIVE_TRACKING_STATUSES.includes(shipment.status);
    await this.upgradeLegacyCodes(shipment);
    return {
      pickupCode: active && !shipment.proofOfPickup && shipment.otpPickup ? decryptHandoverCode(shipment.otpPickup, shipmentId, 'otpPickup') : null,
      deliveryCode: active && !shipment.proofOfDelivery && shipment.otpDelivery ? decryptHandoverCode(shipment.otpDelivery, shipmentId, 'otpDelivery') : null,
    };
  }

  /**
   * Rows written before encryption hold plaintext codes. When one is read, re-encrypt it in place (guarded on the
   * old value so a concurrent reset is never overwritten). `scripts/encrypt-handover-codes.ts` does the rest in bulk.
   */
  private async upgradeLegacyCodes(shipment: { id: string; otpPickup: string | null; otpDelivery: string | null }) {
    for (const field of ['otpPickup', 'otpDelivery'] as const) {
      const stored = shipment[field];
      if (stored && !isEncryptedHandoverCode(stored)) {
        await this.prisma.shipment.updateMany({
          where: { id: shipment.id, [field]: stored },
          data: { [field]: encryptHandoverCode(stored, shipment.id, field) },
        });
      }
    }
  }

  /**
   * Support/admin unlock for a handover that hit the wrong-code cap. Resets the attempt counter and can
   * issue fresh codes (also the way to give a legacy shipment its codes). Audited; never returns the codes.
   */
  async resetHandover(adminId: string, shipmentId: string, reason: string, regenerate = false) {
    const shipment = await this.prisma.shipment.findUnique({
      where: { id: shipmentId },
      select: { id: true, status: true, driverId: true, otpFailedAttempts: true },
    });
    if (!shipment) throw new NotFoundException();
    if (!shipment.driverId || !LIVE_TRACKING_STATUSES.includes(shipment.status)) {
      throw new BadRequestException('Only assigned, in-progress shipments have handover codes');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.shipment.update({
        where: { id: shipmentId },
        data: regenerate ? issueHandoverCodes(shipmentId) : { otpFailedAttempts: 0 },
      });
      await tx.auditLog.create({
        data: {
          actorId: adminId,
          action: 'HANDOVER_RESET',
          entityId: shipmentId,
          entityType: 'Shipment',
          details: { reason, regenerated: regenerate, previousFailedAttempts: shipment.otpFailedAttempts },
        },
      });
    });

    return { shipmentId, attemptsReset: true, regenerated: regenerate };
  }

  /** The caller's own saved places, newest first. */
  async listSavedLocations(userId: string) {
    const userProfile = await this.prisma.userProfile.findUnique({ where: { accountId: userId } });
    if (!userProfile) return [];
    return this.prisma.savedLocation.findMany({
      where: { userId: userProfile.id },
      orderBy: { createdAt: 'desc' },
      take: 200,
      select: { id: true, name: true, lat: true, lng: true, address: true, createdAt: true },
    });
  }

  /** Deletes one of the caller's own saved places. Someone else's id is indistinguishable from a missing one. */
  async deleteSavedLocation(userId: string, locationId: string) {
    const userProfile = await this.prisma.userProfile.findUnique({ where: { accountId: userId } });
    if (!userProfile) throw new NotFoundException();
    const res = await this.prisma.savedLocation.deleteMany({ where: { id: locationId, userId: userProfile.id } });
    if (res.count === 0) throw new NotFoundException();
    return { deleted: true };
  }

  async saveLocation(userId: string, data: any) {
    const userProfile = await this.prisma.userProfile.findUnique({ where: { accountId: userId } });
    if (!userProfile) throw new BadRequestException('User profile required');

    return this.prisma.savedLocation.create({
      data: {
        userId: userProfile.id,
        name: data.name,
        lat: data.lat,
        lng: data.lng,
        address: data.address
      }
    });
  }
}
