import { HttpStatus, Injectable } from '@nestjs/common';
import { ErrorCode } from '@gatepass/shared';
import { BookingStatus, TicketStatus } from '@prisma/client';
import type { AuthenticatedUser } from '../../common/auth/authenticated-user.interface';
import { AppException } from '../../common/errors/app.exception';
import { PrismaService } from '../../prisma/prisma.service';
import { ResourcePolicyService } from '../roles/resource-policy.service';

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policyService: ResourcePolicyService,
  ) {}

  async getEventAnalytics(user: AuthenticatedUser, eventId: string) {
    await this.policyService.assertEventOwnerOrAdmin(user, eventId);

    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      select: {
        id: true,
        title: true,
        status: true,
        capacity: true,
        startsAt: true,
        endsAt: true,
        ticketTypes: {
          select: {
            id: true,
            name: true,
            priceMinor: true,
            currency: true,
            quantityTotal: true,
            quantityReserved: true,
            quantitySold: true,
            status: true,
          },
        },
      },
    });

    if (!event) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Event not found', HttpStatus.NOT_FOUND);
    }

    const [bookingCounts, ticketCounts, totalCheckIns] = await Promise.all([
      this.prisma.booking.groupBy({
        by: ['status'],
        where: { eventId },
        _count: { _all: true },
        _sum: { totalMinor: true },
      }),
      this.prisma.ticket.groupBy({
        by: ['status'],
        where: { eventId },
        _count: { _all: true },
      }),
      this.prisma.checkIn.count({ where: { eventId } }),
    ]);

    const ticketTypeSummaries = event.ticketTypes.map((tt) => {
      const remaining = Math.max(0, tt.quantityTotal - tt.quantityReserved - tt.quantitySold);
      return {
        id: tt.id,
        name: tt.name,
        status: tt.status,
        currency: tt.currency,
        priceMinor: tt.priceMinor,
        quantityTotal: tt.quantityTotal,
        quantityReserved: tt.quantityReserved,
        quantitySold: tt.quantitySold,
        quantityRemaining: remaining,
        grossSoldMinor: tt.quantitySold * tt.priceMinor,
      };
    });

    const totalAllocated = ticketTypeSummaries.reduce((sum, tt) => sum + tt.quantityTotal, 0);
    const totalReserved = ticketTypeSummaries.reduce((sum, tt) => sum + tt.quantityReserved, 0);
    const totalSold = ticketTypeSummaries.reduce((sum, tt) => sum + tt.quantitySold, 0);
    const totalRemaining = ticketTypeSummaries.reduce((sum, tt) => sum + tt.quantityRemaining, 0);

    const bookingsByStatus: Record<string, number> = {};
    let confirmedRevenueMinor = 0;
    for (const row of bookingCounts) {
      bookingsByStatus[row.status] = row._count._all;
      if (row.status === BookingStatus.CONFIRMED || row.status === BookingStatus.COMPLETED) {
        confirmedRevenueMinor += row._sum.totalMinor ?? 0;
      }
    }

    const ticketsByStatus: Record<string, number> = {};
    for (const row of ticketCounts) {
      ticketsByStatus[row.status] = row._count._all;
    }

    const issuedOrCheckedIn =
      (ticketsByStatus[TicketStatus.ISSUED] ?? 0) + (ticketsByStatus[TicketStatus.CHECKED_IN] ?? 0);
    const attendanceRate =
      issuedOrCheckedIn > 0 ? Number(((totalCheckIns / issuedOrCheckedIn) * 100).toFixed(2)) : 0;

    return {
      event: {
        id: event.id,
        title: event.title,
        status: event.status,
        capacity: event.capacity,
        startsAt: event.startsAt,
        endsAt: event.endsAt,
      },
      inventory: {
        totalAllocated,
        totalReserved,
        totalSold,
        totalRemaining,
      },
      sales: {
        confirmedRevenueMinor,
        bookingsByStatus,
      },
      attendance: {
        totalCheckIns,
        ticketsByStatus,
        attendanceRatePercent: attendanceRate,
      },
      ticketTypes: ticketTypeSummaries,
    };
  }
}
