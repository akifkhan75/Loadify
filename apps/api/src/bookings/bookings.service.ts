import { Injectable, BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { ShipmentStatus, Role } from '@prisma/client';
import { stripShipmentSecrets } from '../common/security/shipment-secrets.js';

/** Which roles may trigger each transition. */
type TransitionRule = { to: ShipmentStatus; allowedRoles: Role[] };

@Injectable()
export class BookingsService {
  constructor(private prisma: PrismaService) {}

  /**
   * Returns allowed transitions with per-role authorization.
   * - Operational moves (DISPATCHED→ARRIVED→LOADING→IN_TRANSIT→DELIVERED): DRIVER only
   * - DELIVERED requires proof-of-delivery (enforced in transition())
   * - Cancellation: USER can cancel before IN_TRANSIT; DRIVER can cancel before IN_TRANSIT; ADMIN always
   * - FAILED: DRIVER or ADMIN
   * - PENDING→CANCELLED: USER or ADMIN (cancel before any driver is assigned)
   */
  private getAllowedTransitions(current: ShipmentStatus): TransitionRule[] {
    switch (current) {
      case ShipmentStatus.PENDING:
        return [
          { to: ShipmentStatus.CANCELLED, allowedRoles: [Role.USER, Role.ADMIN] },
        ];
      case ShipmentStatus.ACCEPTED:
        return [
          { to: ShipmentStatus.DISPATCHED, allowedRoles: [Role.DRIVER] },
          { to: ShipmentStatus.CANCELLED, allowedRoles: [Role.USER, Role.DRIVER, Role.ADMIN] },
        ];
      case ShipmentStatus.DISPATCHED:
        return [
          { to: ShipmentStatus.ARRIVED, allowedRoles: [Role.DRIVER] },
          { to: ShipmentStatus.CANCELLED, allowedRoles: [Role.USER, Role.DRIVER, Role.ADMIN] },
          { to: ShipmentStatus.FAILED, allowedRoles: [Role.DRIVER, Role.ADMIN] },
        ];
      case ShipmentStatus.ARRIVED:
        return [
          { to: ShipmentStatus.LOADING, allowedRoles: [Role.DRIVER] },
          { to: ShipmentStatus.CANCELLED, allowedRoles: [Role.USER, Role.DRIVER, Role.ADMIN] },
          { to: ShipmentStatus.FAILED, allowedRoles: [Role.DRIVER, Role.ADMIN] },
        ];
      case ShipmentStatus.LOADING:
        return [
          { to: ShipmentStatus.IN_TRANSIT, allowedRoles: [Role.DRIVER] },
          { to: ShipmentStatus.CANCELLED, allowedRoles: [Role.DRIVER, Role.ADMIN] },
          { to: ShipmentStatus.FAILED, allowedRoles: [Role.DRIVER, Role.ADMIN] },
        ];
      case ShipmentStatus.IN_TRANSIT:
        return [
          { to: ShipmentStatus.DELIVERED, allowedRoles: [Role.DRIVER] },
          { to: ShipmentStatus.FAILED, allowedRoles: [Role.DRIVER, Role.ADMIN] },
        ];
      default:
        return [];
    }
  }

  async transition(bookingId: string, accountId: string, role: Role, newStatus: ShipmentStatus, reason?: string) {
    const booking = await this.prisma.shipment.findUnique({
      where: { id: bookingId },
      include: { user: true, driver: true, proofOfDelivery: true, proofOfPickup: true }
    });

    if (!booking) throw new NotFoundException('Booking not found');

    // Ownership check: actors must be related to this booking
    if (role === Role.DRIVER && booking.driver?.accountId !== accountId) {
      throw new ForbiddenException('Not authorized for this booking');
    }
    if (role === Role.USER && booking.user.accountId !== accountId) {
      throw new ForbiddenException('Not authorized for this booking');
    }

    // Check transition legality AND role authorization
    const rules = this.getAllowedTransitions(booking.status);
    const rule = rules.find((r) => r.to === newStatus);
    if (!rule) {
      throw new BadRequestException(`Cannot transition from ${booking.status} to ${newStatus}`);
    }
    if (!rule.allowedRoles.includes(role)) {
      throw new ForbiddenException(`Role ${role} is not authorized to transition to ${newStatus}`);
    }

    // Leaving the pickup requires the verified pickup handover (the customer's code, or none for legacy jobs)
    if (newStatus === ShipmentStatus.IN_TRANSIT && !booking.proofOfPickup) {
      throw new BadRequestException('Proof of pickup must be submitted before the shipment can go in transit');
    }

    // DELIVERED requires proof-of-delivery to exist
    if (newStatus === ShipmentStatus.DELIVERED && !booking.proofOfDelivery) {
      throw new BadRequestException('Proof of delivery must be submitted before marking as delivered');
    }

    return this.prisma.$transaction(async (tx) => {
      // 1. Atomic conditional update (prevents TOCTOU race)
      const affected = await tx.shipment.updateMany({
        where: {
          id: bookingId,
          status: booking.status, // Only update if status hasn't changed since we read it
        },
        data: { status: newStatus }
      });

      if (affected.count === 0) {
        throw new BadRequestException('Booking status has changed concurrently — please retry');
      }

      // 2. Record Event
      await tx.shipmentEvent.create({
        data: {
          shipmentId: bookingId,
          status: newStatus,
          actorId: accountId,
          actorRole: role,
          reason
        }
      });

      // 3. Create OutboxEvent for Push Notification
      const recipientId = role === Role.DRIVER ? booking.user.accountId : booking.driver?.accountId;
      if (recipientId) {
        await tx.outboxEvent.create({
          data: {
            type: 'NOTIFICATION_SEND',
            payload: {
              userId: recipientId,
              title: `Booking Update: ${newStatus}`,
              body: `Booking status changed to ${newStatus}.`,
              bookingId
            }
          }
        });
      }

      return stripShipmentSecrets(await tx.shipment.findUniqueOrThrow({ where: { id: bookingId } }));
    });
  }

  async getEvents(bookingId: string, accountId: string, role: Role) {
    const booking = await this.prisma.shipment.findUnique({
      where: { id: bookingId },
      include: { user: true, driver: true }
    });

    if (!booking) throw new NotFoundException('Booking not found');

    const isOwner = booking.user.accountId === accountId;
    const isAssignedDriver = booking.driver?.accountId === accountId;
    const isAdmin = role === Role.ADMIN;

    if (!isOwner && !isAssignedDriver && !isAdmin) {
      throw new ForbiddenException('Not authorized to view booking events');
    }

    return this.prisma.shipmentEvent.findMany({
      where: { shipmentId: bookingId },
      orderBy: { createdAt: 'asc' }
    });
  }
}
