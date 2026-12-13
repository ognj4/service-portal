-- Kategorije sada pripadaju brendu (svaki brend ima svoje stablo).
-- Postojeće kategorije ne brišemo: prebacujemo ih u arhivirani brend "Unassigned",
-- a admin ih posle premesti u pravi brend (izmena kategorije na vrhu → polje Brand).

-- DropIndex
DROP INDEX "Category_slug_key";

-- AlterTable: prvo bez NOT NULL, da postojeći redovi ne smetaju
ALTER TABLE "Category" ADD COLUMN "brandId" TEXT;

-- Privremeni brend, samo ako postoje kategorije
INSERT INTO "Brand" ("id", "name", "slug", "description", "status", "sortOrder", "createdAt", "updatedAt")
SELECT 'unassigned', 'Unassigned', 'unassigned',
       'Categories created before categories belonged to a brand. Move them to a real brand.',
       'ARCHIVED', 9999, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM "Category")
  AND NOT EXISTS (SELECT 1 FROM "Brand" WHERE "slug" = 'unassigned');

UPDATE "Category"
SET "brandId" = (SELECT "id" FROM "Brand" WHERE "slug" = 'unassigned')
WHERE "brandId" IS NULL;

ALTER TABLE "Category" ALTER COLUMN "brandId" SET NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "Category_brandId_slug_key" ON "Category"("brandId", "slug");

-- AddForeignKey
ALTER TABLE "Category" ADD CONSTRAINT "Category_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
