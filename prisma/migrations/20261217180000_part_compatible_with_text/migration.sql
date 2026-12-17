-- Kompatibilnost dela je slobodan tekst ("Compatible with"), da se mogu upisati i mašine koje nisu u portalu.
ALTER TABLE "SparePart" ADD COLUMN "compatibleWith" TEXT;

-- Postojeće veze sa uređajima se prepisuju u tekst: "Naziv (kataloški broj)", odvojeno sa "; ".
UPDATE "SparePart" AS sp
SET "compatibleWith" = c.list
FROM (
  SELECT pc."partId", string_agg(pm."name" || ' (' || pm."articleNumber" || ')', '; ' ORDER BY pm."name", pm."articleNumber") AS list
  FROM "PartCompatibility" pc
  JOIN "ProductModel" pm ON pm."id" = pc."productModelId"
  GROUP BY pc."partId"
) AS c
WHERE sp."id" = c."partId";

DROP TABLE "PartCompatibility";
