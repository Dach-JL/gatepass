import { HttpStatus, Injectable } from '@nestjs/common';
import {
  DEFAULT_PAGE,
  DEFAULT_PAGE_LIMIT,
  ErrorCode,
  MAX_PAGE_LIMIT,
  PaginatedResponse,
} from '@gatepass/shared';
import { EventStatus, Prisma, TicketTypeStatus } from '@prisma/client';
import { randomBytes } from 'crypto';
import type { AuthenticatedUser } from '../../common/auth/authenticated-user.interface';
import { AppException } from '../../common/errors/app.exception';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { MediaService } from '../media/media.service';
import { ResourcePolicyService } from '../roles/resource-policy.service';
import { CancelEventDto } from './dto/cancel-event.dto';
import { CreateEventDto } from './dto/create-event.dto';
import { ListEventsQueryDto } from './dto/list-events-query.dto';
import { UpdateEventDto } from './dto/update-event.dto';

const PUBLIC_EVENT_SELECT = {
  id: true,
  title: true,
  slug: true,
  description: true,
  category: true,
  venueName: true,
  address: true,
  city: true,
  country: true,
  startsAt: true,
  endsAt: true,
  timezone: true,
  status: true,
  capacity: true,
  posterUrl: true,
  cancellationPolicy: true,
  publishedAt: true,
  organizer: {
    select: {
      id: true,
      displayName: true,
    },
  },
} as const;

