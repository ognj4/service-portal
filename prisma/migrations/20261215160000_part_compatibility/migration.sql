-- CreateTable
CREATE TABLE "PartCompatibility" (
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "partId" TEXT NOT NULL,
    "productModelId" TEXT NOT NULL,

    CONSTRAINT "PartCompatibility_pkey" PRIMARY KEY ("partId","productModelId")
);

-- CreateIndex
CREATE INDEX "PartCompatibility_productModelId_idx" ON "PartCompatibility"("productModelId");

-- AddForeignKey
ALTER TABLE "PartCompatibility" ADD CONSTRAINT "PartCompatibility_partId_fkey" FOREIGN KEY ("partId") REFERENCES "SparePart"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PartCompatibility" ADD CONSTRAINT "PartCompatibility_productModelId_fkey" FOREIGN KEY ("productModelId") REFERENCES "ProductModel"("id") ON DELETE CASCADE ON UPDATE CASCADE;
