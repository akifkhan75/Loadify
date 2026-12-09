-- Issue handover codes to in-progress shipments that were assigned before codes existed, so they are
-- no longer completable without the customer's code. gen_random_uuid() is a CSPRNG and is evaluated per
-- row and per expression, so every code is independent. (Reducing 32 random bits modulo 10^6 leaves a
-- bias of about 0.02%, which is immaterial for a 6-digit code behind a 5-attempt cap.)
UPDATE "Shipment"
SET
  "otpPickup" = lpad(((('x' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))::bit(32)::bigint) % 1000000)::text, 6, '0'),
  "otpDelivery" = lpad(((('x' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))::bit(32)::bigint) % 1000000)::text, 6, '0'),
  "otpFailedAttempts" = 0
WHERE "driverId" IS NOT NULL
  AND "otpPickup" IS NULL
  AND "otpDelivery" IS NULL
  AND "status" IN ('ACCEPTED', 'DISPATCHED', 'ARRIVED', 'LOADING', 'IN_TRANSIT');
