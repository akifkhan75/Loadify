import { Module } from '@nestjs/common';
import { QuoteExpiryTask } from './quote-expiry.task.js';
import { OfferTimeoutTask } from './offer-timeout.task.js';
import { SessionCleanupTask } from './session-cleanup.task.js';
import { OutboxRelayTask } from './outbox-relay.task.js';
import { LocationRetentionTask } from './location-retention.task.js';
import { RecurringShipmentsTask } from './recurring-shipments.task.js';
import { QueueModule } from '../queue/queue.module.js';

@Module({
  imports: [QueueModule],
  providers: [QuoteExpiryTask, OfferTimeoutTask, SessionCleanupTask, OutboxRelayTask, LocationRetentionTask, RecurringShipmentsTask],
  exports: [QuoteExpiryTask, OfferTimeoutTask, SessionCleanupTask, OutboxRelayTask, LocationRetentionTask, RecurringShipmentsTask],
})
export class TasksModule {}
