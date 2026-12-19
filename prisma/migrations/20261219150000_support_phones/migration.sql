-- Support phone numbers shown in the header: one per country, plus an international one.
ALTER TABLE "Country" ADD COLUMN "supportPhone" TEXT;
ALTER TABLE "HomeSettings" ADD COLUMN "supportPhone" TEXT;
