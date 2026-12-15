import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ErrorCode } from '@gatepass/shared';
import { Prisma, TicketStatus } from '@prisma/client';
import { createHash, createHmac, randomBytes } from 'crypto';
import type { AuthenticatedUser } from '../../common/auth/authenticated-user.interface';
import { AppException } from '../../common/errors/app.exception';
import { PrismaService } from '../../prisma/prisma.service';
import { ResourcePolicyService } from '../roles/resource-policy.service';

@Injectable()
export class TicketsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly policyService: ResourcePolicyService,
  ) {}

  /**
   * Derives a 256-bit opaque, PII-free QR credential for a ticket using server-side HMAC.
   * Only the one-way SHA-256 hash of this credential is stored in PostgreSQL.
   */
  deriveOpaqueCredential(publicReference: string, eventId: string): string {
    const secret = this.configService.getOrThrow<string>('TICKET_CREDENTIAL_SECRET');
    return createHmac('sha256', secret)
      .update(`gatepass-ticket:v1:${eventId}:${publicReference}`)
      .digest('base64url');
  }

  hashCredential(rawCredential: string): string {
    return createHash('sha256').update(rawCredential).digest('hex');
  }

  /**
   * Idempotently issues one Ticket per purchased unit inside an existing database transaction.
   * Safe against duplicate confirmation calls: skips booking items whose tickets already exist.
   */
  async issueTicketsForBookingTx(tx: Prisma.TransactionClient, bookingId: string) {
    const booking = await tx.booking.findUnique({
      where: { id: bookingId },
      include: {
        items: {
          include: {
            tickets: { select: { id: true } },
          },
        },
      },
    });

    if (!booking) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Booking not found', HttpStatus.NOT_FOUND);
    }

    const createdTicketIds: string[] = [];

    for (const item of booking.items) {
      const remainingToIssue = item.quantity - item.tickets.length;
      for (let i = 0; i < remainingToIssue; i++) {
        const publicReference = this.generatePublicReference();
        const rawCredential = this.deriveOpaqueCredential(publicReference, booking.eventId);
        const credentialHash = this.hashCredential(rawCredential);

        const ticket = await tx.ticket.create({
          data: {
            bookingItemId: item.id,
            eventId: booking.eventId,
            ticketTypeId: item.ticketTypeId,
            attendeeId: booking.attendeeId,
            publicReference,
            credentialHash,
            status: TicketStatus.ISSUED,
          },
          select: { id: true },
        });

        createdTicketIds.push(ticket.id);
      }
    }

    return createdTicketIds;
  }

  async listMyTickets(user: AuthenticatedUser) {
    return this.prisma.ticket.findMany({
      where: { attendeeId: user.id },
      orderBy: { issuedAt: 'desc' },
      select: {
        id: true,
        publicReference: true,
        status: true,
        issuedAt: true,
        checkedInAt: true,
        cancelledAt: true,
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
          },
        },
        ticketType: {
          select: {
            id: true,
            name: true,
            priceMinor: true,
            currency: true,
          },
        },
      },
    });
  }

  async getTicketDetail(user: AuthenticatedUser, ticketId: string) {
    await this.policyService.assertTicketOwnerOrAdmin(user, ticketId);

    const ticket = await this.prisma.ticket.findUnique({
      where: { id: ticketId },
      select: {
        id: true,
        eventId: true,
        publicReference: true,
        status: true,
        issuedAt: true,
        checkedInAt: true,
        cancelledAt: true,
        event: {
          select: {
            id: true,
            title: true,
            slug: true,
            venueName: true,
            address: true,
            city: true,
            startsAt: true,
            endsAt: true,
            timezone: true,
            status: true,
          },
        },
        ticketType: {
          select: {
            id: true,
            name: true,
            priceMinor: true,
            currency: true,
          },
        },
      },
    });

    if (!ticket) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Ticket not found', HttpStatus.NOT_FOUND);
    }

    // Only expose active opaque QR credential when ticket is in ISSUED state (never when cancelled/used/refunded).
    const qrCredential =
      ticket.status === TicketStatus.ISSUED
        ? this.deriveOpaqueCredential(ticket.publicReference, ticket.eventId)
        : null;

    return {
      ...ticket,
      qrCredential,
    };
  }

  private generatePublicReference(): string {
    const hex = randomBytes(5).toString('hex').toUpperCase();
    return `TKT-${hex}`;
  }
}
