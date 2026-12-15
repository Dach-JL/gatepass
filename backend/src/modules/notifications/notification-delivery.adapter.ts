import { Injectable, Logger } from '@nestjs/common';

export interface NotificationPayload {
  userId: string;
  type: string;
  title: string;
  body: string;
}

export interface NotificationDeliveryAdapter {
  deliver(payload: NotificationPayload): Promise<void>;
}

export const NOTIFICATION_DELIVERY_ADAPTER = Symbol('NOTIFICATION_DELIVERY_ADAPTER');

@Injectable()
export class MockNotificationAdapter implements NotificationDeliveryAdapter {
  private readonly logger = new Logger(MockNotificationAdapter.name);

  async deliver(payload: NotificationPayload): Promise<void> {
    // MVP mock adapter: logs non-sensitive notification metadata only.
    this.logger.log(
      `[MOCK NOTIFICATION] userId=${payload.userId} type=${payload.type} title="${payload.title}"`,
    );
  }
}
