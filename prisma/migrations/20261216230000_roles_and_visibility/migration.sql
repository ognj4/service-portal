-- Nove uloge: Zaposleni (vidi interni sadržaj) i Serviser (vidi i piše interni sadržaj).
ALTER TYPE "Role" ADD VALUE 'EMPLOYEE' BEFORE 'ADMIN';
ALTER TYPE "Role" ADD VALUE 'TECHNICIAN' BEFORE 'ADMIN';

-- Vidljivost dokumenata i servisnih informacija: javno ili samo interno.
CREATE TYPE "Visibility" AS ENUM ('PUBLIC', 'INTERNAL');

-- Postojeći dokumenti (uputstva) ostaju javni.
ALTER TABLE "Document" ADD COLUMN "visibility" "Visibility" NOT NULL DEFAULT 'PUBLIC';

-- Postojeće servisne informacije i bilteni postaju interni: korisnici ne smeju da vide biltene
-- ni poznate probleme, osim onih koje admin posebno označi kao javne.
ALTER TABLE "ServiceInfo" ADD COLUMN "visibility" "Visibility" NOT NULL DEFAULT 'INTERNAL';

-- Ručna obaveštenja i publika obaveštenja.
ALTER TYPE "NotificationKind" ADD VALUE 'MESSAGE';
CREATE TYPE "NotificationAudience" AS ENUM ('EVERYONE', 'STAFF', 'TECHNICIANS');
ALTER TABLE "Notification" ADD COLUMN "audience" "NotificationAudience" NOT NULL DEFAULT 'EVERYONE';

-- Obaveštenja o servisnim informacijama prate njihovu (sada internu) vidljivost.
UPDATE "Notification" SET "audience" = 'STAFF' WHERE "serviceInfoId" IS NOT NULL;

CREATE INDEX "Notification_audience_createdAt_idx" ON "Notification"("audience", "createdAt");
