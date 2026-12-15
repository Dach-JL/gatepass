import { Role, UserStatus } from '@gatepass/shared';
import { BookingStatus, EventStatus, TicketStatus, TicketTypeStatus } from '@prisma/client';
import { AuthenticatedUser } from '../../common/auth/authenticated-user.interface';
import { PrismaService } from '../../prisma/prisma.service';
import { ResourcePolicyService } from '../roles/resource-policy.service';
import { ReportsService } from './reports.service';

describe('ReportsService', () => {
  it('computes inventory, confirmed revenue, and attendance rate for owned event', async () => {
    const prisma = {
      event: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'evt_1',
          title: 'Addis Tech Summit',
          status: EventStatus.PUBLISHED,
          capacity: 200,
          startsAt: new Date(),
          endsAt: new Date(),
          ticketTypes: [
            {
              id: 'tt_1',
              name: 'VIP',
              priceMinor: 50000,
              currency: 'ETB',
              quantityTotal: 100,
              quantityReserved: 5,
              quantitySold: 40,
              status: TicketTypeStatus.ACTIVE,
            },
          ],
        }),
      },
      booking: {
        groupBy: jest.fn().mockResolvedValue([
          { status: BookingStatus.CONFIRMED, _count: { _all: 20 }, _sum: { totalMinor: 2000000 } },
        ]),
      },
      ticket: {
        groupBy: jest.fn().mockResolvedValue([
          { status: TicketStatus.ISSUED, _count: { _all: 10 } },
          { status: TicketStatus.CHECKED_IN, _count: { _all: 30 } },
        ]),
      },
      checkIn: {
        count: jest.fn().mockResolvedValue(30),
      },
    };
    const policyService = { assertEventOwnerOrAdmin: jest.fn().mockResolvedValue(undefined) };

    const service = new ReportsService(
      prisma as unknown as PrismaService,
      policyService as unknown as ResourcePolicyService,
    );

    const organizer: AuthenticatedUser = {
      id: 'org_1',
      email: 'org@gatepass.local',
      displayName: 'Org',
      roles: [Role.ORGANIZER],
      status: UserStatus.ACTIVE,
    };

    const report = await service.getEventAnalytics(organizer, 'evt_1');
    expect(report.inventory).toEqual({
      totalAllocated: 100,
      totalReserved: 5,
      totalSold: 40,
      totalRemaining: 55,
    });
    expect(report.sales.confirmedRevenueMinor).toBe(2000000);
    expect(report.attendance.totalCheckIns).toBe(30);
    expect(report.attendance.attendanceRatePercent).toBe(75);
  });
});
