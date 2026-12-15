import { ErrorCode, Role, UserStatus } from '@gatepass/shared';
import { EventStatus } from '@prisma/client';
import { AuthenticatedUser } from '../../common/auth/authenticated-user.interface';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ResourcePolicyService } from '../roles/resource-policy.service';
import { TicketTypesService } from './ticket-types.service';

describe('TicketTypesService', () => {
  let service: TicketTypesService;
  let prisma: {
    event: { findUnique: jest.Mock };
    ticketType: { create: jest.Mock; findUnique: jest.Mock; update: jest.Mock };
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
      ticketType: { create: jest.fn(), findUnique: jest.fn(), update: jest.fn() },
      $transaction: jest.fn((cb: (tx: unknown) => Promise<unknown>) => cb(prisma)),
    };
    policyService = { assertEventOwnerOrAdmin: jest.fn().mockResolvedValue(undefined) };
    auditService = { log: jest.fn().mockResolvedValue(undefined) };

    service = new TicketTypesService(
      prisma as unknown as PrismaService,
      policyService as unknown as ResourcePolicyService,
      auditService as unknown as AuditService,
    );
  });

  it('rejects ticket type creation that exceeds event capacity', async () => {
    prisma.event.findUnique.mockResolvedValue({
      id: 'evt_1',
      status: EventStatus.DRAFT,
      capacity: 100,
      ticketTypes: [{ quantityTotal: 80 }],
    });

    await expect(
      service.create(organizer, 'evt_1', {
        name: 'VIP',
        priceMinor: 50000,
        currency: 'ETB',
        quantityTotal: 30,
      }),
    ).rejects.toMatchObject({ code: ErrorCode.VALIDATION_ERROR });
  });

  it('rejects invalid sales windows where salesEndAt <= salesStartAt', async () => {
    prisma.event.findUnique.mockResolvedValue({
      id: 'evt_1',
      status: EventStatus.DRAFT,
      capacity: 100,
      ticketTypes: [],
    });

    await expect(
      service.create(organizer, 'evt_1', {
        name: 'Early Bird',
        priceMinor: 25000,
        currency: 'ETB',
        quantityTotal: 50,
        salesStartAt: '2027-01-10T10:00:00.000Z',
        salesEndAt: '2027-01-10T09:00:00.000Z',
      }),
    ).rejects.toMatchObject({ code: ErrorCode.VALIDATION_ERROR });
  });

  it('rejects shrinking quantityTotal below quantityReserved + quantitySold', async () => {
    prisma.ticketType.findUnique.mockResolvedValue({
      id: 'tt_1',
      eventId: 'evt_1',
      currency: 'ETB',
      quantityTotal: 100,
      quantityReserved: 15,
      quantitySold: 25,
      salesStartAt: null,
      salesEndAt: null,
      event: {
        id: 'evt_1',
        status: EventStatus.PUBLISHED,
        capacity: 200,
        ticketTypes: [{ id: 'tt_1', quantityTotal: 100 }],
      },
    });

    await expect(
      service.update(organizer, 'tt_1', { quantityTotal: 35 }),
    ).rejects.toMatchObject({ code: ErrorCode.VALIDATION_ERROR });
  });
});
