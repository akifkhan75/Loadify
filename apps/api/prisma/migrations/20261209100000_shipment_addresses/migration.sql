-- Store the human-readable pickup/dropoff addresses clients already send (previously dropped server-side)
ALTER TABLE "Shipment" ADD COLUMN "pickupAddress" TEXT;
ALTER TABLE "Shipment" ADD COLUMN "dropoffAddress" TEXT;
