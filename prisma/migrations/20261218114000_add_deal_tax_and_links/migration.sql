-- AlterTable
ALTER TABLE "CompanyAccessConfig" ADD COLUMN "taxConfig" JSONB;

-- AlterTable
ALTER TABLE "Deal"
ADD COLUMN "propertyId" TEXT,
ADD COLUMN "agentId" TEXT,
ADD COLUMN "agentSplitPct" DECIMAL(5,2),
ADD COLUMN "agentSplitAmount" DECIMAL(14,2),
ADD COLUMN "gstRatePct" DECIMAL(5,2),
ADD COLUMN "gstAmount" DECIMAL(14,2),
ADD COLUMN "tdsRatePct" DECIMAL(5,2),
ADD COLUMN "tdsAmount" DECIMAL(14,2),
ADD COLUMN "netPayableAmount" DECIMAL(14,2),
ADD COLUMN "invoicedAt" TIMESTAMP(3),
ADD COLUMN "receivedAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "Deal_companyId_agentId_idx" ON "Deal"("companyId", "agentId");

-- CreateIndex
CREATE INDEX "Deal_companyId_propertyId_idx" ON "Deal"("companyId", "propertyId");

-- AddForeignKey
ALTER TABLE "Deal" ADD CONSTRAINT "Deal_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Deal" ADD CONSTRAINT "Deal_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
