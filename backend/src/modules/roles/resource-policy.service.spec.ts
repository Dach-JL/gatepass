import { ErrorCode, Role, UserStatus } from '@gatepass/shared';
import { AuthenticatedUser } from '../../common/auth/authenticated-user.interface';
import { PrismaService } from '../../prisma/prisma.service';
import { ResourcePolicyService } from './resource-policy.service';

describe('ResourcePolicyService', () => {
  let service: ResourcePolicyService;
  let prisma: {
    event: { findUnique: jest.Mock };
    eventStaff: { findUnique: jest.Mock };
    booking: { findUnique: jest.Mock };
    ticket: { findUnique: jest.Mock };
  };

  const organizer: AuthenticatedUser = {
    id: 'org_1',
    email: 'org@gatepass.local',
    displayName: 'Organizer',
    roles: [Role.ORGANIZER],
    status: UserStatus.ACTIVE,
  };

  const otherUser: AuthenticatedUser = {
    id: 'user_2',
    email: 'other@gatepass.local',
    displayName: 'Other',
    roles: [Role.ATTENDEE, Role.STAFF],
    status: UserStatus.ACTIVE,
  };

  const admin: AuthenticatedUser = {
    id: 'admin_1',
    email: 'admin@gatepass.local',
    displayName: 'Admin',
    roles: [Role.ADMIN],
    status: UserStatus.ACTIVE,
  };

  beforeEach(() => {
    prisma = {
      event: { findUnique: jest.fn() },
      eventStaff: { findUnique: jest.fn() },
      booking: { findUnique: jest.fn() },
      ticket: { findUnique: jest.fn() },
    };
    service = new ResourcePolicyService(prisma as unknown as PrismaService);
  });

  it('allows event owner and admin, blocks other users', async () => {
    prisma.event.findUnique.mockResolvedValue({ id: 'evt_1', organizerId: 'org_1' });

    await expect(service.assertEventOwnerOrAdmin(organizer, 'evt_1')).resolves.toBeUndefined();
    await expect(service.assertEventOwnerOrAdmin(admin, 'evt_1')).resolves.toBeUndefined();
    await expect(service.assertEventOwnerOrAdmin(otherUser, 'evt_1')).rejects.toMatchObject({
      code: ErrorCode.FORBIDDEN,
    });
  });

  it('blocks revoked or unassigned staff from event check-in', async () => {
    prisma.eventStaff.findUnique.mockResolvedValueOnce(null);
    await expect(service.assertStaffAssignedToEvent(otherUser, 'evt_1')).rejects.toMatchObject({
      code: ErrorCode.FORBIDDEN,
    });

    prisma.eventStaff.findUnique.mockResolvedValueOnce({ id: 'es_1', revokedAt: new Date() });
    await expect(service.assertStaffAssignedToEvent(otherUser, 'evt_1')).rejects.toMatchObject({
      code: ErrorCode.FORBIDDEN,
    });

    prisma.eventStaff.findUnique.mockResolvedValueOnce({ id: 'es_1', revokedAt: null });
    await expect(service.assertStaffAssignedToEvent(otherUser, 'evt_1')).resolves.toBeUndefined();
  });

  it('blocks cross-user booking and ticket access', async () => {
    prisma.booking.findUnique.mockResolvedValue({ id: 'bkg_1', attendeeId: 'org_1' });
    await expect(service.assertBookingOwnerOrAdmin(otherUser, 'bkg_1')).rejects.toMatchObject({
      code: ErrorCode.FORBIDDEN,
    });

    prisma.ticket.findUnique.mockResolvedValue({ id: 'tkt_1', attendeeId: 'org_1' });
    await expect(service.assertTicketOwnerOrAdmin(otherUser, 'tkt_1')).rejects.toMatchObject({
      code: ErrorCode.FORBIDDEN,
    });
  });
});
