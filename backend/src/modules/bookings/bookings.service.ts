import { HttpStatus, Injectable } from '@nestjs/common';
import {
  BookingStatus,
  DEFAULT_PAGE,
  DEFAULT_PAGE_LIMIT,
  ErrorCode,
  MAX_PAGE_LIMIT,
  PaginatedResponse,
} from '@gatepass/shared';
import {
  BookingStatus as PrismaBookingStatus,
  EventStatus,
  Prisma,
  TicketStatus,
  TicketTypeStatus,
} from '@prisma/client';
import { createHash, randomBytes } from 'crypto';
import type { AuthenticatedUser } from '../../common/auth/authenticated-user.interface';
import { AppException } from '../../common/errors/app.exception';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ResourcePolicyService } from '../roles/resource-policy.service';
import { TicketsService } from '../tickets/tickets.service';
import { assertBookingTransition } from './booking-state-machine';
import { CancelBookingDto } from './dto/cancel-booking.dto';
import { CreateBookingDto } from './dto/create-booking.dto';
import { ListBookingsQueryDto } from './dto/list-bookings-query.dto';

const RESERVATION_TTL_MS = 15 * 60 * 1000; // 15 minutes
const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const MAX_TICKETS_PER_BOOKING = 20;

export interface CreateBookingResponse {
  bookingId: string;
  bookingReference: string;
  status: BookingStatus;
  currency: string;
  subtotalMinor: number;
  feesMinor: number;
  totalMinor: number;
  expiresAt: string | null;
  confirmedAt: string | null;
}

