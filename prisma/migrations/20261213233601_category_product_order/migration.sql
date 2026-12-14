-- DropIndex
DROP INDEX "ProductCategoryLink_categoryId_idx";

-- AlterTable
ALTER TABLE "ProductCategoryLink" ADD COLUMN     "sortOrder" INTEGER NOT NULL DEFAULT 0;

-- CreateIndex
CREATE INDEX "ProductCategoryLink_categoryId_sortOrder_idx" ON "ProductCategoryLink"("categoryId", "sortOrder");
