-- Recurring templates evaluate their cron in an explicit IANA zone. Existing rows take the active country's zone
-- (UTC if none is configured) so their meaning does not change.
ALTER TABLE "RecurringTemplate" ADD COLUMN "timezone" TEXT;
UPDATE "RecurringTemplate" SET "timezone" = COALESCE((SELECT "timezone" FROM "CountryConfig" WHERE "isActive" = true LIMIT 1), 'UTC');
ALTER TABLE "RecurringTemplate" ALTER COLUMN "timezone" SET NOT NULL;
ALTER TABLE "RecurringTemplate" ADD COLUMN "lastRunAt" TIMESTAMP(3);

CREATE INDEX "RecurringTemplate_isActive_nextRunAt_idx" ON "RecurringTemplate"("isActive", "nextRunAt");

CREATE TABLE "RecurringRun" (
    "id" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "scheduledFor" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL,
    "reason" TEXT,
    "shipmentId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RecurringRun_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "RecurringRun_templateId_scheduledFor_key" ON "RecurringRun"("templateId", "scheduledFor");

ALTER TABLE "RecurringRun" ADD CONSTRAINT "RecurringRun_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "RecurringTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE;
