-- CreateEnum
CREATE TYPE "ServiceInfoType" AS ENUM ('SERVICE_BULLETIN', 'TECHNICAL_BULLETIN', 'SERVICE_INFORMATION', 'TECHNICAL_NOTE', 'KNOWN_ISSUE', 'REPAIR_INSTRUCTIONS', 'TECHNICAL_MODIFICATION', 'REPLACEMENT_INSTRUCTIONS');

-- CreateTable
CREATE TABLE "ServiceInfo" (
    "id" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT,
    "type" "ServiceInfoType" NOT NULL,
    "serialApplicability" TEXT,
    "issueDate" DATE,
    "languages" TEXT[],
    "publishStatus" "PublishStatus" NOT NULL DEFAULT 'DRAFT',
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "brandId" TEXT,
    "fileId" TEXT,
    "createdById" TEXT,
    "updatedById" TEXT,

    CONSTRAINT "ServiceInfo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ServiceInfoLink" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "serviceInfoId" TEXT NOT NULL,
    "productModelId" TEXT NOT NULL,
    "productRevisionId" TEXT,

    CONSTRAINT "ServiceInfoLink_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ServiceInfo_number_key" ON "ServiceInfo"("number");

-- CreateIndex
CREATE INDEX "ServiceInfo_publishStatus_issueDate_idx" ON "ServiceInfo"("publishStatus", "issueDate");

-- CreateIndex
CREATE INDEX "ServiceInfoLink_productModelId_idx" ON "ServiceInfoLink"("productModelId");

-- CreateIndex
CREATE UNIQUE INDEX "ServiceInfoLink_serviceInfoId_productModelId_productRevisio_key" ON "ServiceInfoLink"("serviceInfoId", "productModelId", "productRevisionId");

-- AddForeignKey
ALTER TABLE "ServiceInfo" ADD CONSTRAINT "ServiceInfo_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServiceInfo" ADD CONSTRAINT "ServiceInfo_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "StoredFile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServiceInfo" ADD CONSTRAINT "ServiceInfo_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServiceInfo" ADD CONSTRAINT "ServiceInfo_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServiceInfoLink" ADD CONSTRAINT "ServiceInfoLink_serviceInfoId_fkey" FOREIGN KEY ("serviceInfoId") REFERENCES "ServiceInfo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServiceInfoLink" ADD CONSTRAINT "ServiceInfoLink_productModelId_fkey" FOREIGN KEY ("productModelId") REFERENCES "ProductModel"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServiceInfoLink" ADD CONSTRAINT "ServiceInfoLink_productRevisionId_fkey" FOREIGN KEY ("productRevisionId") REFERENCES "ProductRevision"("id") ON DELETE CASCADE ON UPDATE CASCADE;

