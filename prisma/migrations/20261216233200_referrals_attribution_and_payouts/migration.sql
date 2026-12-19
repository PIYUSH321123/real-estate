-- AlterTable
ALTER TABLE "Lead" ADD COLUMN "referralId" TEXT;

-- AlterTable
ALTER TABLE "CompanyAccessConfig" ADD COLUMN "referralConfig" JSONB;

-- AlterTable
ALTER TABLE "Referral"
ADD COLUMN "phoneE164" TEXT,
ADD COLUMN "mobileMasked" TEXT,
ADD COLUMN "panEncrypted" TEXT,
ADD COLUMN "panMasked" TEXT,
ADD COLUMN "upiEncrypted" TEXT,
ADD COLUMN "upiMasked" TEXT,
ADD COLUMN "consentGranted" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "consentAt" TIMESTAMP(3),
ADD COLUMN "paymentReference" TEXT,
ADD COLUMN "settledAt" TIMESTAMP(3),
ADD COLUMN "settledById" TEXT;

-- CreateIndex
CREATE INDEX "Lead_companyId_referralId_idx" ON "Lead"("companyId", "referralId");

-- CreateIndex
CREATE INDEX "Referral_companyId_phoneE164_idx" ON "Referral"("companyId", "phoneE164");

-- CreateIndex
CREATE INDEX "Referral_companyId_rewardStatus_idx" ON "Referral"("companyId", "rewardStatus");

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_referralId_fkey" FOREIGN KEY ("referralId") REFERENCES "Referral"("id") ON DELETE SET NULL ON UPDATE CASCADE;
