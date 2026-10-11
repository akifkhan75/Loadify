import { Injectable, BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { ShipmentStatus, Role } from '@prisma/client';

@Injectable()
export class BookingsService {
  constructor(private prisma: PrismaService) {}

  private getAllowedTransitions(current: ShipmentStatus): ShipmentStatus[] {
    switch (current) {
      case ShipmentStatus.ACCEPTED: 
        return [ShipmentStatus.DISPATCHED, ShipmentStatus.CANCELLED];
      case ShipmentStatus.DISPATCHED: 
        return [ShipmentStatus.ARRIVED, ShipmentStatus.CANCELLED, ShipmentStatus.FAILED];
      case ShipmentStatus.ARRIVED: 
        return [ShipmentStatus.LOADING, ShipmentStatus.CANCELLED, ShipmentStatus.FAILED];
      case ShipmentStatus.LOADING: 
        return [ShipmentStatus.IN_TRANSIT, ShipmentStatus.CANCELLED, ShipmentStatus.FAILED];
      case ShipmentStatus.IN_TRANSIT: 
        return [ShipmentStatus.DELIVERED, ShipmentStatus.FAILED];
      default: 
        return [];
    }
  }

  async transition(bookingId: string, accountId: string, role: Role, newStatus: ShipmentStatus, reason?: string) {
    const booking = await this.prisma.shipment.findUnique({
      where: { id: bookingId },
      include: { user: true, driver: true }
    });

    if (!booking) throw new NotFoundException('Booking not found');

    // Security: Only related driver or user can transition
    if (role === Role.DRIVER && booking.driver?.accountId !== accountId) throw new ForbiddenException('Not authorized for this booking');
    if (role === Role.USER && booking.user.accountId !== accountId) throw new ForbiddenException('Not authorized for this booking');

    // Check allowed transition
    const allowed = this.getAllowedTransitions(booking.status);
    if (!allowed.includes(newStatus)) {
      throw new BadRequestException(`Cannot transition from ${booking.status} to ${newStatus}`);
    }

    return this.prisma.$transaction(async (tx) => {
      // 1. Update Shipment
      const updated = await tx.shipment.update({
        where: { id: bookingId },
        data: { status: newStatus }
      });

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

      return updated;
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
