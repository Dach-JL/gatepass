import { ErrorCode, Role, UserStatus } from '@gatepass/shared';
import { EventStatus, UserStatus as PrismaUserStatus } from '@prisma/client';
import { AuthenticatedUser } from '../../common/auth/authenticated-user.interface';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ResourcePolicyService } from '../roles/resource-policy.service';
import { StaffService } from './staff.service';

describe('StaffService', () => {
  let service: StaffService;
  let prisma: {
    event: { findUnique: jest.Mock };
    user: { findUnique: jest.Mock };
    userRole: { upsert: jest.Mock };
    eventStaff: { upsert: jest.Mock; findUnique: jest.Mock; update: jest.Mock; findMany: jest.Mock };
    $transaction: jest.Mock;
  };
  let policyService: { assertEventOwnerOrAdmin: jest.Mock };
  let auditService: { log: jest.Mock };

  const organizer: AuthenticatedUser = {
    id: 'org_1',
    email: 'org@gatepass.local',
    displayName: 'Organizer',
    roles: [Role.ORGANIZER],
    status: UserStatus.ACTIVE,
  };

  beforeEach(() => {
    prisma = {
      event: { findUnique: jest.fn() },
      user: { findUnique: jest.fn() },
      userRole: { upsert: jest.fn() },
      eventStaff: { upsert: jest.fn(), findUnique: jest.fn(), update: jest.fn(), findMany: jest.fn() },
      $transaction: jest.fn((cb: (tx: unknown) => Promise<unknown>) => cb(prisma)),
    };
    policyService = { assertEventOwnerOrAdmin: jest.fn().mockResolvedValue(undefined) };
    auditService = { log: jest.fn().mockResolvedValue(undefined) };

    service = new StaffService(
      prisma as unknown as PrismaService,
      policyService as unknown as ResourcePolicyService,
      auditService as unknown as AuditService,
    );
  });

  it('rejects assigning a suspended user as staff', async () => {
    prisma.event.findUnique.mockResolvedValue({ id: 'evt_1', status: EventStatus.PUBLISHED });
    prisma.user.findUnique.mockResolvedValue({
      id: 'u_bad',
      email: 'bad@gatepass.local',
      displayName: 'Bad',
      status: PrismaUserStatus.SUSPENDED,
    });

    await expect(
      service.assignStaff(organizer, 'evt_1', { email: 'bad@gatepass.local' }),
    ).rejects.toMatchObject({ code: ErrorCode.CONFLICT });
  });

  it('assigns an eligible user, grants STAFF role, and writes audit log', async () => {
    prisma.event.findUnique.mockResolvedValue({ id: 'evt_1', status: EventStatus.PUBLISHED });
    prisma.user.findUnique.mockResolvedValue({
      id: 'u_staff',
      email: 'staff@gatepass.local',
      displayName: 'Staff',
      status: PrismaUserStatus.ACTIVE,
    });
    prisma.eventStaff.upsert.mockResolvedValue({
      id: 'es_1',
      eventId: 'evt_1',
      userId: 'u_staff',
      assignedBy: 'org_1',
      assignedAt: new Date(),
      user: { id: 'u_staff', email: 'staff@gatepass.local', displayName: 'Staff' },
    });

    const result = await service.assignStaff(organizer, 'evt_1', { email: 'staff@gatepass.local' });
    expect(result.userId).toBe('u_staff');
    expect(prisma.userRole.upsert).toHaveBeenCalledTimes(1);
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'STAFF_ASSIGNED', entityId: 'es_1' }),
      expect.anything(),
    );
  });

  it('revokes an active staff assignment and writes audit log', async () => {
    prisma.eventStaff.findUnique.mockResolvedValue({ id: 'es_1', revokedAt: null });
    prisma.eventStaff.update.mockResolvedValue({ id: 'es_1', revokedAt: new Date() });

    const res = await service.revokeStaff(organizer, 'evt_1', 'u_staff');
    expect(res.revoked).toBe(true);
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'STAFF_REVOKED', entityId: 'es_1' }),
      expect.anything(),
    );
  });
});
