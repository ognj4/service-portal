-- Crteži su od sada samo SVG. PDF crteži prelaze u dokumente (vrsta "Exploded view"),
-- vezane za isti uređaj i reviziju, objavljeni. Crteži koji su imali samo PDF se brišu;
-- delovi ostaju u tabeli (samo više nisu vezani za crtež).

-- Vrsta "Exploded view", ako ne postoji.
INSERT INTO "DocumentType" ("id", "name", "sortOrder", "updatedAt")
SELECT 'doctype-exploded-view', 'Exploded view', 70, CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM "DocumentType" WHERE lower("name") = 'exploded view');

CREATE TEMP TABLE "_drawingPdf" AS
SELECT d."id" AS "drawingId", d."title", d."pdfFileId", d."productModelId", d."productRevisionId", d."createdAt"
FROM "Drawing" d
WHERE d."pdfFileId" IS NOT NULL;

INSERT INTO "Document" ("id", "title", "languages", "publishStatus", "createdAt", "updatedAt", "typeId")
SELECT 'drawingdoc-' || p."drawingId", p."title", ARRAY[]::TEXT[], 'PUBLISHED', p."createdAt", CURRENT_TIMESTAMP,
  (SELECT t."id" FROM "DocumentType" t WHERE lower(t."name") = 'exploded view' ORDER BY t."sortOrder" LIMIT 1)
FROM "_drawingPdf" p;

INSERT INTO "DocumentVersion" ("id", "versionLabel", "createdAt", "documentId", "fileId")
SELECT 'drawingver-' || p."drawingId", '1.0', p."createdAt", 'drawingdoc-' || p."drawingId", p."pdfFileId"
FROM "_drawingPdf" p;

INSERT INTO "DocumentLink" ("id", "createdAt", "documentId", "productModelId", "productRevisionId")
SELECT 'drawinglink-' || p."drawingId", CURRENT_TIMESTAMP, 'drawingdoc-' || p."drawingId", p."productModelId", p."productRevisionId"
FROM "_drawingPdf" p;

DROP TABLE "_drawingPdf";

DELETE FROM "Drawing" WHERE "svgFileId" IS NULL;

-- DropForeignKey
ALTER TABLE "Drawing" DROP CONSTRAINT "Drawing_pdfFileId_fkey";

-- DropForeignKey
ALTER TABLE "Drawing" DROP CONSTRAINT "Drawing_svgFileId_fkey";

-- AlterTable
ALTER TABLE "Drawing" DROP COLUMN "pdfFileId",
ALTER COLUMN "svgFileId" SET NOT NULL;

-- AddForeignKey
ALTER TABLE "Drawing" ADD CONSTRAINT "Drawing_svgFileId_fkey" FOREIGN KEY ("svgFileId") REFERENCES "StoredFile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

