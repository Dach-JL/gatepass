import { PrismaService } from '../../prisma/prisma.service';
import { NotificationDeliveryAdapter } from './notification-delivery.adapter';
import { NotificationsService } from './notifications.service';

describe('NotificationsService', () => {
  it('never throws or corrupts callers when external delivery fails', async () => {
    const prisma = {
      notification: {
        create: jest.fn().mockResolvedValue({ id: 'notif_1' }),
      },
    };
    const failingAdapter: NotificationDeliveryAdapter = {
      deliver: jest.fn().mockRejectedValue(new Error('SMTP timeout')),
    };

    const service = new NotificationsService(
      prisma as unknown as PrismaService,
      failingAdapter,
    );

    await expect(
      service.notifyUser({
        userId: 'user_1',
        type: 'BOOKING_CONFIRMED',
        title: 'Tickets issued',
        body: 'Your tickets are ready.',
      }),
    ).resolves.toBeUndefined();

    expect(prisma.notification.create).toHaveBeenCalledTimes(1);
    expect(failingAdapter.deliver).toHaveBeenCalledTimes(1);
  });
});
