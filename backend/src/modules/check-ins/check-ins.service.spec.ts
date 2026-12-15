import { CheckInResult, ErrorCode, Role, UserStatus } from '@gatepass/shared';
import { EventStatus, Prisma, TicketStatus } from '@prisma/client';
import { AuthenticatedUser } from '../../common/auth/authenticated-user.interface';
import { PrismaService } from '../../prisma/prisma.service';
import { ResourcePolicyService } from '../roles/resource-policy.service';
import { TicketsService } from '../tickets/tickets.service';
import { CheckInsService } from './check-ins.service';

describe('CheckInsService', () => {
  let service: CheckInsService;
  let prisma: {
    ticket: { findUnique: jest.Mock; updateMany: jest.Mock };
    checkIn: { create: jest.Mock; findMany: jest.Mock; count: jest.Mock };
    eventStaff: { findMany: jest.Mock };
    $transaction: jest.Mock;
  };
  let policyService: { assertStaffAssignedToEvent: jest.Mock };
  let ticketsService: { hashCredential: jest.Mock };

  const staff: AuthenticatedUser = {
    id: 'staff_1',
    email: 'staff@gatepass.local',
    displayName: 'Gate Staff',
    roles: [Role.STAFF],
    status: UserStatus.ACTIVE,
  };

  beforeEach(() => {
    prisma = {
      ticket: { findUnique: jest.fn(), updateMany: jest.fn() },
      checkIn: { create: jest.fn(), findMany: jest.fn(), count: jest.fn() },
      eventStaff: { findMany: jest.fn() },
      $transaction: jest.fn((cb: (tx: unknown) => Promise<unknown>) => cb(prisma)),
    };
    policyService = { assertStaffAssignedToEvent: jest.fn().mockResolvedValue(undefined) };
    ticketsService = { hashCredential: jest.fn((raw: string) => `hash_${raw}`) };

    service = new CheckInsService(
      prisma as unknown as PrismaService,
      policyService as unknown as ResourcePolicyService,
      ticketsService as unknown as TicketsService,
    );
  });

  it('rejects unknown QR credential with TICKET_INVALID', async () => {
    prisma.ticket.findUnique.mockResolvedValue(null);

    await expect(
      service.validateAndCheckIn(staff, 'evt_1', { credential: 'unknown-opaque-credential-1234' }),
    ).rejects.toMatchObject({ code: ErrorCode.TICKET_INVALID });
  });

  it('rejects ticket belonging to a different event with WRONG_EVENT', async () => {
    prisma.ticket.findUnique.mockResolvedValue({
      id: 'tkt_1',
      eventId: 'evt_OTHER',
      status: TicketStatus.ISSUED,
      event: { id: 'evt_OTHER', title: 'Other', status: EventStatus.PUBLISHED },
      ticketType: { id: 'tt_1', name: 'VIP' },
    });

    await expect(
      service.validateAndCheckIn(staff, 'evt_1', { credential: 'valid-opaque-credential-1234' }),
    ).rejects.toMatchObject({ code: ErrorCode.WRONG_EVENT });
  });

  it('rejects cancelled or refunded tickets', async () => {
    prisma.ticket.findUnique.mockResolvedValue({
      id: 'tkt_1',
      eventId: 'evt_1',
      status: TicketStatus.CANCELLED,
      event: { id: 'evt_1', title: 'Summit', status: EventStatus.PUBLISHED },
      ticketType: { id: 'tt_1', name: 'VIP' },
    });

    await expect(
      service.validateAndCheckIn(staff, 'evt_1', { credential: 'valid-opaque-credential-1234' }),
    ).rejects.toMatchObject({ code: ErrorCode.TICKET_INVALID });
  });

  it('accepts a valid ISSUED ticket atomically', async () => {
    prisma.ticket.findUnique.mockResolvedValue({
      id: 'tkt_1',
      eventId: 'evt_1',
      publicReference: 'TKT-1234567890',
      status: TicketStatus.ISSUED,
      event: { id: 'evt_1', title: 'Summit', status: EventStatus.PUBLISHED },
      ticketType: { id: 'tt_1', name: 'VIP' },
    });
    prisma.ticket.updateMany.mockResolvedValue({ count: 1 });
    const now = new Date();
    prisma.checkIn.create.mockResolvedValue({ id: 'chk_1', checkedInAt: now });

    const res = await service.validateAndCheckIn(staff, 'evt_1', {
      credential: 'valid-opaque-credential-1234',
    });

    expect(res.result).toBe(CheckInResult.ACCEPTED);
    expect(res.checkInId).toBe('chk_1');
    expect(res.ticket.publicReference).toBe('TKT-1234567890');
  });

  it('translates concurrent scan P2002 unique constraint conflict into TICKET_ALREADY_USED', async () => {
    prisma.ticket.findUnique.mockResolvedValue({
      id: 'tkt_1',
      eventId: 'evt_1',
      publicReference: 'TKT-1234567890',
      status: TicketStatus.ISSUED,
      event: { id: 'evt_1', title: 'Summit', status: EventStatus.PUBLISHED },
      ticketType: { id: 'tt_1', name: 'VIP' },
    });
    prisma.ticket.updateMany.mockResolvedValue({ count: 1 });
    prisma.checkIn.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: '6.19.3',
      }),
    );

    await expect(
      service.validateAndCheckIn(staff, 'evt_1', { credential: 'valid-opaque-credential-1234' }),
    ).rejects.toMatchObject({ code: ErrorCode.TICKET_ALREADY_USED });
  });
});
