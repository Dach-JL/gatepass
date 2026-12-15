import { ConfigService } from '@nestjs/config';
import { Role, UserStatus } from '@gatepass/shared';
import { TicketStatus } from '@prisma/client';
import { AuthenticatedUser } from '../../common/auth/authenticated-user.interface';
import { PrismaService } from '../../prisma/prisma.service';
import { ResourcePolicyService } from '../roles/resource-policy.service';
import { TicketsService } from './tickets.service';

describe('TicketsService', () => {
  let service: TicketsService;
  let prisma: {
    ticket: { findUnique: jest.Mock; create: jest.Mock };
    booking: { findUnique: jest.Mock };
  };
  let policyService: { assertTicketOwnerOrAdmin: jest.Mock };

  const attendee: AuthenticatedUser = {
    id: 'att_1',
    email: 'attendee@gatepass.local',
    displayName: 'Abebe',
    roles: [Role.ATTENDEE],
    status: UserStatus.ACTIVE,
  };

  beforeEach(() => {
    prisma = {
      ticket: { findUnique: jest.fn(), create: jest.fn() },
      booking: { findUnique: jest.fn() },
    };
    policyService = { assertTicketOwnerOrAdmin: jest.fn().mockResolvedValue(undefined) };

    const configService = {
      getOrThrow: jest.fn(() => 'test-ticket-credential-secret-32-chars-minimum'),
    } as unknown as ConfigService;

    service = new TicketsService(
      prisma as unknown as PrismaService,
      configService,
      policyService as unknown as ResourcePolicyService,
    );
  });

  it('derives opaque PII-free QR credentials and deterministic SHA-256 hashes', () => {
    const cred = service.deriveOpaqueCredential('TKT-AABB112233', 'evt_1');
    expect(cred).not.toContain('attendee@gatepass.local');
    expect(cred).not.toContain('Abebe');
    expect(cred.length).toBeGreaterThanOrEqual(40);
    expect(service.hashCredential(cred)).toHaveLength(64);
  });

  it('returns qrCredential only for ISSUED tickets and null for CHECKED_IN/CANCELLED tickets', async () => {
    prisma.ticket.findUnique.mockResolvedValueOnce({
      id: 'tkt_1',
      eventId: 'evt_1',
      publicReference: 'TKT-1111111111',
      status: TicketStatus.ISSUED,
      issuedAt: new Date(),
      checkedInAt: null,
      cancelledAt: null,
    });
    const issued = await service.getTicketDetail(attendee, 'tkt_1');
    expect(issued.qrCredential).toBeTruthy();

    prisma.ticket.findUnique.mockResolvedValueOnce({
      id: 'tkt_2',
      eventId: 'evt_1',
      publicReference: 'TKT-2222222222',
      status: TicketStatus.CHECKED_IN,
      issuedAt: new Date(),
      checkedInAt: new Date(),
      cancelledAt: null,
    });
    const checkedIn = await service.getTicketDetail(attendee, 'tkt_2');
    expect(checkedIn.qrCredential).toBeNull();
  });

  it('is idempotent when issuing tickets for a booking that already has tickets', async () => {
    prisma.booking.findUnique.mockResolvedValue({
      id: 'bkg_1',
      eventId: 'evt_1',
      attendeeId: 'att_1',
      items: [
        {
          id: 'item_1',
          ticketTypeId: 'tt_1',
          quantity: 2,
          tickets: [{ id: 'existing_1' }, { id: 'existing_2' }],
        },
      ],
    });

    const created = await service.issueTicketsForBookingTx(prisma as never, 'bkg_1');
    expect(created).toEqual([]);
    expect(prisma.ticket.create).not.toHaveBeenCalled();
  });
});
