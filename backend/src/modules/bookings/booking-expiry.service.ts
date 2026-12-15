import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { BookingStatus as PrismaBookingStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class BookingExpiryService {
  private readonly logger = new Logger(BookingExpiryService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async handleScheduledExpiry(): Promise<void> {
    if (!this.prisma.isConfigured()) {
      return;
    }
    const expiredCount = await this.expireStaleBookings();
    if (expiredCount > 0) {
      this.logger.log(`Expired ${expiredCount} stale pending booking(s) and released inventory.`);
    }
  }

  async expireStaleBookings(now: Date = new Date()): Promise<number> {
    const staleBookings = await this.prisma.booking.findMany({
      where: {
        status: PrismaBookingStatus.PENDING_PAYMENT,
        expiresAt: { lte: now },
      },
      take: 50,
      include: {
        items: {
          select: { ticketTypeId: true, quantity: true },
        },
      },
    });

    let expiredCount = 0;

    for (const booking of staleBookings) {
      const released = await this.prisma.$transaction(async (tx) => {
        // Guarded update guarantees inventory is released at most once even under concurrency.
        const updated = await tx.booking.updateMany({
          where: {
            id: booking.id,
            status: PrismaBookingStatus.PENDING_PAYMENT,
          },
          data: {
            status: PrismaBookingStatus.EXPIRED,
          },
        });

        if (updated.count !== 1) {
          return false;
        }

        for (const item of booking.items) {
          await tx.ticketType.update({
            where: { id: item.ticketTypeId },
            data: { quantityReserved: { decrement: item.quantity } },
          });
        }

        await this.auditService.log(
          {
            actorUserId: null,
            action: 'BOOKING_EXPIRED',
            entityType: 'Booking',
            entityId: booking.id,
            metadata: { expiredAt: now.toISOString() },
          },
          tx,
        );

        return true;
      });

      if (released) {
        expiredCount += 1;
      }
    }

    return expiredCount;
  }
}
