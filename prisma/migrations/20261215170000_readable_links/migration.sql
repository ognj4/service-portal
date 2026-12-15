-- Čitljivi linkovi: šifra artikla/dela kao deo adrese, npr. /parts/12345-filter-ulja.
ALTER TABLE "ProductModel" ADD COLUMN "slug" TEXT;
ALTER TABLE "SparePart" ADD COLUMN "slug" TEXT;

-- Postojeći zapisi: isto pravilo kao slugify() u src/lib/catalog/slug.ts.
CREATE FUNCTION portal_slug(input TEXT) RETURNS TEXT AS $$
  SELECT COALESCE(
    NULLIF(
      regexp_replace(
        left(
          regexp_replace(
            regexp_replace(
              translate(replace(lower(input), 'đ', 'dj'), 'čćšžàáâãäåèéêëìíîïòóôõöùúûüýÿñç', 'ccszaaaaaaeeeeiiiiooooouuuuyync'),
              '[^a-z0-9]+', '-', 'g'),
            '^-+|-+$', '', 'g'),
          80),
        '-+$', ''),
      ''),
    'item')
$$ LANGUAGE SQL IMMUTABLE;

-- Ista šifra posle pretvaranja (npr. "AB 1" i "AB-1"): drugi dobija -2, treći -3...
WITH base AS (
  SELECT id, portal_slug("articleNumber") AS b,
         row_number() OVER (PARTITION BY portal_slug("articleNumber") ORDER BY "createdAt", id) AS n
  FROM "ProductModel"
)
UPDATE "ProductModel" p SET "slug" = CASE WHEN base.n = 1 THEN base.b ELSE base.b || '-' || base.n END
FROM base WHERE base.id = p.id;

WITH base AS (
  SELECT id, portal_slug("partNumber") AS b,
         row_number() OVER (PARTITION BY portal_slug("partNumber") ORDER BY "createdAt", id) AS n
  FROM "SparePart"
)
UPDATE "SparePart" p SET "slug" = CASE WHEN base.n = 1 THEN base.b ELSE base.b || '-' || base.n END
FROM base WHERE base.id = p.id;

-- Retko: dodati broj se poklopi sa tuđom šifrom (npr. "ab-2"). Tada ide ID zapisa.
UPDATE "ProductModel" p SET "slug" = p."slug" || '-' || p.id
WHERE EXISTS (SELECT 1 FROM "ProductModel" o WHERE o."slug" = p."slug" AND o.id < p.id);
UPDATE "SparePart" p SET "slug" = p."slug" || '-' || p.id
WHERE EXISTS (SELECT 1 FROM "SparePart" o WHERE o."slug" = p."slug" AND o.id < p.id);

DROP FUNCTION portal_slug(TEXT);

ALTER TABLE "ProductModel" ALTER COLUMN "slug" SET NOT NULL;
ALTER TABLE "SparePart" ALTER COLUMN "slug" SET NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "ProductModel_slug_key" ON "ProductModel"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "SparePart_slug_key" ON "SparePart"("slug");
