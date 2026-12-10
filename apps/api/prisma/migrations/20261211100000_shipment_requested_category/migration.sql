-- AlterTable
ALTER TABLE "Shipment" ADD COLUMN "requestedCategoryId" TEXT;

-- AddForeignKey
ALTER TABLE "Shipment" ADD CONSTRAINT "Shipment_requestedCategoryId_fkey" FOREIGN KEY ("requestedCategoryId") REFERENCES "VehicleCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;
