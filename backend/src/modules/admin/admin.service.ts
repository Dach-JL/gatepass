import { HttpStatus, Injectable } from '@nestjs/common';
import {
  DEFAULT_PAGE,
  DEFAULT_PAGE_LIMIT,
  ErrorCode,
  EventReportStatus,
  MAX_PAGE_LIMIT,
  PaginatedResponse,
} from '@gatepass/shared';
import {
  EventReportStatus as PrismaEventReportStatus,
  EventStatus,
  TicketTypeStatus,
  UserStatus,
} from '@prisma/client';
import type { AuthenticatedUser } from '../../common/auth/authenticated-user.interface';
import { AppException } from '../../common/errors/app.exception';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateEventReportDto } from './dto/create-event-report.dto';
import { ReviewEventReportDto } from './dto/review-event-report.dto';
import { SuspendUserDto } from './dto/suspend-user.dto';

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async reportEvent(user: AuthenticatedUser, eventId: string, dto: CreateEventReportDto) {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      select: { id: true, status: true },
    });

    if (!event) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Event not found', HttpStatus.NOT_FOUND);
    }

    return this.prisma.$transaction(async (tx) => {
      const report = await tx.eventReport.create({
        data: {
          eventId,
          reporterUserId: user.id,
          reason: dto.reason.trim(),
          status: PrismaEventReportStatus.OPEN,
        },
      });

      await this.auditService.log(
        {
          actorUserId: user.id,
          action: 'EVENT_REPORTED',
          entityType: 'EventReport',
          entityId: report.id,
          metadata: { eventId },
        },
        tx,
      );

      return report;
    });
  }

  async listEventReports(
    status?: EventReportStatus,
    page = DEFAULT_PAGE,
    limit = DEFAULT_PAGE_LIMIT,
  ): Promise<PaginatedResponse<unknown>> {
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(MAX_PAGE_LIMIT, Math.max(1, limit));
    const skip = (safePage - 1) * safeLimit;

    const where = status ? { status: status as PrismaEventReportStatus } : {};

    const [items, total] = await Promise.all([
      this.prisma.eventReport.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: safeLimit,
        include: {
          event: { select: { id: true, title: true, status: true, organizerId: true } },
          reporter: { select: { id: true, email: true, displayName: true } },
        },
      }),
      this.prisma.eventReport.count({ where }),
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

  async reviewEventReport(
    admin: AuthenticatedUser,
    reportId: string,
    dto: ReviewEventReportDto,
  ) {
    const report = await this.prisma.eventReport.findUnique({
      where: { id: reportId },
      select: { id: true, eventId: true, status: true },
    });

    if (!report) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Event report not found', HttpStatus.NOT_FOUND);
    }

    const now = new Date();
    const reviewNote = dto.reviewNote.trim();

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.eventReport.update({
        where: { id: reportId },
        data: {
          status: dto.status as PrismaEventReportStatus,
          reviewedBy: admin.id,
          reviewedAt: now,
          reviewNote,
        },
      });

      if (dto.cancelEvent) {
        await tx.event.update({
          where: { id: report.eventId },
          data: {
            status: EventStatus.CANCELLED,
            cancelledAt: now,
            cancelReason: `Moderated by administrator: ${reviewNote}`,
          },
        });

        await tx.ticketType.updateMany({
          where: { eventId: report.eventId, status: TicketTypeStatus.ACTIVE },
          data: { status: TicketTypeStatus.PAUSED },
        });
      }

      await this.auditService.log(
        {
          actorUserId: admin.id,
          action: 'EVENT_REPORT_REVIEWED',
          entityType: 'EventReport',
          entityId: reportId,
          metadata: {
            eventId: report.eventId,
            decision: dto.status,
            reviewNote,
            cancelEvent: Boolean(dto.cancelEvent),
          },
        },
        tx,
      );

      return updated;
    });
  }

  async suspendUser(admin: AuthenticatedUser, targetUserId: string, dto: SuspendUserDto) {
    if (admin.id === targetUserId) {
      throw new AppException(
        ErrorCode.CONFLICT,
        'Administrators cannot suspend their own account',
        HttpStatus.CONFLICT,
      );
    }

    const target = await this.prisma.user.findUnique({
      where: { id: targetUserId },
      select: { id: true, status: true },
    });

    if (!target) {
      throw new AppException(ErrorCode.NOT_FOUND, 'User not found', HttpStatus.NOT_FOUND);
    }

    const now = new Date();
    const reason = dto.reason.trim();

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id: targetUserId },
        data: { status: UserStatus.SUSPENDED },
        select: { id: true, email: true, displayName: true, status: true },
      });

      await tx.refreshSession.updateMany({
        where: { userId: targetUserId, revokedAt: null },
        data: { revokedAt: now },
      });

      await this.auditService.log(
        {
          actorUserId: admin.id,
          action: 'USER_SUSPENDED',
          entityType: 'User',
          entityId: targetUserId,
          metadata: { reason },
        },
        tx,
      );

      return updated;
    });
  }

  async reactivateUser(admin: AuthenticatedUser, targetUserId: string) {
    const target = await this.prisma.user.findUnique({
      where: { id: targetUserId },
      select: { id: true, status: true },
    });

    if (!target) {
      throw new AppException(ErrorCode.NOT_FOUND, 'User not found', HttpStatus.NOT_FOUND);
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id: targetUserId },
        data: { status: UserStatus.ACTIVE },
        select: { id: true, email: true, displayName: true, status: true },
      });

      await this.auditService.log(
        {
          actorUserId: admin.id,
          action: 'USER_REACTIVATED',
          entityType: 'User',
          entityId: targetUserId,
        },
        tx,
      );

      return updated;
    });
  }

  async listAuditLogs(
    page = DEFAULT_PAGE,
    limit = DEFAULT_PAGE_LIMIT,
  ): Promise<PaginatedResponse<unknown>> {
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(MAX_PAGE_LIMIT, Math.max(1, limit));
    const skip = (safePage - 1) * safeLimit;

    const [items, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        orderBy: { createdAt: 'desc' },
        skip,
        take: safeLimit,
        include: {
          actor: { select: { id: true, email: true, displayName: true } },
        },
      }),
      this.prisma.auditLog.count(),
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
