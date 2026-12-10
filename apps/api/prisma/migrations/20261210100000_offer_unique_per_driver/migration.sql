-- One offer per driver per shipment (counters are versions of the same offer). Earlier retries of
-- shipment confirmation could create duplicates; keep the most advanced offer per pair
-- (ACCEPTED, then COUNTERED, then PENDING, then anything else; earliest first) and drop the rest.
DELETE FROM "Offer"
WHERE id IN (
  SELECT id FROM (
    SELECT id,
           ROW_NUMBER() OVER (
             PARTITION BY "shipmentId", "driverId"
             ORDER BY CASE status
                        WHEN 'ACCEPTED' THEN 0
                        WHEN 'COUNTERED' THEN 1
                        WHEN 'PENDING' THEN 2
                        ELSE 3
                      END,
                      "createdAt",
                      id
           ) AS rn
    FROM "Offer"
  ) ranked
  WHERE rn > 1
);

-- CreateIndex
CREATE UNIQUE INDEX "Offer_shipmentId_driverId_key" ON "Offer"("shipmentId", "driverId");