@Injectable()
export class BookingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policyService: ResourcePolicyService,
    private readonly auditService: AuditService,
    private readonly ticketsService: TicketsService,
    private readonly notificationsService: NotificationsService,
  ) {}

  async createBooking(
    user: AuthenticatedUser,
    dto: CreateBookingDto,
    idempotencyKey?: string,
  ): Promise<CreateBookingResponse> {
    const normalizedKey = idempotencyKey?.trim();
    const requestHash = this.computeRequestHash(dto);

    if (normalizedKey) {
      const existingRecord = await this.prisma.idempotencyRecord.findUnique({
        where: {
          userId_operation_key: {
            userId: user.id,
            operation: 'CREATE_BOOKING',
            key: normalizedKey,
          },
        },
      });

      if (existingRecord) {
        if (existingRecord.requestHash !== requestHash) {
          throw new AppException(
            ErrorCode.CONFLICT,
            'Idempotency-Key was already used with a different booking payload',
            HttpStatus.CONFLICT,
          );
        }
        return existingRecord.responseJson as unknown as CreateBookingResponse;
      }
    }

    // Consolidate duplicate ticketTypeId lines and enforce per-booking limit.
    const mergedQuantities = new Map<string, number>();
    let totalQuantity = 0;
    for (const item of dto.items) {
      const prev = mergedQuantities.get(item.ticketTypeId) ?? 0;
      mergedQuantities.set(item.ticketTypeId, prev + item.quantity);
      totalQuantity += item.quantity;
    }

    if (totalQuantity > MAX_TICKETS_PER_BOOKING) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        `Cannot book more than ${MAX_TICKETS_PER_BOOKING} tickets in a single booking`,
        HttpStatus.BAD_REQUEST,
      );
    }

    const now = new Date();
    const event = await this.prisma.event.findUnique({
      where: { id: dto.eventId },
      select: { id: true, status: true, startsAt: true, endsAt: true },
    });

    if (!event) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Event not found', HttpStatus.NOT_FOUND);
    }

    if (event.status !== EventStatus.PUBLISHED || event.endsAt <= now) {
      throw new AppException(
        ErrorCode.EVENT_NOT_ON_SALE,
        'This event is not currently open for booking',
        HttpStatus.CONFLICT,
      );
    }

    const sortedTicketTypeIds = Array.from(mergedQuantities.keys()).sort();
    const ticketTypes = await this.prisma.ticketType.findMany({
      where: {
        id: { in: sortedTicketTypeIds },
        eventId: event.id,
      },
    });

    if (ticketTypes.length !== sortedTicketTypeIds.length) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'One or more requested ticket types do not belong to this event',
        HttpStatus.NOT_FOUND,
      );
    }

    const ticketTypeById = new Map(ticketTypes.map((tt) => [tt.id, tt]));
    const currencies = new Set<string>();
    let subtotalMinor = 0;

    const preparedItems = sortedTicketTypeIds.map((ticketTypeId) => {
      const tt = ticketTypeById.get(ticketTypeId)!;
      const quantity = mergedQuantities.get(ticketTypeId)!;

      if (tt.status !== TicketTypeStatus.ACTIVE) {
        throw new AppException(
          ErrorCode.EVENT_NOT_ON_SALE,
          `Ticket type "${tt.name}" is not currently on sale`,
          HttpStatus.CONFLICT,
        );
      }

      if (tt.salesStartAt && tt.salesStartAt > now) {
        throw new AppException(
          ErrorCode.EVENT_NOT_ON_SALE,
          `Sales for "${tt.name}" have not started yet`,
          HttpStatus.CONFLICT,
        );
      }

      if (tt.salesEndAt && tt.salesEndAt <= now) {
        throw new AppException(
          ErrorCode.EVENT_NOT_ON_SALE,
          `Sales for "${tt.name}" have ended`,
          HttpStatus.CONFLICT,
        );
      }

      currencies.add(tt.currency);
      const lineTotalMinor = tt.priceMinor * quantity;
      subtotalMinor += lineTotalMinor;

      return {
        ticketTypeId: tt.id,
        quantity,
        unitPriceMinor: tt.priceMinor,
        lineTotalMinor,
      };
    });

    if (currencies.size !== 1) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        'All ticket types in a single booking must use the same currency',
        HttpStatus.BAD_REQUEST,
      );
    }

    const currency = Array.from(currencies)[0];
    const feesMinor = 0;
    const totalMinor = subtotalMinor + feesMinor;
    const isFree = totalMinor === 0;
    const status = isFree ? PrismaBookingStatus.CONFIRMED : PrismaBookingStatus.PENDING_PAYMENT;
    const expiresAt = isFree ? null : new Date(now.getTime() + RESERVATION_TTL_MS);
    const confirmedAt = isFree ? now : null;
    const bookingReference = this.generateBookingReference();

    const response = await this.prisma.$transaction(async (tx) => {
      // Atomic conditional inventory update per ticket type (sorted order prevents deadlocks).
      for (const item of preparedItems) {
        const affectedRows = isFree
          ? await tx.$executeRaw`
              UPDATE "ticket_types"
              SET "quantity_sold" = "quantity_sold" + ${item.quantity}, "updated_at" = NOW()
              WHERE "id" = ${item.ticketTypeId}
                AND "status" = 'ACTIVE'
                AND ("quantity_total" - "quantity_reserved" - "quantity_sold") >= ${item.quantity}
            `
          : await tx.$executeRaw`
              UPDATE "ticket_types"
              SET "quantity_reserved" = "quantity_reserved" + ${item.quantity}, "updated_at" = NOW()
              WHERE "id" = ${item.ticketTypeId}
                AND "status" = 'ACTIVE'
                AND ("quantity_total" - "quantity_reserved" - "quantity_sold") >= ${item.quantity}
            `;

        if (Number(affectedRows) !== 1) {
          throw new AppException(
            ErrorCode.SOLD_OUT,
            'Insufficient ticket inventory available',
            HttpStatus.CONFLICT,
          );
        }
      }

      const booking = await tx.booking.create({
        data: {
          bookingReference,
          attendeeId: user.id,
          eventId: event.id,
          status,
          subtotalMinor,
          feesMinor,
          totalMinor,
          currency,
          expiresAt,
          confirmedAt,
          items: {
            create: preparedItems,
          },
        },
      });

      if (isFree) {
        await this.ticketsService.issueTicketsForBookingTx(tx, booking.id);
      }

      const payload: CreateBookingResponse = {
        bookingId: booking.id,
        bookingReference: booking.bookingReference,
        status: booking.status as BookingStatus,
        currency: booking.currency,
        subtotalMinor: booking.subtotalMinor,
        feesMinor: booking.feesMinor,
        totalMinor: booking.totalMinor,
        expiresAt: booking.expiresAt ? booking.expiresAt.toISOString() : null,
        confirmedAt: booking.confirmedAt ? booking.confirmedAt.toISOString() : null,
      };

      await this.auditService.log(
        {
          actorUserId: user.id,
          action: isFree ? 'BOOKING_CONFIRMED_FREE' : 'BOOKING_RESERVED',
          entityType: 'Booking',
          entityId: booking.id,
          metadata: {
            eventId: event.id,
            totalMinor,
            currency,
            itemCount: totalQuantity,
          },
        },
        tx,
      );

      if (normalizedKey) {
        await tx.idempotencyRecord.create({
          data: {
            userId: user.id,
            operation: 'CREATE_BOOKING',
            key: normalizedKey,
            requestHash,
            statusCode: HttpStatus.CREATED,
            responseJson: payload as unknown as Prisma.InputJsonValue,
            expiresAt: new Date(now.getTime() + IDEMPOTENCY_TTL_MS),
          },
        });
      }

      return payload;
    });

    if (isFree) {
      await this.notificationsService.notifyUser({
        userId: user.id,
        type: 'BOOKING_CONFIRMED',
        title: 'Free tickets issued',
        body: `Your booking ${response.bookingReference} is confirmed. Your QR tickets are ready in My Tickets.`,
      });
    }

    return response;
  }

  async getBooking(user: AuthenticatedUser, bookingId: string) {
    await this.policyService.assertBookingOwnerOrAdmin(user, bookingId);

    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        event: {
          select: {
            id: true,
            title: true,
            slug: true,
            startsAt: true,
            endsAt: true,
            timezone: true,
            venueName: true,
            city: true,
            status: true,
            paymentChannel: true,
            paymentAccountName: true,
            paymentAccountNumber: true,
          },
        },
        items: {
          include: {
            ticketType: {
              select: { id: true, name: true, currency: true },
            },
          },
        },
        payments: {
          orderBy: { createdAt: 'desc' },
          take: 5,
          select: {
            id: true,
            provider: true,
            providerReference: true,
            amountMinor: true,
            currency: true,
            status: true,
            verifiedAt: true,
            metadataJson: true,
            createdAt: true,
          },
        },
      },
    });

    if (!booking) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Booking not found', HttpStatus.NOT_FOUND);
    }

    return {
      ...booking,
      event: {
        ...booking.event,
        paymentChannel:
          booking.event.paymentChannel ??
          (process.env.MANUAL_PAYMENT_CHANNEL || 'Commercial Bank of Ethiopia (CBE) / Telebirr'),
        paymentAccountName:
          booking.event.paymentAccountName ??
          (process.env.MANUAL_PAYMENT_ACCOUNT_NAME || 'GatePass Events'),
        paymentAccountNumber:
          booking.event.paymentAccountNumber ??
          (process.env.MANUAL_PAYMENT_ACCOUNT_NUMBER || '1000123456789'),
      },
    };
  }

  async listMyBookings(
    user: AuthenticatedUser,
    query: ListBookingsQueryDto,
  ): Promise<PaginatedResponse<unknown>> {
    const page = Math.max(1, query.page ?? DEFAULT_PAGE);
    const limit = Math.min(MAX_PAGE_LIMIT, Math.max(1, query.limit ?? DEFAULT_PAGE_LIMIT));
    const skip = (page - 1) * limit;

    const where: Prisma.BookingWhereInput = { attendeeId: user.id };

    const [items, total] = await Promise.all([
      this.prisma.booking.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: {
          event: {
            select: {
              id: true,
              title: true,
              startsAt: true,
              venueName: true,
              city: true,
              status: true,
            },
          },
          items: true,
        },
      }),
      this.prisma.booking.count({ where }),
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

  async cancelBooking(user: AuthenticatedUser, bookingId: string, dto: CancelBookingDto) {
    await this.policyService.assertBookingOwnerOrAdmin(user, bookingId);

    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        event: { select: { id: true, startsAt: true } },
        items: {
          include: {
            tickets: { select: { id: true, status: true } },
          },
        },
      },
    });

    if (!booking) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Booking not found', HttpStatus.NOT_FOUND);
    }

    const currentStatus = booking.status as BookingStatus;
    const now = new Date();
    const reason = dto.reason?.trim() ?? 'Cancelled by attendee';

    if (currentStatus === BookingStatus.PENDING_PAYMENT) {
      assertBookingTransition(currentStatus, BookingStatus.CANCELLED);

      return this.prisma.$transaction(async (tx) => {
        // Conditional transition ensures reserved inventory is released at most once.
        const updated = await tx.booking.updateMany({
          where: { id: booking.id, status: PrismaBookingStatus.PENDING_PAYMENT },
          data: {
            status: PrismaBookingStatus.CANCELLED,
            cancelledAt: now,
            cancelReason: reason,
          },
        });

        if (updated.count !== 1) {
          throw new AppException(
            ErrorCode.CONFLICT,
            'Booking state changed concurrently; please refresh',
            HttpStatus.CONFLICT,
          );
        }

        for (const item of booking.items) {
          await tx.ticketType.update({
            where: { id: item.ticketTypeId },
            data: { quantityReserved: { decrement: item.quantity } },
          });
        }

        await this.auditService.log(
          {
            actorUserId: user.id,
            action: 'BOOKING_CANCELLED_PENDING',
            entityType: 'Booking',
            entityId: booking.id,
            metadata: { reason },
          },
          tx,
        );

        return tx.booking.findUnique({ where: { id: booking.id } });
      });
    }

    if (currentStatus === BookingStatus.CONFIRMED) {
      if (booking.event.startsAt <= now) {
        throw new AppException(
          ErrorCode.CONFLICT,
          'Confirmed bookings cannot be cancelled after the event has started',
          HttpStatus.CONFLICT,
        );
      }

      const hasCheckedInTicket = booking.items.some((item) =>
        item.tickets.some((t) => t.status === TicketStatus.CHECKED_IN),
      );
      if (hasCheckedInTicket) {
        throw new AppException(
          ErrorCode.CONFLICT,
          'A booking with checked-in tickets cannot be cancelled through attendee flows',
          HttpStatus.CONFLICT,
        );
      }

      const targetStatus =
        booking.totalMinor === 0 ? BookingStatus.CANCELLED : BookingStatus.REFUND_PENDING;
      assertBookingTransition(currentStatus, targetStatus);

      return this.prisma.$transaction(async (tx) => {
        const updated = await tx.booking.updateMany({
          where: { id: booking.id, status: PrismaBookingStatus.CONFIRMED },
          data: {
            status: targetStatus as PrismaBookingStatus,
            cancelledAt: now,
            cancelReason: reason,
          },
        });

        if (updated.count !== 1) {
          throw new AppException(
            ErrorCode.CONFLICT,
            'Booking state changed concurrently; please refresh',
            HttpStatus.CONFLICT,
          );
        }

        if (booking.totalMinor === 0) {
          for (const item of booking.items) {
            await tx.ticketType.update({
              where: { id: item.ticketTypeId },
              data: { quantitySold: { decrement: item.quantity } },
            });
            await tx.ticket.updateMany({
              where: { bookingItemId: item.id, status: TicketStatus.ISSUED },
              data: { status: TicketStatus.CANCELLED, cancelledAt: now },
            });
          }
        }

        await this.auditService.log(
          {
            actorUserId: user.id,
            action:
              booking.totalMinor === 0
                ? 'BOOKING_CANCELLED_CONFIRMED_FREE'
                : 'BOOKING_REFUND_REQUESTED',
            entityType: 'Booking',
            entityId: booking.id,
            metadata: { reason, totalMinor: booking.totalMinor },
          },
          tx,
        );

        return tx.booking.findUnique({ where: { id: booking.id } });
      });
    }

    assertBookingTransition(currentStatus, BookingStatus.CANCELLED);
    return booking;
  }

  private computeRequestHash(dto: CreateBookingDto): string {
    const canonical = {
      eventId: dto.eventId,
      items: [...dto.items]
        .map((i) => ({ ticketTypeId: i.ticketTypeId, quantity: i.quantity }))
        .sort((a, b) => a.ticketTypeId.localeCompare(b.ticketTypeId)),
    };
    return createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
  }

  private generateBookingReference(): string {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const bytes = randomBytes(6);
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += alphabet[bytes[i] % alphabet.length];
    }
    return `GP-${code}`;
  }
}
