-- CreateTable
CREATE TABLE "PartnerBankRate" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "lenderName" TEXT NOT NULL,
    "interestRatePct" DECIMAL(5,2) NOT NULL,
    "processingFeePct" DECIMAL(5,2),
    "effectiveFrom" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PartnerBankRate_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PartnerBankRate_companyId_lenderName_key" ON "PartnerBankRate"("companyId", "lenderName");

-- CreateIndex
CREATE INDEX "PartnerBankRate_companyId_isActive_idx" ON "PartnerBankRate"("companyId", "isActive");

-- AddForeignKey
ALTER TABLE "PartnerBankRate" ADD CONSTRAINT "PartnerBankRate_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
