import { HttpStatus, Injectable } from '@nestjs/common';
import { ErrorCode } from '@gatepass/shared';
import { EventStatus, TicketTypeStatus } from '@prisma/client';
import type { AuthenticatedUser } from '../../common/auth/authenticated-user.interface';
import { AppException } from '../../common/errors/app.exception';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ResourcePolicyService } from '../roles/resource-policy.service';
import { CreateTicketTypeDto } from './dto/create-ticket-type.dto';
import { UpdateTicketTypeDto } from './dto/update-ticket-type.dto';

@Injectable()
export class TicketTypesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policyService: ResourcePolicyService,
    private readonly auditService: AuditService,
  ) {}

  async create(user: AuthenticatedUser, eventId: string, dto: CreateTicketTypeDto) {
    await this.policyService.assertEventOwnerOrAdmin(user, eventId);

    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      include: {
        ticketTypes: {
          select: { quantityTotal: true },
        },
      },
    });

    if (!event) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Event not found', HttpStatus.NOT_FOUND);
    }

    if (event.status === EventStatus.CANCELLED || event.status === EventStatus.COMPLETED) {
      throw new AppException(
        ErrorCode.CONFLICT,
        `Cannot add ticket types to an event in ${event.status} state`,
        HttpStatus.CONFLICT,
      );
    }

    const salesStartAt = dto.salesStartAt ? new Date(dto.salesStartAt) : null;
    const salesEndAt = dto.salesEndAt ? new Date(dto.salesEndAt) : null;
    this.assertValidSalesWindow(salesStartAt, salesEndAt);

    const existingAllocated = event.ticketTypes.reduce((sum, tt) => sum + tt.quantityTotal, 0);
    if (existingAllocated + dto.quantityTotal > event.capacity) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        `Total allocated ticket inventory (${existingAllocated + dto.quantityTotal}) exceeds event capacity (${event.capacity})`,
        HttpStatus.BAD_REQUEST,
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const created = await tx.ticketType.create({
        data: {
          eventId,
          name: dto.name.trim(),
          description: dto.description?.trim() ?? null,
          priceMinor: dto.priceMinor,
          currency: dto.currency.toUpperCase(),
          quantityTotal: dto.quantityTotal,
          salesStartAt,
          salesEndAt,
          status: (dto.status as TicketTypeStatus | undefined) ?? TicketTypeStatus.ACTIVE,
        },
      });

      await this.auditService.log(
        {
          actorUserId: user.id,
          action: 'TICKET_TYPE_CREATED',
          entityType: 'TicketType',
          entityId: created.id,
          metadata: { eventId, priceMinor: created.priceMinor, quantityTotal: created.quantityTotal },
        },
        tx,
      );

      return created;
    });
  }

  async update(user: AuthenticatedUser, ticketTypeId: string, dto: UpdateTicketTypeDto) {
    const existing = await this.prisma.ticketType.findUnique({
      where: { id: ticketTypeId },
      include: {
        event: {
          include: {
            ticketTypes: {
              select: { id: true, quantityTotal: true },
            },
          },
        },
      },
    });

    if (!existing) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Ticket type not found', HttpStatus.NOT_FOUND);
    }

    await this.policyService.assertEventOwnerOrAdmin(user, existing.eventId);

    if (
      existing.event.status === EventStatus.CANCELLED ||
      existing.event.status === EventStatus.COMPLETED
    ) {
      throw new AppException(
        ErrorCode.CONFLICT,
        `Cannot update ticket types for an event in ${existing.event.status} state`,
        HttpStatus.CONFLICT,
      );
    }

    const nextSalesStart =
      dto.salesStartAt !== undefined ? new Date(dto.salesStartAt) : existing.salesStartAt;
    const nextSalesEnd =
      dto.salesEndAt !== undefined ? new Date(dto.salesEndAt) : existing.salesEndAt;
    this.assertValidSalesWindow(nextSalesStart, nextSalesEnd);

    const committed = existing.quantityReserved + existing.quantitySold;

    if (dto.quantityTotal !== undefined) {
      if (dto.quantityTotal < committed) {
        throw new AppException(
          ErrorCode.VALIDATION_ERROR,
          `quantityTotal (${dto.quantityTotal}) cannot be less than already reserved + sold (${committed})`,
          HttpStatus.BAD_REQUEST,
        );
      }

      const otherAllocated = existing.event.ticketTypes
        .filter((tt) => tt.id !== existing.id)
        .reduce((sum, tt) => sum + tt.quantityTotal, 0);

      if (otherAllocated + dto.quantityTotal > existing.event.capacity) {
        throw new AppException(
          ErrorCode.VALIDATION_ERROR,
          `Total allocated ticket inventory (${otherAllocated + dto.quantityTotal}) exceeds event capacity (${existing.event.capacity})`,
          HttpStatus.BAD_REQUEST,
        );
      }
    }

    if (dto.currency !== undefined && committed > 0 && dto.currency !== existing.currency) {
      throw new AppException(
        ErrorCode.CONFLICT,
        'Cannot change currency after tickets have been reserved or sold',
        HttpStatus.CONFLICT,
      );
    }

    return this.prisma.ticketType.update({
      where: { id: ticketTypeId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description.trim() } : {}),
        ...(dto.priceMinor !== undefined ? { priceMinor: dto.priceMinor } : {}),
        ...(dto.currency !== undefined ? { currency: dto.currency.toUpperCase() } : {}),
        ...(dto.quantityTotal !== undefined ? { quantityTotal: dto.quantityTotal } : {}),
        ...(dto.salesStartAt !== undefined ? { salesStartAt: nextSalesStart } : {}),
        ...(dto.salesEndAt !== undefined ? { salesEndAt: nextSalesEnd } : {}),
        ...(dto.status !== undefined ? { status: dto.status as TicketTypeStatus } : {}),
      },
    });
  }

  private assertValidSalesWindow(salesStartAt: Date | null, salesEndAt: Date | null): void {
    if (salesStartAt && Number.isNaN(salesStartAt.getTime())) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        'Invalid salesStartAt timestamp',
        HttpStatus.BAD_REQUEST,
      );
    }
    if (salesEndAt && Number.isNaN(salesEndAt.getTime())) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        'Invalid salesEndAt timestamp',
        HttpStatus.BAD_REQUEST,
      );
    }
    if (salesStartAt && salesEndAt && salesEndAt <= salesStartAt) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        'salesEndAt must be after salesStartAt',
        HttpStatus.BAD_REQUEST,
      );
    }
  }
}
