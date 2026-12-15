import { HttpStatus, Injectable } from '@nestjs/common';
import { ErrorCode, Role } from '@gatepass/shared';
import { AuthenticatedUser } from '../../common/auth/authenticated-user.interface';
import { AppException } from '../../common/errors/app.exception';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class ResourcePolicyService {
  constructor(private readonly prisma: PrismaService) {}

  isAdmin(user: AuthenticatedUser): boolean {
    return user.roles.includes(Role.ADMIN);
  }

  async assertEventOwnerOrAdmin(user: AuthenticatedUser, eventId: string): Promise<void> {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      select: { id: true, organizerId: true },
    });

    if (!event) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Event not found', HttpStatus.NOT_FOUND);
    }

    if (event.organizerId !== user.id && !this.isAdmin(user)) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'You do not have permission to manage this event',
        HttpStatus.FORBIDDEN,
      );
    }
  }

  async assertStaffAssignedToEvent(user: AuthenticatedUser, eventId: string): Promise<void> {
    const assignment = await this.prisma.eventStaff.findUnique({
      where: {
        eventId_userId: {
          eventId,
          userId: user.id,
        },
      },
      select: { id: true, revokedAt: true },
    });

    if (!assignment || assignment.revokedAt !== null) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'You are not assigned as active entry staff for this event',
        HttpStatus.FORBIDDEN,
      );
    }
  }

  async assertBookingOwnerOrAdmin(user: AuthenticatedUser, bookingId: string): Promise<void> {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      select: { id: true, attendeeId: true },
    });

    if (!booking) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Booking not found', HttpStatus.NOT_FOUND);
    }

    if (booking.attendeeId !== user.id && !this.isAdmin(user)) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'You do not have permission to access this booking',
        HttpStatus.FORBIDDEN,
      );
    }
  }

  async assertTicketOwnerOrAdmin(user: AuthenticatedUser, ticketId: string): Promise<void> {
    const ticket = await this.prisma.ticket.findUnique({
      where: { id: ticketId },
      select: { id: true, attendeeId: true },
    });

    if (!ticket) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Ticket not found', HttpStatus.NOT_FOUND);
    }

    if (ticket.attendeeId !== user.id && !this.isAdmin(user)) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'You do not have permission to access this ticket',
        HttpStatus.FORBIDDEN,
      );
    }
  }
}
