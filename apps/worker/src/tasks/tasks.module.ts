import { Module } from '@nestjs/common';
import { QuoteExpiryTask } from './quote-expiry.task.js';
import { OfferTimeoutTask } from './offer-timeout.task.js';
import { SessionCleanupTask } from './session-cleanup.task.js';

@Module({
  providers: [QuoteExpiryTask, OfferTimeoutTask, SessionCleanupTask],
  exports: [QuoteExpiryTask, OfferTimeoutTask, SessionCleanupTask],
})
export class TasksModule {}
