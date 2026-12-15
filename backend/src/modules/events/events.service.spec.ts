import { ErrorCode, Role, UserStatus } from '@gatepass/shared';
import { EventStatus, TicketTypeStatus } from '@prisma/client';
import { AuthenticatedUser } from '../../common/auth/authenticated-user.interface';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { MediaService } from '../media/media.service';
import { ResourcePolicyService } from '../roles/resource-policy.service';
import { EventsService } from './events.service';

describe('EventsService', () => {
  let service: EventsService;
  let prisma: {
    event: {
      findMany: jest.Mock;
      count: jest.Mock;
      findFirst: jest.Mock;
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
    };
    ticketType: { updateMany: jest.Mock };
    $transaction: jest.Mock;
  };
  let policyService: { assertEventOwnerOrAdmin: jest.Mock };
  let auditService: { log: jest.Mock };
  let mediaService: { assertValidPosterUrl: jest.Mock };

  const organizer: AuthenticatedUser = {
    id: 'org_1',
    email: 'org@gatepass.local',
    displayName: 'Organizer',
    roles: [Role.ORGANIZER],
    status: UserStatus.ACTIVE,
  };

  beforeEach(() => {
    prisma = {
      event: {
        findMany: jest.fn(),
        count: jest.fn(),
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      ticketType: { updateMany: jest.fn() },
      $transaction: jest.fn((cb: (tx: unknown) => Promise<unknown>) => cb(prisma)),
    };
    policyService = { assertEventOwnerOrAdmin: jest.fn().mockResolvedValue(undefined) };
    auditService = { log: jest.fn().mockResolvedValue(undefined) };
    mediaService = { assertValidPosterUrl: jest.fn() };

    service = new EventsService(
      prisma as unknown as PrismaService,
      policyService as unknown as ResourcePolicyService,
      auditService as unknown as AuditService,
      mediaService as unknown as MediaService,
    );
  });

  it('rejects draft creation when endsAt <= startsAt', async () => {
    await expect(
      service.createDraft(organizer, {
        title: 'Bad Schedule Event',
        description: 'A test event with invalid dates.',
        category: 'Music',
        venueName: 'Hall',
        address: 'Bole',
        city: 'Addis Ababa',
        country: 'ET',
        startsAt: '2027-01-10T10:00:00.000Z',
        endsAt: '2027-01-10T09:00:00.000Z',
        timezone: 'Africa/Addis_Ababa',
        capacity: 100,
      }),
    ).rejects.toMatchObject({ code: ErrorCode.VALIDATION_ERROR });
  });

  it('blocks publishing when ticket types are missing or policy is empty', async () => {
    const futureStart = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const futureEnd = new Date(futureStart.getTime() + 3 * 60 * 60 * 1000);

    prisma.event.findUnique.mockResolvedValue({
      id: 'evt_1',
      status: EventStatus.DRAFT,
      startsAt: futureStart,
      endsAt: futureEnd,
      capacity: 100,
      cancellationPolicy: null,
      ticketTypes: [],
    });

    await expect(service.publishEvent(organizer, 'evt_1')).rejects.toMatchObject({
      code: ErrorCode.VALIDATION_ERROR,
    });
  });

  it('publishes a valid draft event and logs EVENT_PUBLISHED', async () => {
    const futureStart = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const futureEnd = new Date(futureStart.getTime() + 3 * 60 * 60 * 1000);

    prisma.event.findUnique.mockResolvedValue({
      id: 'evt_1',
      status: EventStatus.DRAFT,
      startsAt: futureStart,
      endsAt: futureEnd,
      capacity: 200,
      cancellationPolicy: 'Full refund up to 24h prior.',
      ticketTypes: [
        {
          id: 'tt_1',
          name: 'General',
          status: TicketTypeStatus.ACTIVE,
          quantityTotal: 150,
          salesStartAt: null,
          salesEndAt: null,
        },
      ],
    });
    prisma.event.update.mockResolvedValue({ id: 'evt_1', status: EventStatus.PUBLISHED });

    const res = await service.publishEvent(organizer, 'evt_1');
    expect(res.status).toBe(EventStatus.PUBLISHED);
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'EVENT_PUBLISHED', entityId: 'evt_1' }),
      expect.anything(),
    );
  });

  it('cancels a published event, pauses ticket types, and logs reason', async () => {
    prisma.event.findUnique.mockResolvedValue({ id: 'evt_1', status: EventStatus.PUBLISHED });
    prisma.event.update.mockResolvedValue({ id: 'evt_1', status: EventStatus.CANCELLED });

    const res = await service.cancelEvent(organizer, 'evt_1', { reason: 'Venue flooded' });
    expect(res.status).toBe(EventStatus.CANCELLED);
    expect(prisma.ticketType.updateMany).toHaveBeenCalledWith({
      where: { eventId: 'evt_1', status: TicketTypeStatus.ACTIVE },
      data: { status: TicketTypeStatus.PAUSED },
    });
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'EVENT_CANCELLED',
        entityId: 'evt_1',
        metadata: { reason: 'Venue flooded' },
      }),
      expect.anything(),
    );
  });

  it('lists only PUBLISHED events in public discovery', async () => {
    prisma.event.findMany.mockResolvedValue([]);
    prisma.event.count.mockResolvedValue(0);

    const res = await service.listPublicEvents({ city: 'Addis Ababa', page: 1, limit: 10 });
    expect(res.meta.total).toBe(0);
    expect(prisma.event.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: EventStatus.PUBLISHED,
        }),
      }),
    );
  });
});
