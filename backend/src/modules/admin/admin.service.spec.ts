import { EventReportStatus, Role, UserStatus } from '@gatepass/shared';
import { UserStatus as PrismaUserStatus } from '@prisma/client';
import { AuthenticatedUser } from '../../common/auth/authenticated-user.interface';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AdminService } from './admin.service';

describe('AdminService', () => {
  let service: AdminService;
  let prisma: {
    user: { findUnique: jest.Mock; update: jest.Mock };
    refreshSession: { updateMany: jest.Mock };
    eventReport: { findUnique: jest.Mock; update: jest.Mock };
    event: { update: jest.Mock };
    ticketType: { updateMany: jest.Mock };
    $transaction: jest.Mock;
  };
  let auditService: { log: jest.Mock };

  const admin: AuthenticatedUser = {
    id: 'admin_1',
    email: 'admin@gatepass.local',
    displayName: 'Admin',
    roles: [Role.ADMIN],
    status: UserStatus.ACTIVE,
  };

  beforeEach(() => {
    prisma = {
      user: { findUnique: jest.fn(), update: jest.fn() },
      refreshSession: { updateMany: jest.fn() },
      eventReport: { findUnique: jest.fn(), update: jest.fn() },
      event: { update: jest.fn() },
      ticketType: { updateMany: jest.fn() },
      $transaction: jest.fn((cb: (tx: unknown) => Promise<unknown>) => cb(prisma)),
    };
    auditService = { log: jest.fn().mockResolvedValue(undefined) };

    service = new AdminService(
      prisma as unknown as PrismaService,
      auditService as unknown as AuditService,
    );
  });

  it('suspends abusive account, revokes all active refresh sessions, and logs USER_SUSPENDED', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'u_2', status: PrismaUserStatus.ACTIVE });
    prisma.user.update.mockResolvedValue({
      id: 'u_2',
      email: 'u2@gatepass.local',
      displayName: 'Bad Actor',
      status: PrismaUserStatus.SUSPENDED,
    });

    const result = await service.suspendUser(admin, 'u_2', { reason: 'Fraudulent listings' });
    expect(result.status).toBe(PrismaUserStatus.SUSPENDED);
    expect(prisma.refreshSession.updateMany).toHaveBeenCalledWith({
      where: { userId: 'u_2', revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({
        actorUserId: 'admin_1',
        action: 'USER_SUSPENDED',
        entityId: 'u_2',
      }),
      expect.anything(),
    );
  });

  it('reviews an event report, cancels the event when requested, and audits decision', async () => {
    prisma.eventReport.findUnique.mockResolvedValue({
      id: 'rep_1',
      eventId: 'evt_1',
      status: EventReportStatus.OPEN,
    });
    prisma.eventReport.update.mockResolvedValue({
      id: 'rep_1',
      status: EventReportStatus.RESOLVED,
    });

    const result = await service.reviewEventReport(admin, 'rep_1', {
      status: EventReportStatus.RESOLVED,
      reviewNote: 'Confirmed counterfeit event',
      cancelEvent: true,
    });

    expect(result.status).toBe(EventReportStatus.RESOLVED);
    expect(prisma.event.update).toHaveBeenCalledTimes(1);
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({
        actorUserId: 'admin_1',
        action: 'EVENT_REPORT_REVIEWED',
        entityId: 'rep_1',
      }),
      expect.anything(),
    );
  });
});
