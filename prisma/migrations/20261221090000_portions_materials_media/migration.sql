-- CreateEnum
CREATE TYPE "MediaRole" AS ENUM ('MOCKUP', 'CUT_LAYOUT', 'LISTING');

-- DropIndex
DROP INDEX "Variant_productId_deviceModelId_key";

-- AlterTable
ALTER TABLE "DeviceModel" ADD COLUMN     "layoutDiagramUrl" TEXT,
ADD COLUMN     "portions" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "Variant" ADD COLUMN     "portion" TEXT NOT NULL DEFAULT '';

-- CreateTable
CREATE TABLE "Material" (
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "kind" TEXT NOT NULL DEFAULT 'material',

    CONSTRAINT "Material_pkey" PRIMARY KEY ("slug")
);

-- CreateTable
CREATE TABLE "MediaAsset" (
    "id" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "role" "MediaRole" NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "designId" TEXT,
    "deviceModelId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MediaAsset_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MediaAsset_designId_role_position_idx" ON "MediaAsset"("designId", "role", "position");

-- CreateIndex
CREATE INDEX "MediaAsset_deviceModelId_role_idx" ON "MediaAsset"("deviceModelId", "role");

-- CreateIndex
CREATE UNIQUE INDEX "Variant_productId_deviceModelId_portion_key" ON "Variant"("productId", "deviceModelId", "portion");

-- AddForeignKey
ALTER TABLE "MediaAsset" ADD CONSTRAINT "MediaAsset_designId_fkey" FOREIGN KEY ("designId") REFERENCES "Design"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MediaAsset" ADD CONSTRAINT "MediaAsset_deviceModelId_fkey" FOREIGN KEY ("deviceModelId") REFERENCES "DeviceModel"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Seed the materials that were a hard-coded list in catalog-shared.ts.
INSERT INTO "Material" ("slug", "name", "position", "kind") VALUES
  ('printed-skin', 'Printed Skin', 0, 'material'),
  ('variable-lamination', 'Variable Lamination', 1, 'material'),
  ('korean-skin', 'Korean Skin', 2, 'material'),
  ('imported-skin', 'Imported Skin', 3, 'material'),
  ('3m-skin', '3M Skin', 4, 'material'),
  ('full-wrap', 'Full Wrap', 5, 'coverage'),
  ('back-with-sides', 'Back With Sides', 6, 'coverage'),
  ('back-only', 'Back Only', 7, 'coverage')
ON CONFLICT ("slug") DO NOTHING;
