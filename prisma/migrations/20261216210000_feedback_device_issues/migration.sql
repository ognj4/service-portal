-- Utisci i predlozi: dve vrste umesto četiri.
-- Dosadašnje poruke (greška na sajtu, pogrešan podatak, ideja, ostalo) bile su o sajtu, pa postaju predlozi.
CREATE TYPE "FeedbackKind_new" AS ENUM ('DEVICE_ISSUE', 'SUGGESTION');
ALTER TABLE "Feedback" ALTER COLUMN "kind" TYPE "FeedbackKind_new" USING ('SUGGESTION'::"FeedbackKind_new");
ALTER TYPE "FeedbackKind" RENAME TO "FeedbackKind_old";
ALTER TYPE "FeedbackKind_new" RENAME TO "FeedbackKind";
DROP TYPE "FeedbackKind_old";

-- Uređaj na koji se prijava problema odnosi.
ALTER TABLE "Feedback" ADD COLUMN "productModelId" TEXT;

-- Slike uz prijavu problema.
CREATE TABLE "FeedbackImage" (
    "id" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "feedbackId" TEXT NOT NULL,
    "fileId" TEXT NOT NULL,

    CONSTRAINT "FeedbackImage_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "FeedbackImage_feedbackId_sortOrder_idx" ON "FeedbackImage"("feedbackId", "sortOrder");
CREATE INDEX "Feedback_kind_status_createdAt_idx" ON "Feedback"("kind", "status", "createdAt");
CREATE INDEX "Feedback_productModelId_idx" ON "Feedback"("productModelId");

ALTER TABLE "Feedback" ADD CONSTRAINT "Feedback_productModelId_fkey" FOREIGN KEY ("productModelId") REFERENCES "ProductModel"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "FeedbackImage" ADD CONSTRAINT "FeedbackImage_feedbackId_fkey" FOREIGN KEY ("feedbackId") REFERENCES "Feedback"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FeedbackImage" ADD CONSTRAINT "FeedbackImage_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "StoredFile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
