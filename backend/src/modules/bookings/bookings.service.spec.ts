import { BookingStatus, ErrorCode, Role, UserStatus } from '@gatepass/shared';
import { EventStatus, TicketTypeStatus } from '@prisma/client';
import { AuthenticatedUser } from '../../common/auth/authenticated-user.interface';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ResourcePolicyService } from '../roles/resource-policy.service';
import { TicketsService } from '../tickets/tickets.service';
import { BookingExpiryService } from './booking-expiry.service';
import { BookingsService } from './bookings.service';

describe('BookingsService & BookingExpiryService', () => {
  let bookingsService: BookingsService;
  let expiryService: BookingExpiryService;
  let prisma: {
    idempotencyRecord: { findUnique: jest.Mock; create: jest.Mock };
    event: { findUnique: jest.Mock };
    ticketType: { findMany: jest.Mock; update: jest.Mock };
    booking: {
      create: jest.Mock;
      findUnique: jest.Mock;
      findMany: jest.Mock;
      count: jest.Mock;
      updateMany: jest.Mock;
    };
    ticket: { updateMany: jest.Mock };
    $executeRaw: jest.Mock;
    $transaction: jest.Mock;
    isConfigured: jest.Mock;
  };
  let policyService: { assertBookingOwnerOrAdmin: jest.Mock };
  let auditService: { log: jest.Mock };

  const attendee: AuthenticatedUser = {
    id: 'att_1',
    email: 'att@gatepass.local',
    displayName: 'Attendee',
    roles: [Role.ATTENDEE],
    status: UserStatus.ACTIVE,
  };

  beforeEach(() => {
    prisma = {
      idempotencyRecord: { findUnique: jest.fn(), create: jest.fn() },
      event: { findUnique: jest.fn() },
      ticketType: { findMany: jest.fn(), update: jest.fn() },
      booking: {
        create: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
        updateMany: jest.fn(),
      },
      ticket: { updateMany: jest.fn() },
      $executeRaw: jest.fn(),
      $transaction: jest.fn((cb: (tx: unknown) => Promise<unknown>) => cb(prisma)),
      isConfigured: jest.fn().mockReturnValue(true),
    };
    policyService = { assertBookingOwnerOrAdmin: jest.fn().mockResolvedValue(undefined) };
    auditService = { log: jest.fn().mockResolvedValue(undefined) };

    const ticketsService = {
      issueTicketsForBookingTx: jest.fn().mockResolvedValue(['tkt_1']),
    };
    const notificationsService = {
      notifyUser: jest.fn().mockResolvedValue(undefined),
    };

    bookingsService = new BookingsService(
      prisma as unknown as PrismaService,
      policyService as unknown as ResourcePolicyService,
      auditService as unknown as AuditService,
      ticketsService as unknown as TicketsService,
      notificationsService as unknown as NotificationsService,
    );

    expiryService = new BookingExpiryService(
      prisma as unknown as PrismaService,
      auditService as unknown as AuditService,
    );
  });

  it('throws SOLD_OUT when atomic conditional inventory update affects 0 rows', async () => {
    const future = new Date(Date.now() + 86_400_000);
    prisma.event.findUnique.mockResolvedValue({
      id: 'evt_1',
      status: EventStatus.PUBLISHED,
      startsAt: future,
      endsAt: new Date(future.getTime() + 3_600_000),
    });
    prisma.ticketType.findMany.mockResolvedValue([
      {
        id: 'tt_1',
        eventId: 'evt_1',
        name: 'VIP',
        priceMinor: 25000,
        currency: 'ETB',
        status: TicketTypeStatus.ACTIVE,
        salesStartAt: null,
        salesEndAt: null,
      },
    ]);
    prisma.$executeRaw.mockResolvedValue(0);

    await expect(
      bookingsService.createBooking(attendee, {
        eventId: 'evt_1',
        items: [{ ticketTypeId: 'tt_1', quantity: 2 }],
      }),
    ).rejects.toMatchObject({ code: ErrorCode.SOLD_OUT });
  });

  it('calculates totals server-side and creates a PENDING_PAYMENT booking for paid tickets', async () => {
    const future = new Date(Date.now() + 86_400_000);
    prisma.idempotencyRecord.findUnique.mockResolvedValue(null);
    prisma.event.findUnique.mockResolvedValue({
      id: 'evt_1',
      status: EventStatus.PUBLISHED,
      startsAt: future,
      endsAt: new Date(future.getTime() + 3_600_000),
    });
    prisma.ticketType.findMany.mockResolvedValue([
      {
        id: 'tt_1',
        eventId: 'evt_1',
        name: 'VIP',
        priceMinor: 25000,
        currency: 'ETB',
        status: TicketTypeStatus.ACTIVE,
        salesStartAt: null,
        salesEndAt: null,
      },
    ]);
    prisma.$executeRaw.mockResolvedValue(1);
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
    prisma.booking.create.mockResolvedValue({
      id: 'bkg_1',
      bookingReference: 'GP-ABC123',
      status: BookingStatus.PENDING_PAYMENT,
      currency: 'ETB',
      subtotalMinor: 50000,
      feesMinor: 0,
      totalMinor: 50000,
      expiresAt,
      confirmedAt: null,
    });

    const result = await bookingsService.createBooking(
      attendee,
      {
        eventId: 'evt_1',
        items: [{ ticketTypeId: 'tt_1', quantity: 2 }],
      },
      'idem-key-1',
    );

    expect(result.status).toBe(BookingStatus.PENDING_PAYMENT);
    expect(result.totalMinor).toBe(50000);
    expect(prisma.idempotencyRecord.create).toHaveBeenCalledTimes(1);
  });

  it('replays cached response on matching Idempotency-Key without creating another booking', async () => {
    const cached = {
      bookingId: 'bkg_cached',
      bookingReference: 'GP-CACHED',
      status: BookingStatus.PENDING_PAYMENT,
      currency: 'ETB',
      subtotalMinor: 50000,
      feesMinor: 0,
      totalMinor: 50000,
      expiresAt: '2026-12-15T19:00:00.000Z',
      confirmedAt: null,
    };

    // Match hash by running createBooking with the same DTO
    const dto = { eventId: 'evt_1', items: [{ ticketTypeId: 'tt_1', quantity: 2 }] };
    const { createHash } = await import('crypto');
    const requestHash = createHash('sha256')
      .update(JSON.stringify({ eventId: 'evt_1', items: [{ ticketTypeId: 'tt_1', quantity: 2 }] }))
      .digest('hex');

    prisma.idempotencyRecord.findUnique.mockResolvedValue({
      requestHash,
      responseJson: cached,
    });

    const result = await bookingsService.createBooking(attendee, dto, 'idem-key-1');
    expect(result).toEqual(cached);
    expect(prisma.booking.create).not.toHaveBeenCalled();
  });

  it('immediately confirms free bookings (totalMinor === 0)', async () => {
    const future = new Date(Date.now() + 86_400_000);
    prisma.event.findUnique.mockResolvedValue({
      id: 'evt_1',
      status: EventStatus.PUBLISHED,
      startsAt: future,
      endsAt: new Date(future.getTime() + 3_600_000),
    });
    prisma.ticketType.findMany.mockResolvedValue([
      {
        id: 'tt_free',
        eventId: 'evt_1',
        name: 'Community Pass',
        priceMinor: 0,
        currency: 'ETB',
        status: TicketTypeStatus.ACTIVE,
        salesStartAt: null,
        salesEndAt: null,
      },
    ]);
    prisma.$executeRaw.mockResolvedValue(1);
    const now = new Date();
    prisma.booking.create.mockResolvedValue({
      id: 'bkg_free',
      bookingReference: 'GP-FREE01',
      status: BookingStatus.CONFIRMED,
      currency: 'ETB',
      subtotalMinor: 0,
      feesMinor: 0,
      totalMinor: 0,
      expiresAt: null,
      confirmedAt: now,
    });

    const result = await bookingsService.createBooking(attendee, {
      eventId: 'evt_1',
      items: [{ ticketTypeId: 'tt_free', quantity: 1 }],
    });

    expect(result.status).toBe(BookingStatus.CONFIRMED);
    expect(result.expiresAt).toBeNull();
  });

  it('releases reserved inventory exactly once when expiring stale bookings', async () => {
    prisma.booking.findMany.mockResolvedValue([
      {
        id: 'bkg_stale_1',
        items: [{ ticketTypeId: 'tt_1', quantity: 3 }],
      },
      {
        id: 'bkg_already_processed',
        items: [{ ticketTypeId: 'tt_1', quantity: 2 }],
      },
    ]);

    prisma.booking.updateMany
      .mockResolvedValueOnce({ count: 1 }) // First booking transitions PENDING_PAYMENT -> EXPIRED
      .mockResolvedValueOnce({ count: 0 }); // Second booking already transitioned concurrently

    const expired = await expiryService.expireStaleBookings(new Date());

    expect(expired).toBe(1);
    expect(prisma.ticketType.update).toHaveBeenCalledTimes(1);
    expect(prisma.ticketType.update).toHaveBeenCalledWith({
      where: { id: 'tt_1' },
      data: { quantityReserved: { decrement: 3 } },
    });
  });
});
