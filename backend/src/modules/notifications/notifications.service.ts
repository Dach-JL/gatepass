import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import {
  DEFAULT_PAGE,
  DEFAULT_PAGE_LIMIT,
  ErrorCode,
  MAX_PAGE_LIMIT,
  PaginatedResponse,
} from '@gatepass/shared';
import { AppException } from '../../common/errors/app.exception';
import { PrismaService } from '../../prisma/prisma.service';
import {
  NOTIFICATION_DELIVERY_ADAPTER,
  type NotificationDeliveryAdapter,
  type NotificationPayload,
} from './notification-delivery.adapter';

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(NOTIFICATION_DELIVERY_ADAPTER)
    private readonly deliveryAdapter: NotificationDeliveryAdapter,
  ) {}

  /**
   * Persists an in-app notification and attempts delivery through the configured adapter.
   * Delivery failures are caught and logged so they NEVER corrupt booking or payment state.
   */
  async notifyUser(payload: NotificationPayload): Promise<void> {
    try {
      await this.prisma.notification.create({
        data: {
          userId: payload.userId,
          type: payload.type,
          title: payload.title,
          body: payload.body,
        },
      });
    } catch (error) {
      this.logger.error(
        `Failed to persist notification for userId=${payload.userId} type=${payload.type}`,
        error instanceof Error ? error.message : String(error),
      );
      return;
    }

    try {
      await this.deliveryAdapter.deliver(payload);
    } catch (error) {
      this.logger.warn(
        `External notification delivery failed for userId=${payload.userId} type=${payload.type}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  async listForUser(
    userId: string,
    page = DEFAULT_PAGE,
    limit = DEFAULT_PAGE_LIMIT,
  ): Promise<PaginatedResponse<unknown>> {
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(MAX_PAGE_LIMIT, Math.max(1, limit));
    const skip = (safePage - 1) * safeLimit;

    const [items, total] = await Promise.all([
      this.prisma.notification.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        skip,
        take: safeLimit,
      }),
      this.prisma.notification.count({ where: { userId } }),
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

  async markAsRead(userId: string, notificationId: string) {
    const existing = await this.prisma.notification.findUnique({
      where: { id: notificationId },
      select: { id: true, userId: true },
    });

    if (!existing) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Notification not found', HttpStatus.NOT_FOUND);
    }

    if (existing.userId !== userId) {
      throw new AppException(
        ErrorCode.FORBIDDEN,
        'You do not have permission to update this notification',
        HttpStatus.FORBIDDEN,
      );
    }

    return this.prisma.notification.update({
      where: { id: notificationId },
      data: { readAt: new Date() },
    });
  }
}
