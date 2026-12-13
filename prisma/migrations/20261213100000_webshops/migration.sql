-- CreateTable
CREATE TABLE "Webshop" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "urlTemplate" TEXT NOT NULL,
    "status" "RecordStatus" NOT NULL DEFAULT 'ACTIVE',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Webshop_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PartWebshopLink" (
    "articleCode" TEXT NOT NULL,
    "url" TEXT,
    "externalId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "partId" TEXT NOT NULL,
    "webshopId" TEXT NOT NULL,

    CONSTRAINT "PartWebshopLink_pkey" PRIMARY KEY ("partId","webshopId")
);

-- CreateTable
CREATE TABLE "_CountryToWebshop" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_CountryToWebshop_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE INDEX "PartWebshopLink_webshopId_idx" ON "PartWebshopLink"("webshopId");

-- CreateIndex
CREATE INDEX "_CountryToWebshop_B_index" ON "_CountryToWebshop"("B");

-- AddForeignKey
ALTER TABLE "PartWebshopLink" ADD CONSTRAINT "PartWebshopLink_partId_fkey" FOREIGN KEY ("partId") REFERENCES "SparePart"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PartWebshopLink" ADD CONSTRAINT "PartWebshopLink_webshopId_fkey" FOREIGN KEY ("webshopId") REFERENCES "Webshop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_CountryToWebshop" ADD CONSTRAINT "_CountryToWebshop_A_fkey" FOREIGN KEY ("A") REFERENCES "Country"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_CountryToWebshop" ADD CONSTRAINT "_CountryToWebshop_B_fkey" FOREIGN KEY ("B") REFERENCES "Webshop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

