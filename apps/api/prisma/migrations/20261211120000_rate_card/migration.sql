-- CreateTable
CREATE TABLE "RateCard" (
    "id" TEXT NOT NULL,
    "countryId" TEXT,
    "vehicleCategoryId" TEXT,
    "currency" TEXT NOT NULL,
    "baseFareMinor" INTEGER NOT NULL,
    "perKmMinor" INTEGER NOT NULL,
    "perExtraKgMinor" INTEGER NOT NULL,
    "freeWeightKg" DOUBLE PRECISION NOT NULL DEFAULT 1000,
    "minimumFareMinor" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RateCard_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "RateCard_nonnegative" CHECK ("baseFareMinor" >= 0 AND "perKmMinor" >= 0 AND "perExtraKgMinor" >= 0 AND "minimumFareMinor" >= 0 AND "freeWeightKg" >= 0)
);

-- CreateIndex
CREATE INDEX "RateCard_isActive_countryId_vehicleCategoryId_idx" ON "RateCard"("isActive", "countryId", "vehicleCategoryId");

-- AddForeignKey
ALTER TABLE "RateCard" ADD CONSTRAINT "RateCard_countryId_fkey" FOREIGN KEY ("countryId") REFERENCES "CountryConfig"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RateCard" ADD CONSTRAINT "RateCard_vehicleCategoryId_fkey" FOREIGN KEY ("vehicleCategoryId") REFERENCES "VehicleCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Preserve the previous behaviour for existing deployments: one default card per active country, from the
-- constants that used to be hard-coded in the pricing service (2000 base, 150/km, 10/kg over 1000 kg).
INSERT INTO "RateCard" ("id","countryId","currency","baseFareMinor","perKmMinor","perExtraKgMinor","freeWeightKg","minimumFareMinor","updatedAt")
SELECT gen_random_uuid()::text, c."id", c."currencyCode", 200000, 15000, 1000, 1000, 0, CURRENT_TIMESTAMP
FROM "CountryConfig" c WHERE c."isActive" = true;
