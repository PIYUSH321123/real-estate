-- CreateTable
CREATE TABLE "AiVoiceSettings" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "greetingScript" TEXT NOT NULL,
    "objectionNotes" TEXT NOT NULL,
    "qualifyBhk" BOOLEAN NOT NULL DEFAULT true,
    "qualifyBudget" BOOLEAN NOT NULL DEFAULT true,
    "qualifyPurpose" BOOLEAN NOT NULL DEFAULT true,
    "qualifyTimeline" BOOLEAN NOT NULL DEFAULT true,
    "qualifyFinancing" BOOLEAN NOT NULL DEFAULT true,
    "qualifySiteVisit" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AiVoiceSettings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AiVoiceSettings_companyId_key" ON "AiVoiceSettings"("companyId");

-- CreateIndex
CREATE INDEX "AiVoiceSettings_companyId_idx" ON "AiVoiceSettings"("companyId");

-- AddForeignKey
ALTER TABLE "AiVoiceSettings" ADD CONSTRAINT "AiVoiceSettings_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
