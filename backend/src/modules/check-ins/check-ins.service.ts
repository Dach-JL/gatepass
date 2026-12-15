import { HttpStatus, Injectable } from '@nestjs/common';
import {
  CheckInResult,
  DEFAULT_PAGE,
  DEFAULT_PAGE_LIMIT,
  ErrorCode,
  MAX_PAGE_LIMIT,
  PaginatedResponse,
} from '@gatepass/shared';
import {
  CheckInResult as PrismaCheckInResult,
  EventStatus,
  Prisma,
  TicketStatus,
} from '@prisma/client';
import type { AuthenticatedUser } from '../../common/auth/authenticated-user.interface';
import { AppException } from '../../common/errors/app.exception';
import { PrismaService } from '../../prisma/prisma.service';
import { ResourcePolicyService } from '../roles/resource-policy.service';
import { TicketsService } from '../tickets/tickets.service';
import { ValidateCheckInDto } from './dto/validate-check-in.dto';

@Injectable()
export class CheckInsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policyService: ResourcePolicyService,
    private readonly ticketsService: TicketsService,
  ) {}

  async listAssignedEvents(user: AuthenticatedUser) {
    const assignments = await this.prisma.eventStaff.findMany({
      where: {
        userId: user.id,
        revokedAt: null,
        event: {
          status: EventStatus.PUBLISHED,
        },
      },
      orderBy: {
        event: { startsAt: 'asc' },
      },
      select: {
        assignedAt: true,
        event: {
          select: {
            id: true,
            title: true,
            slug: true,
            venueName: true,
            city: true,
            startsAt: true,
            endsAt: true,
            timezone: true,
            status: true,
            capacity: true,
            _count: {
              select: {
                tickets: true,
                checkIns: true,
              },
            },
          },
        },
      },
    });

    return assignments.map((a) => ({
      ...a.event,
      assignedAt: a.assignedAt,
    }));
  }

  /**
   * Server-authoritative atomic QR validation and check-in.
   * Guarantees at most one successful check-in per ticket even under concurrent scans.
   */
  async validateAndCheckIn(
    staff: AuthenticatedUser,
    eventId: string,
    dto: ValidateCheckInDto,
  ) {
    await this.policyService.assertStaffAssignedToEvent(staff, eventId);

    const credentialHash = this.ticketsService.hashCredential(dto.credential.trim());

    const ticket = await this.prisma.ticket.findUnique({
      where: { credentialHash },
      include: {
        event: { select: { id: true, title: true, status: true } },
        ticketType: { select: { id: true, name: true } },
      },
    });

    if (!ticket) {
      throw new AppException(
        ErrorCode.TICKET_INVALID,
        'Ticket credential is invalid',
        HttpStatus.NOT_FOUND,
        { result: CheckInResult.INVALID },
      );
    }

    if (ticket.eventId !== eventId) {
      throw new AppException(
        ErrorCode.WRONG_EVENT,
        'Ticket belongs to a different event',
        HttpStatus.CONFLICT,
        { result: CheckInResult.WRONG_EVENT },
      );
    }

    if (ticket.event.status !== EventStatus.PUBLISHED) {
      throw new AppException(
        ErrorCode.EVENT_NOT_ON_SALE,
        `Event is not active for check-in (status: ${ticket.event.status})`,
        HttpStatus.CONFLICT,
        { result: CheckInResult.CANCELLED },
      );
    }

    if (ticket.status === TicketStatus.CHECKED_IN) {
      throw new AppException(
        ErrorCode.TICKET_ALREADY_USED,
        'Ticket has already been checked in',
        HttpStatus.CONFLICT,
        {
          result: CheckInResult.ALREADY_USED,
          checkedInAt: ticket.checkedInAt?.toISOString() ?? null,
        },
      );
    }

    if (ticket.status !== TicketStatus.ISSUED) {
      const mappedResult =
        ticket.status === TicketStatus.EXPIRED ? CheckInResult.EXPIRED : CheckInResult.CANCELLED;
      throw new AppException(
        ErrorCode.TICKET_INVALID,
        `Ticket is not valid for entry (status: ${ticket.status})`,
        HttpStatus.CONFLICT,
        { result: mappedResult },
      );
    }

    const now = new Date();

    try {
      const checkIn = await this.prisma.$transaction(async (tx) => {
        const updated = await tx.ticket.updateMany({
          where: {
            id: ticket.id,
            status: TicketStatus.ISSUED,
          },
          data: {
            status: TicketStatus.CHECKED_IN,
            checkedInAt: now,
          },
        });

        if (updated.count !== 1) {
          throw new AppException(
            ErrorCode.TICKET_ALREADY_USED,
            'Ticket has already been checked in',
            HttpStatus.CONFLICT,
            { result: CheckInResult.ALREADY_USED },
          );
        }

        return tx.checkIn.create({
          data: {
            ticketId: ticket.id,
            eventId: ticket.eventId,
            staffUserId: staff.id,
            checkedInAt: now,
            deviceReference: dto.deviceReference?.trim() ?? null,
            result: PrismaCheckInResult.ACCEPTED,
          },
        });
      });

      return {
        result: CheckInResult.ACCEPTED,
        checkInId: checkIn.id,
        checkedInAt: checkIn.checkedInAt.toISOString(),
        ticket: {
          id: ticket.id,
          publicReference: ticket.publicReference,
          ticketTypeName: ticket.ticketType.name,
        },
      };
    } catch (error) {
      if (error instanceof AppException) {
        throw error;
      }

      // PostgreSQL unique constraint violation on check_ins.ticket_id (concurrent scan race)
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new AppException(
          ErrorCode.TICKET_ALREADY_USED,
          'Ticket has already been checked in',
          HttpStatus.CONFLICT,
          { result: CheckInResult.ALREADY_USED },
        );
      }

      throw error;
    }
  }

  async listEventCheckIns(
    user: AuthenticatedUser,
    eventId: string,
    page = DEFAULT_PAGE,
    limit = DEFAULT_PAGE_LIMIT,
  ): Promise<PaginatedResponse<unknown>> {
    await this.policyService.assertStaffAssignedToEvent(user, eventId);

    const safePage = Math.max(1, page);
    const safeLimit = Math.min(MAX_PAGE_LIMIT, Math.max(1, limit));
    const skip = (safePage - 1) * safeLimit;

    const [items, total] = await Promise.all([
      this.prisma.checkIn.findMany({
        where: { eventId },
        orderBy: { checkedInAt: 'desc' },
        skip,
        take: safeLimit,
        select: {
          id: true,
          checkedInAt: true,
          result: true,
          deviceReference: true,
          ticket: {
            select: {
              id: true,
              publicReference: true,
              ticketType: { select: { name: true } },
            },
          },
          staff: {
            select: {
              id: true,
              displayName: true,
            },
          },
        },
      }),
      this.prisma.checkIn.count({ where: { eventId } }),
    ]);

    return {
      data: items,
      meta: {
        page: safePage,
        limit: safeLimit,
        total,
        totalPages: Math.ceil(total / safeLimit),
      },
    };
  }
}
