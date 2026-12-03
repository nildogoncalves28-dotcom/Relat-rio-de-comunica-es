-- CreateEnum
CREATE TYPE "Role" AS ENUM ('ADMIN', 'ANALYST', 'VIEWER');
CREATE TYPE "ValidationStatus" AS ENUM ('COMPLETE', 'INCOMPLETE');
CREATE TYPE "ImportStatus" AS ENUM ('PENDING', 'COMPLETED', 'FAILED', 'CANCELLED');
CREATE TYPE "Severity" AS ENUM ('ERROR', 'WARNING');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'VIEWER',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CommunicationRecord" (
    "id" TEXT NOT NULL,
    "sentDate" DATE NOT NULL,
    "flightDate" DATE,
    "flightNo" TEXT,
    "route" TEXT,
    "time" TEXT,
    "reason" TEXT NOT NULL,
    "reasonRaw" TEXT,
    "qtySms" INTEGER NOT NULL DEFAULT 0,
    "qtyEmail" INTEGER NOT NULL DEFAULT 0,
    "qtyIvr" INTEGER NOT NULL DEFAULT 0,
    "qtyWhatsapp" INTEGER NOT NULL DEFAULT 0,
    "qtyOutbound" INTEGER NOT NULL DEFAULT 0,
    "handlerSmsEmail" TEXT,
    "handlerIvr" TEXT,
    "handlerWhatsapp" TEXT,
    "validator" TEXT,
    "externalId" TEXT,
    "dedupKey" TEXT NOT NULL,
    "validationStatus" "ValidationStatus" NOT NULL DEFAULT 'COMPLETE',
    "missingFields" TEXT[],
    "sourceRow" INTEGER,
    "importBatchId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CommunicationRecord_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "CommunicationRecord_qty_nonneg" CHECK ("qtySms" >= 0 AND "qtyEmail" >= 0 AND "qtyIvr" >= 0 AND "qtyWhatsapp" >= 0 AND "qtyOutbound" >= 0)
);

CREATE TABLE "ImportBatch" (
    "id" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "sheetName" TEXT,
    "status" "ImportStatus" NOT NULL DEFAULT 'PENDING',
    "userId" TEXT NOT NULL,
    "totalRows" INTEGER NOT NULL DEFAULT 0,
    "validRows" INTEGER NOT NULL DEFAULT 0,
    "rejectedRows" INTEGER NOT NULL DEFAULT 0,
    "ignoredRows" INTEGER NOT NULL DEFAULT 0,
    "duplicateRows" INTEGER NOT NULL DEFAULT 0,
    "suspectedRows" INTEGER NOT NULL DEFAULT 0,
    "importedRows" INTEGER NOT NULL DEFAULT 0,
    "headerRow" INTEGER NOT NULL DEFAULT 0,
    "headerLevels" INTEGER NOT NULL DEFAULT 1,
    "mapping" JSONB NOT NULL,
    "payload" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "confirmedAt" TIMESTAMP(3),
    CONSTRAINT "ImportBatch_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ImportError" (
    "id" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "row" INTEGER NOT NULL,
    "column" TEXT,
    "field" TEXT,
    "severity" "Severity" NOT NULL,
    "message" TEXT NOT NULL,
    "rawValue" TEXT,
    CONSTRAINT "ImportError_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "HeaderConfig" (
    "id" TEXT NOT NULL,
    "field" TEXT NOT NULL,
    "alias" TEXT NOT NULL,
    CONSTRAINT "HeaderConfig_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Airport" (
    "code" TEXT NOT NULL,
    "name" TEXT,
    "country" TEXT NOT NULL,
    "region" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Airport_pkey" PRIMARY KEY ("code")
);

CREATE TABLE "RouteOverride" (
    "route" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    CONSTRAINT "RouteOverride_pkey" PRIMARY KEY ("route")
);

CREATE TABLE "AssistantAlias" (
    "alias" TEXT NOT NULL,
    "canonical" TEXT NOT NULL,
    CONSTRAINT "AssistantAlias_pkey" PRIMARY KEY ("alias")
);

CREATE TABLE "AppSetting" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    CONSTRAINT "AppSetting_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
CREATE UNIQUE INDEX "CommunicationRecord_externalId_key" ON "CommunicationRecord"("externalId");
CREATE INDEX "CommunicationRecord_sentDate_idx" ON "CommunicationRecord"("sentDate");
CREATE INDEX "CommunicationRecord_route_idx" ON "CommunicationRecord"("route");
CREATE INDEX "CommunicationRecord_reason_idx" ON "CommunicationRecord"("reason");
CREATE INDEX "CommunicationRecord_dedupKey_idx" ON "CommunicationRecord"("dedupKey");
CREATE INDEX "CommunicationRecord_importBatchId_idx" ON "CommunicationRecord"("importBatchId");
CREATE INDEX "CommunicationRecord_sentDate_reason_idx" ON "CommunicationRecord"("sentDate", "reason");
CREATE INDEX "ImportBatch_createdAt_idx" ON "ImportBatch"("createdAt");
CREATE INDEX "ImportError_batchId_row_idx" ON "ImportError"("batchId", "row");
CREATE UNIQUE INDEX "HeaderConfig_field_alias_key" ON "HeaderConfig"("field", "alias");

-- AddForeignKey
ALTER TABLE "CommunicationRecord" ADD CONSTRAINT "CommunicationRecord_importBatchId_fkey" FOREIGN KEY ("importBatchId") REFERENCES "ImportBatch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ImportBatch" ADD CONSTRAINT "ImportBatch_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ImportError" ADD CONSTRAINT "ImportError_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "ImportBatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
