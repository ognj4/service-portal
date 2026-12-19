-- Registration no longer asks for a country, and company is optional.
-- Existing accounts keep their values.
ALTER TABLE "User" DROP CONSTRAINT "User_countryId_fkey";

ALTER TABLE "User" ALTER COLUMN "companyName" DROP NOT NULL,
ALTER COLUMN "countryId" DROP NOT NULL;

ALTER TABLE "User" ADD CONSTRAINT "User_countryId_fkey" FOREIGN KEY ("countryId") REFERENCES "Country"("id") ON DELETE SET NULL ON UPDATE CASCADE;
