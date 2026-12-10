import { Module } from '@nestjs/common';
import { NotificationDeliveryService } from '../push/notification-delivery.service.js';
import { NotificationQueueService } from './notification-queue.service.js';

@Module({
  providers: [NotificationQueueService, NotificationDeliveryService],
  exports: [NotificationQueueService],
})
export class QueueModule {}