@Injectable()
export class EventsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policyService: ResourcePolicyService,
    private readonly auditService: AuditService,
    private readonly mediaService: MediaService,
  ) {}

  async listPublicEvents(query: ListEventsQueryDto): Promise<PaginatedResponse<unknown>> {
    const page = Math.max(1, query.page ?? DEFAULT_PAGE);
    const limit = Math.min(MAX_PAGE_LIMIT, Math.max(1, query.limit ?? DEFAULT_PAGE_LIMIT));
    const skip = (page - 1) * limit;

    const where: Prisma.EventWhereInput = {
      status: EventStatus.PUBLISHED,
    };

    if (query.category) {
      where.category = { equals: query.category.trim(), mode: 'insensitive' };
    }

    if (query.city) {
      where.city = { equals: query.city.trim(), mode: 'insensitive' };
    }

    if (query.dateFrom || query.dateTo) {
      where.startsAt = {
        ...(query.dateFrom ? { gte: new Date(query.dateFrom) } : {}),
        ...(query.dateTo ? { lte: new Date(query.dateTo) } : {}),
      };
    }

    if (query.search && query.search.trim().length > 0) {
      const term = query.search.trim();
      where.OR = [
        { title: { contains: term, mode: 'insensitive' } },
        { description: { contains: term, mode: 'insensitive' } },
        { venueName: { contains: term, mode: 'insensitive' } },
        { city: { contains: term, mode: 'insensitive' } },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.event.findMany({
        where,
        select: PUBLIC_EVENT_SELECT,
        orderBy: { startsAt: 'asc' },
        skip,
        take: limit,
      }),
      this.prisma.event.count({ where }),
    ]);

    return {
      data: items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async getPublicEventDetail(eventIdOrSlug: string) {
    const event = await this.prisma.event.findFirst({
      where: {
        status: EventStatus.PUBLISHED,
        OR: [{ id: eventIdOrSlug }, { slug: eventIdOrSlug }],
      },
      select: {
        ...PUBLIC_EVENT_SELECT,
        ticketTypes: {
          where: { status: TicketTypeStatus.ACTIVE },
          orderBy: { priceMinor: 'asc' },
          select: {
            id: true,
            name: true,
            description: true,
            priceMinor: true,
            currency: true,
            quantityTotal: true,
            quantityReserved: true,
            quantitySold: true,
            salesStartAt: true,
            salesEndAt: true,
            status: true,
          },
        },
      },
    });

    if (!event) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Event not found', HttpStatus.NOT_FOUND);
    }

    return {
      ...event,
      ticketTypes: event.ticketTypes.map((tt) => ({
        id: tt.id,
        name: tt.name,
        description: tt.description,
        priceMinor: tt.priceMinor,
        currency: tt.currency,
        salesStartAt: tt.salesStartAt,
        salesEndAt: tt.salesEndAt,
        status: tt.status,
        availableQuantity: Math.max(0, tt.quantityTotal - tt.quantityReserved - tt.quantitySold),
      })),
    };
  }

  async listOrganizerEvents(
    user: AuthenticatedUser,
    query: ListEventsQueryDto,
  ): Promise<PaginatedResponse<unknown>> {
    const page = Math.max(1, query.page ?? DEFAULT_PAGE);
    const limit = Math.min(MAX_PAGE_LIMIT, Math.max(1, query.limit ?? DEFAULT_PAGE_LIMIT));
    const skip = (page - 1) * limit;

    const where: Prisma.EventWhereInput = {
      organizerId: user.id,
    };

    const [items, total] = await Promise.all([
      this.prisma.event.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: {
          _count: {
            select: {
              ticketTypes: true,
              bookings: true,
              tickets: true,
              checkIns: true,
            },
          },
        },
      }),
      this.prisma.event.count({ where }),
    ]);

    return {
      data: items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async createDraft(user: AuthenticatedUser, dto: CreateEventDto) {
    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);

    this.assertValidDateRange(startsAt, endsAt);

    if (dto.posterUrl) {
      this.mediaService.assertValidPosterUrl(dto.posterUrl);
    }

    const slug = this.generateSlug(dto.title);

    return this.prisma.$transaction(async (tx) => {
      const event = await tx.event.create({
        data: {
          organizerId: user.id,
          title: dto.title.trim(),
          slug,
          description: dto.description.trim(),
          category: dto.category.trim(),
          venueName: dto.venueName.trim(),
          address: dto.address.trim(),
          city: dto.city.trim(),
          country: dto.country.trim(),
          startsAt,
          endsAt,
          timezone: dto.timezone.trim(),
          status: EventStatus.DRAFT,
          capacity: dto.capacity,
          posterUrl: dto.posterUrl ?? null,
          cancellationPolicy: dto.cancellationPolicy?.trim() ?? null,
          paymentChannel: dto.paymentChannel?.trim() || null,
          paymentAccountName: dto.paymentAccountName?.trim() || null,
          paymentAccountNumber: dto.paymentAccountNumber?.trim() || null,
        },
      });

      await this.auditService.log(
        {
          actorUserId: user.id,
          action: 'EVENT_CREATED',
          entityType: 'Event',
          entityId: event.id,
          metadata: { slug: event.slug },
        },
        tx,
      );

      return event;
    });
  }

  async updateEvent(user: AuthenticatedUser, eventId: string, dto: UpdateEventDto) {
    await this.policyService.assertEventOwnerOrAdmin(user, eventId);

    const existing = await this.prisma.event.findUnique({
      where: { id: eventId },
      include: {
        ticketTypes: {
          select: { quantityTotal: true, quantityReserved: true, quantitySold: true },
        },
      },
    });

    if (!existing) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Event not found', HttpStatus.NOT_FOUND);
    }

    if (existing.status === EventStatus.CANCELLED || existing.status === EventStatus.COMPLETED) {
      throw new AppException(
        ErrorCode.CONFLICT,
        `Cannot edit an event in ${existing.status} state`,
        HttpStatus.CONFLICT,
      );
    }

    if (dto.posterUrl) {
      this.mediaService.assertValidPosterUrl(dto.posterUrl);
    }

    const nextStartsAt = dto.startsAt ? new Date(dto.startsAt) : existing.startsAt;
    const nextEndsAt = dto.endsAt ? new Date(dto.endsAt) : existing.endsAt;
    this.assertValidDateRange(nextStartsAt, nextEndsAt);

    if (dto.capacity !== undefined) {
      const allocated = existing.ticketTypes.reduce((sum, tt) => sum + tt.quantityTotal, 0);
      if (dto.capacity < allocated) {
        throw new AppException(
          ErrorCode.VALIDATION_ERROR,
          `Event capacity (${dto.capacity}) cannot be lower than total allocated ticket inventory (${allocated})`,
          HttpStatus.BAD_REQUEST,
        );
      }
    }

    // Published events only allow updating non-breaking fields.
    if (existing.status === EventStatus.PUBLISHED) {
      const restrictedFields: Array<keyof UpdateEventDto> = ['startsAt', 'endsAt', 'timezone'];
      for (const field of restrictedFields) {
        if (dto[field] !== undefined) {
          throw new AppException(
            ErrorCode.CONFLICT,
            `Field "${field}" cannot be changed after an event is published`,
            HttpStatus.CONFLICT,
          );
        }
      }
    }

    return this.prisma.event.update({
      where: { id: eventId },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description.trim() } : {}),
        ...(dto.category !== undefined ? { category: dto.category.trim() } : {}),
        ...(dto.venueName !== undefined ? { venueName: dto.venueName.trim() } : {}),
        ...(dto.address !== undefined ? { address: dto.address.trim() } : {}),
        ...(dto.city !== undefined ? { city: dto.city.trim() } : {}),
        ...(dto.country !== undefined ? { country: dto.country.trim() } : {}),
        ...(dto.startsAt !== undefined ? { startsAt: nextStartsAt } : {}),
        ...(dto.endsAt !== undefined ? { endsAt: nextEndsAt } : {}),
        ...(dto.timezone !== undefined ? { timezone: dto.timezone.trim() } : {}),
        ...(dto.capacity !== undefined ? { capacity: dto.capacity } : {}),
        ...(dto.posterUrl !== undefined ? { posterUrl: dto.posterUrl } : {}),
        ...(dto.cancellationPolicy !== undefined
          ? { cancellationPolicy: dto.cancellationPolicy.trim() }
          : {}),
        ...(dto.paymentChannel !== undefined
          ? { paymentChannel: dto.paymentChannel.trim() || null }
          : {}),
        ...(dto.paymentAccountName !== undefined
          ? { paymentAccountName: dto.paymentAccountName.trim() || null }
          : {}),
        ...(dto.paymentAccountNumber !== undefined
          ? { paymentAccountNumber: dto.paymentAccountNumber.trim() || null }
          : {}),
      },
    });
  }

  async publishEvent(user: AuthenticatedUser, eventId: string) {
    await this.policyService.assertEventOwnerOrAdmin(user, eventId);

    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      include: {
        ticketTypes: true,
      },
    });

    if (!event) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Event not found', HttpStatus.NOT_FOUND);
    }

    if (event.status !== EventStatus.DRAFT) {
      throw new AppException(
        ErrorCode.CONFLICT,
        `Only DRAFT events can be published (current status: ${event.status})`,
        HttpStatus.CONFLICT,
      );
    }

    const errors: string[] = [];
    const now = new Date();

    if (event.startsAt <= now) {
      errors.push('Event start time must be in the future');
    }
    if (event.endsAt <= event.startsAt) {
      errors.push('Event end time must be after start time');
    }
    if (!event.cancellationPolicy || event.cancellationPolicy.trim().length === 0) {
      errors.push('A cancellation policy is required before publishing');
    }

    const activeTicketTypes = event.ticketTypes.filter(
      (tt) => tt.status === TicketTypeStatus.ACTIVE && tt.quantityTotal > 0,
    );
    if (activeTicketTypes.length === 0) {
      errors.push('At least one active ticket type with positive inventory is required');
    }

    const totalAllocated = event.ticketTypes.reduce((sum, tt) => sum + tt.quantityTotal, 0);
    if (totalAllocated > event.capacity) {
      errors.push(
        `Total ticket type inventory (${totalAllocated}) exceeds event capacity (${event.capacity})`,
      );
    }

    for (const tt of activeTicketTypes) {
      if (tt.salesStartAt && tt.salesEndAt && tt.salesEndAt <= tt.salesStartAt) {
        errors.push(`Ticket type "${tt.name}" has an invalid sales window`);
      }
    }

    if (errors.length > 0) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        'Event cannot be published until all publication requirements are met',
        HttpStatus.BAD_REQUEST,
        errors,
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const published = await tx.event.update({
        where: { id: eventId },
        data: {
          status: EventStatus.PUBLISHED,
          publishedAt: now,
        },
      });

      await this.auditService.log(
        {
          actorUserId: user.id,
          action: 'EVENT_PUBLISHED',
          entityType: 'Event',
          entityId: eventId,
          metadata: { totalAllocated, activeTicketTypes: activeTicketTypes.length },
        },
        tx,
      );

      return published;
    });
  }

  async cancelEvent(user: AuthenticatedUser, eventId: string, dto: CancelEventDto) {
    await this.policyService.assertEventOwnerOrAdmin(user, eventId);

    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      select: { id: true, status: true },
    });

    if (!event) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Event not found', HttpStatus.NOT_FOUND);
    }

    if (event.status !== EventStatus.PUBLISHED) {
      throw new AppException(
        ErrorCode.CONFLICT,
        `Only PUBLISHED events can be cancelled (current status: ${event.status})`,
        HttpStatus.CONFLICT,
      );
    }

    const now = new Date();
    const reason = dto.reason.trim();

    return this.prisma.$transaction(async (tx) => {
      const cancelled = await tx.event.update({
        where: { id: eventId },
        data: {
          status: EventStatus.CANCELLED,
          cancelledAt: now,
          cancelReason: reason,
        },
      });

      await tx.ticketType.updateMany({
        where: { eventId, status: TicketTypeStatus.ACTIVE },
        data: { status: TicketTypeStatus.PAUSED },
      });

      await this.auditService.log(
        {
          actorUserId: user.id,
          action: 'EVENT_CANCELLED',
          entityType: 'Event',
          entityId: eventId,
          metadata: { reason },
        },
        tx,
      );

      return cancelled;
    });
  }

  private assertValidDateRange(startsAt: Date, endsAt: Date): void {
    if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        'Invalid event start or end timestamp',
        HttpStatus.BAD_REQUEST,
      );
    }
    if (endsAt <= startsAt) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        'Event end time must be after start time',
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  private generateSlug(title: string): string {
    const base = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60);
    const suffix = randomBytes(3).toString('hex');
    return `${base || 'event'}-${suffix}`;
  }
}
