-- Stalna pozadina početne strane (jedan red, id "home").
CREATE TABLE "HomeSettings" (
    "id" TEXT NOT NULL DEFAULT 'home',
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "heroImageFileId" TEXT,

    CONSTRAINT "HomeSettings_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "HomeSettings" ADD CONSTRAINT "HomeSettings_heroImageFileId_fkey" FOREIGN KEY ("heroImageFileId") REFERENCES "StoredFile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Dosadašnja pozadina je bila slika prvog aktivnog slajda: ona postaje stalna pozadina.
INSERT INTO "HomeSettings" ("id", "updatedAt", "heroImageFileId")
SELECT 'home', CURRENT_TIMESTAMP, (
    SELECT "imageFileId" FROM "HomeSlide"
    WHERE "status" = 'ACTIVE' AND "imageFileId" IS NOT NULL
    ORDER BY "sortOrder" ASC, "createdAt" DESC
    LIMIT 1
);

-- Dodatne slike novosti (galerija na stranici novosti).
CREATE TABLE "HomeSlideImage" (
    "id" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "homeSlideId" TEXT NOT NULL,
    "fileId" TEXT NOT NULL,

    CONSTRAINT "HomeSlideImage_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "HomeSlideImage_homeSlideId_sortOrder_idx" ON "HomeSlideImage"("homeSlideId", "sortOrder");

ALTER TABLE "HomeSlideImage" ADD CONSTRAINT "HomeSlideImage_homeSlideId_fkey" FOREIGN KEY ("homeSlideId") REFERENCES "HomeSlide"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "HomeSlideImage" ADD CONSTRAINT "HomeSlideImage_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "StoredFile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Blog lista novosti ide po datumu.
CREATE INDEX "HomeSlide_status_createdAt_idx" ON "HomeSlide"("status", "createdAt");
