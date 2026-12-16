-- Pun tekst slajda za stranicu novosti, sa prevodima (prazno = srpski).
ALTER TABLE "HomeSlide" ADD COLUMN "body" TEXT;
ALTER TABLE "HomeSlide" ADD COLUMN "bodyEn" TEXT;
ALTER TABLE "HomeSlide" ADD COLUMN "bodySl" TEXT;
