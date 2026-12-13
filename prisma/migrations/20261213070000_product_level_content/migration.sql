-- Slike, specifikacije i rezervni delovi prelaze sa revizije na uređaj.
-- Postojeći podaci se prenose; kod duplikata (isti podatak u više revizija) ostaje onaj iz prve revizije.

-- Redosled revizija po uređaju (prva = najmanji sortOrder, pa oznaka).
CREATE TEMP TABLE "_revRank" AS
SELECT "id", "productModelId",
       ROW_NUMBER() OVER (PARTITION BY "productModelId" ORDER BY "sortOrder", "label") AS "rank"
FROM "ProductRevision";

-- ---------------------------------------------------------------------------
-- Slike
-- ---------------------------------------------------------------------------
ALTER TABLE "ProductImage" DROP CONSTRAINT "ProductImage_productRevisionId_fkey";
DROP INDEX "ProductImage_productRevisionId_idx";
ALTER TABLE "ProductImage" ADD COLUMN "productModelId" TEXT;
ALTER TABLE "ProductImage" ADD COLUMN "_rank" BIGINT;
UPDATE "ProductImage" i SET "productModelId" = r."productModelId", "_rank" = r."rank"
FROM "_revRank" r WHERE r."id" = i."productRevisionId";

-- Ista slika (isti fajl) u više revizija: ostaje jedna.
DELETE FROM "ProductImage" i USING (
  SELECT "id", ROW_NUMBER() OVER (PARTITION BY "productModelId", "fileId" ORDER BY "_rank", "sortOrder", "createdAt") AS n
  FROM "ProductImage"
) d WHERE d."id" = i."id" AND d.n > 1;

-- Tačno jedna glavna slika po uređaju: glavna iz prve revizije koja je ima.
UPDATE "ProductImage" i SET "isPrimary" = (i."id" = p."id")
FROM (
  SELECT DISTINCT ON ("productModelId") "id", "productModelId"
  FROM "ProductImage"
  ORDER BY "productModelId", "isPrimary" DESC, "_rank", "sortOrder", "createdAt"
) p WHERE p."productModelId" = i."productModelId";

-- Redosled: prvo slike prve revizije.
UPDATE "ProductImage" i SET "sortOrder" = o.n - 1
FROM (
  SELECT "id", ROW_NUMBER() OVER (PARTITION BY "productModelId" ORDER BY "_rank", "sortOrder", "createdAt") AS n
  FROM "ProductImage"
) o WHERE o."id" = i."id";

ALTER TABLE "ProductImage" DROP COLUMN "_rank";
ALTER TABLE "ProductImage" DROP COLUMN "productRevisionId";
ALTER TABLE "ProductImage" ALTER COLUMN "productModelId" SET NOT NULL;
CREATE INDEX "ProductImage_productModelId_idx" ON "ProductImage"("productModelId");
ALTER TABLE "ProductImage" ADD CONSTRAINT "ProductImage_productModelId_fkey" FOREIGN KEY ("productModelId") REFERENCES "ProductModel"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Specifikacije
-- ---------------------------------------------------------------------------
ALTER TABLE "AttributeValue" DROP CONSTRAINT "AttributeValue_productRevisionId_fkey";
DROP INDEX "AttributeValue_productRevisionId_attributeDefinitionId_key";
ALTER TABLE "AttributeValue" ADD COLUMN "productModelId" TEXT;
ALTER TABLE "AttributeValue" ADD COLUMN "_rank" BIGINT;
UPDATE "AttributeValue" v SET "productModelId" = r."productModelId", "_rank" = r."rank"
FROM "_revRank" r WHERE r."id" = v."productRevisionId";

-- Isto polje u više revizija: ostaje vrednost iz prve revizije.
DELETE FROM "AttributeValue" v USING (
  SELECT "id", ROW_NUMBER() OVER (PARTITION BY "productModelId", "attributeDefinitionId" ORDER BY "_rank") AS n
  FROM "AttributeValue"
) d WHERE d."id" = v."id" AND d.n > 1;

ALTER TABLE "AttributeValue" DROP COLUMN "_rank";
ALTER TABLE "AttributeValue" DROP COLUMN "productRevisionId";
ALTER TABLE "AttributeValue" ALTER COLUMN "productModelId" SET NOT NULL;
CREATE UNIQUE INDEX "AttributeValue_productModelId_attributeDefinitionId_key" ON "AttributeValue"("productModelId", "attributeDefinitionId");
ALTER TABLE "AttributeValue" ADD CONSTRAINT "AttributeValue_productModelId_fkey" FOREIGN KEY ("productModelId") REFERENCES "ProductModel"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Rezervni delovi: umesto sklopova i pozicija, jedna lista delova po uređaju
-- ---------------------------------------------------------------------------
CREATE TABLE "ProductPart" (
    "id" TEXT NOT NULL,
    "position" TEXT,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "notes" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "productModelId" TEXT NOT NULL,
    "partId" TEXT NOT NULL,
    "productRevisionId" TEXT,

    CONSTRAINT "ProductPart_pkey" PRIMARY KEY ("id")
);

-- Postojeće pozicije postaju redovi liste (važe za sve revizije), bez duplikata.
INSERT INTO "ProductPart" ("id", "position", "quantity", "notes", "sortOrder", "createdAt", "productModelId", "partId")
SELECT DISTINCT ON (r."productModelId", ap."partId", ap."position")
       ap."id", ap."position", ap."quantity", ap."notes", ap."sortOrder", ap."createdAt", r."productModelId", ap."partId"
FROM "AssemblyPosition" ap
JOIN "Assembly" a ON a."id" = ap."assemblyId"
JOIN "_revRank" r ON r."id" = a."productRevisionId"
ORDER BY r."productModelId", ap."partId", ap."position", r."rank";

ALTER TABLE "Assembly" DROP CONSTRAINT "Assembly_productRevisionId_fkey";
ALTER TABLE "AssemblyPosition" DROP CONSTRAINT "AssemblyPosition_assemblyId_fkey";
ALTER TABLE "AssemblyPosition" DROP CONSTRAINT "AssemblyPosition_partId_fkey";
DROP TABLE "AssemblyPosition";
DROP TABLE "Assembly";

CREATE INDEX "ProductPart_productModelId_idx" ON "ProductPart"("productModelId");
CREATE INDEX "ProductPart_partId_idx" ON "ProductPart"("partId");
ALTER TABLE "ProductPart" ADD CONSTRAINT "ProductPart_productModelId_fkey" FOREIGN KEY ("productModelId") REFERENCES "ProductModel"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProductPart" ADD CONSTRAINT "ProductPart_partId_fkey" FOREIGN KEY ("partId") REFERENCES "SparePart"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ProductPart" ADD CONSTRAINT "ProductPart_productRevisionId_fkey" FOREIGN KEY ("productRevisionId") REFERENCES "ProductRevision"("id") ON DELETE CASCADE ON UPDATE CASCADE;

DROP TABLE "_revRank";
