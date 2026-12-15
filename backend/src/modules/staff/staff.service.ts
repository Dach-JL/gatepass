import { HttpStatus, Injectable } from '@nestjs/common';
import { ErrorCode } from '@gatepass/shared';
import { EventStatus, Role as PrismaRole, UserStatus } from '@prisma/client';
import type { AuthenticatedUser } from '../../common/auth/authenticated-user.interface';
import { AppException } from '../../common/errors/app.exception';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ResourcePolicyService } from '../roles/resource-policy.service';
import { AssignStaffDto } from './dto/assign-staff.dto';

@Injectable()
export class StaffService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policyService: ResourcePolicyService,
    private readonly auditService: AuditService,
  ) {}

  async listEventStaff(user: AuthenticatedUser, eventId: string) {
    await this.policyService.assertEventOwnerOrAdmin(user, eventId);

    return this.prisma.eventStaff.findMany({
      where: { eventId, revokedAt: null },
      orderBy: { assignedAt: 'desc' },
      select: {
        id: true,
        eventId: true,
        userId: true,
        assignedBy: true,
        assignedAt: true,
        user: {
          select: {
            id: true,
            email: true,
            displayName: true,
            status: true,
          },
        },
      },
    });
  }

  async assignStaff(user: AuthenticatedUser, eventId: string, dto: AssignStaffDto) {
    await this.policyService.assertEventOwnerOrAdmin(user, eventId);

    if (!dto.email && !dto.userId) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        'Either email or userId must be provided',
        HttpStatus.BAD_REQUEST,
      );
    }

    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      select: { id: true, status: true },
    });

    if (!event) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Event not found', HttpStatus.NOT_FOUND);
    }

    if (event.status === EventStatus.CANCELLED || event.status === EventStatus.COMPLETED) {
      throw new AppException(
        ErrorCode.CONFLICT,
        `Cannot assign staff to an event in ${event.status} state`,
        HttpStatus.CONFLICT,
      );
    }

    const targetUser = await this.prisma.user.findUnique({
      where: dto.userId
        ? { id: dto.userId }
        : { email: dto.email!.trim().toLowerCase() },
      select: { id: true, email: true, displayName: true, status: true },
    });

    if (!targetUser) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Target user not found', HttpStatus.NOT_FOUND);
    }

    if (targetUser.status !== UserStatus.ACTIVE) {
      throw new AppException(
        ErrorCode.CONFLICT,
        'Suspended or inactive accounts cannot be assigned as event staff',
        HttpStatus.CONFLICT,
      );
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.userRole.upsert({
        where: {
          userId_role: {
            userId: targetUser.id,
            role: PrismaRole.STAFF,
          },
        },
        update: {},
        create: {
          userId: targetUser.id,
          role: PrismaRole.STAFF,
        },
      });

      const assignment = await tx.eventStaff.upsert({
        where: {
          eventId_userId: {
            eventId,
            userId: targetUser.id,
          },
        },
        update: {
          revokedAt: null,
          assignedBy: user.id,
          assignedAt: new Date(),
        },
        create: {
          eventId,
          userId: targetUser.id,
          assignedBy: user.id,
        },
        select: {
          id: true,
          eventId: true,
          userId: true,
          assignedBy: true,
          assignedAt: true,
          user: {
            select: {
              id: true,
              email: true,
              displayName: true,
            },
          },
        },
      });

      await this.auditService.log(
        {
          actorUserId: user.id,
          action: 'STAFF_ASSIGNED',
          entityType: 'EventStaff',
          entityId: assignment.id,
          metadata: { eventId, staffUserId: targetUser.id },
        },
        tx,
      );

      return assignment;
    });
  }

  async revokeStaff(user: AuthenticatedUser, eventId: string, staffUserId: string) {
    await this.policyService.assertEventOwnerOrAdmin(user, eventId);

    const assignment = await this.prisma.eventStaff.findUnique({
      where: {
        eventId_userId: {
          eventId,
          userId: staffUserId,
        },
      },
      select: { id: true, revokedAt: true },
    });

    if (!assignment || assignment.revokedAt !== null) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Active staff assignment not found for this event',
        HttpStatus.NOT_FOUND,
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const revoked = await tx.eventStaff.update({
        where: { id: assignment.id },
        data: { revokedAt: new Date() },
      });

      await this.auditService.log(
        {
          actorUserId: user.id,
          action: 'STAFF_REVOKED',
          entityType: 'EventStaff',
          entityId: assignment.id,
          metadata: { eventId, staffUserId },
        },
        tx,
      );

      return { revoked: true, eventId, userId: staffUserId, revokedAt: revoked.revokedAt };
    });
  }
}
