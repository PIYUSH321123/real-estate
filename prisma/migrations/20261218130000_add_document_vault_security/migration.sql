-- AlterTable
ALTER TABLE "DocumentRecord"
ADD COLUMN "leadId" TEXT,
ADD COLUMN "dealType" TEXT,
ADD COLUMN "storagePath" TEXT,
ADD COLUMN "mimeType" TEXT,
ADD COLUMN "fileSizeBytes" INTEGER,
ADD COLUMN "aadhaarLast4" TEXT,
ADD COLUMN "consentAcceptedAt" TIMESTAMP(3),
ADD COLUMN "rejectionReason" TEXT,
ADD COLUMN "verifiedById" TEXT,
ADD COLUMN "verifiedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "DocumentUploadToken" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "leadId" TEXT,
    "documentId" TEXT,
    "tokenHash" TEXT NOT NULL,
    "purpose" TEXT NOT NULL DEFAULT 'upload',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "maxUses" INTEGER NOT NULL DEFAULT 1,
    "useCount" INTEGER NOT NULL DEFAULT 0,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DocumentUploadToken_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DocumentRecord_companyId_leadId_idx" ON "DocumentRecord"("companyId", "leadId");

-- CreateIndex
CREATE UNIQUE INDEX "DocumentUploadToken_tokenHash_key" ON "DocumentUploadToken"("tokenHash");

-- CreateIndex
CREATE INDEX "DocumentUploadToken_tokenHash_idx" ON "DocumentUploadToken"("tokenHash");

-- CreateIndex
CREATE INDEX "DocumentUploadToken_expiresAt_idx" ON "DocumentUploadToken"("expiresAt");

-- CreateIndex
CREATE INDEX "DocumentUploadToken_companyId_documentId_idx" ON "DocumentUploadToken"("companyId", "documentId");

-- AddForeignKey
ALTER TABLE "DocumentRecord" ADD CONSTRAINT "DocumentRecord_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentRecord" ADD CONSTRAINT "DocumentRecord_verifiedById_fkey" FOREIGN KEY ("verifiedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentUploadToken" ADD CONSTRAINT "DocumentUploadToken_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentUploadToken" ADD CONSTRAINT "DocumentUploadToken_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentUploadToken" ADD CONSTRAINT "DocumentUploadToken_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "DocumentRecord"("id") ON DELETE CASCADE ON UPDATE CASCADE;
