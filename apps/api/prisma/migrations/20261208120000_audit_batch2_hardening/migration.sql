-- Add cash reconciliation states to PaymentStatus
ALTER TYPE "PaymentStatus" ADD VALUE IF NOT EXISTS 'CASH_COLLECTED' AFTER 'CAPTURED';
ALTER TYPE "PaymentStatus" ADD VALUE IF NOT EXISTS 'RECONCILED' AFTER 'CASH_COLLECTED';
ALTER TYPE "PaymentStatus" ADD VALUE IF NOT EXISTS 'SETTLED' AFTER 'RECONCILED';

-- Add proposedSchedule to OfferVersion for counter-offer time proposals
ALTER TABLE "OfferVersion" ADD COLUMN "proposedSchedule" TIMESTAMP(3);
