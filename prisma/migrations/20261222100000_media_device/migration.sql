-- A design photo can belong to one device category (the skin on a camera, on a laptop...).
ALTER TABLE "MediaAsset" ADD COLUMN "deviceSlug" TEXT;
CREATE INDEX "MediaAsset_designId_deviceSlug_idx" ON "MediaAsset"("designId", "deviceSlug");
