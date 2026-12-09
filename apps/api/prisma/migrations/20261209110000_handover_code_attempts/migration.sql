-- Cap incorrect pickup/delivery handover-code attempts per shipment
ALTER TABLE "Shipment" ADD COLUMN "otpFailedAttempts" INTEGER NOT NULL DEFAULT 0;
