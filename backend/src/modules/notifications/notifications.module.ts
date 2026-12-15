import { Global, Module } from '@nestjs/common';
import {
  MockNotificationAdapter,
  NOTIFICATION_DELIVERY_ADAPTER,
} from './notification-delivery.adapter';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';

@Global()
@Module({
  controllers: [NotificationsController],
  providers: [
    NotificationsService,
    {
      provide: NOTIFICATION_DELIVERY_ADAPTER,
      useClass: MockNotificationAdapter,
    },
  ],
  exports: [NotificationsService],
})
export class NotificationsModule {}
