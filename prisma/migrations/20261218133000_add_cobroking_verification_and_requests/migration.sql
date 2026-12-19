-- AlterTable (nullable columns only, no backfill/drops/renames)
ALTER TABLE "Company"
ADD COLUMN "verifiedAt" TIMESTAMP(3),
ADD COLUMN "verifiedById" TEXT;

-- AlterTable (nullable columns only, no backfill/drops/renames)
ALTER TABLE "CoBrokingListing"
ADD COLUMN "propertyId" TEXT,
ADD COLUMN "ownerSplitPct" DECIMAL(5,2),
ADD COLUMN "partnerSplitPct" DECIMAL(5,2),
ADD COLUMN "askingPriceRupees" DECIMAL(14,2),
ADD COLUMN "visibility" TEXT,
ADD COLUMN "validUntil" TIMESTAMP(3),
ADD COLUMN "agreementUpdatedById" TEXT,
ADD COLUMN "agreementUpdatedAt" TIMESTAMP(3),
ADD COLUMN "agreementHistory" JSONB;

-- CreateTable
CREATE TABLE "CoBrokingRequest" (
    "id" TEXT NOT NULL,
    "listingId" TEXT NOT NULL,
    "requesterCompanyId" TEXT NOT NULL,
    "ownerCompanyId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Pending',
    "message" TEXT,
    "respondedById" TEXT,
    "respondedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CoBrokingRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CoBrokingListing_companyId_propertyId_idx" ON "CoBrokingListing"("companyId", "propertyId");

-- CreateIndex
CREATE UNIQUE INDEX "CoBrokingRequest_listingId_requesterCompanyId_key" ON "CoBrokingRequest"("listingId", "requesterCompanyId");

-- CreateIndex
CREATE INDEX "CoBrokingRequest_ownerCompanyId_status_idx" ON "CoBrokingRequest"("ownerCompanyId", "status");

-- CreateIndex
CREATE INDEX "CoBrokingRequest_requesterCompanyId_status_idx" ON "CoBrokingRequest"("requesterCompanyId", "status");

-- AddForeignKey
ALTER TABLE "Company" ADD CONSTRAINT "Company_verifiedById_fkey" FOREIGN KEY ("verifiedById") REFERENCES "PlatformUser"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoBrokingListing" ADD CONSTRAINT "CoBrokingListing_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoBrokingListing" ADD CONSTRAINT "CoBrokingListing_agreementUpdatedById_fkey" FOREIGN KEY ("agreementUpdatedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoBrokingRequest" ADD CONSTRAINT "CoBrokingRequest_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "CoBrokingListing"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoBrokingRequest" ADD CONSTRAINT "CoBrokingRequest_requesterCompanyId_fkey" FOREIGN KEY ("requesterCompanyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoBrokingRequest" ADD CONSTRAINT "CoBrokingRequest_ownerCompanyId_fkey" FOREIGN KEY ("ownerCompanyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoBrokingRequest" ADD CONSTRAINT "CoBrokingRequest_respondedById_fkey" FOREIGN KEY ("respondedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
