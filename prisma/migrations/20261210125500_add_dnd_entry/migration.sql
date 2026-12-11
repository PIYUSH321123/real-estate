-- CreateTable
CREATE TABLE "DndEntry" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "phoneE164" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'internal',
    "reason" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "registeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DndEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DndEntry_phoneE164_idx" ON "DndEntry"("phoneE164");

-- CreateIndex
CREATE UNIQUE INDEX "DndEntry_companyId_phoneE164_key" ON "DndEntry"("companyId", "phoneE164");

-- AddForeignKey
ALTER TABLE "DndEntry" ADD CONSTRAINT "DndEntry_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
