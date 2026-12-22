-- Which device categories each collection (skin type) is offered on.
ALTER TABLE "DesignCategory" ADD COLUMN "deviceSlugs" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- From the client's "Device Skins Category" sheet.
UPDATE "DesignCategory" SET "deviceSlugs" = ARRAY['phone','laptop']
  WHERE "slug" = 'embossed';
UPDATE "DesignCategory" SET "deviceSlugs" = ARRAY['phone','laptop','tablet','charger','wireless-earbuds','gaming-consoles']
  WHERE "slug" = 'printed-designs';
UPDATE "DesignCategory" SET "deviceSlugs" = ARRAY['camera','lens','gimbal','phone','laptop','tablet','charger','wireless-earbuds','gaming-consoles','drone']
  WHERE "slug" = 'design-patterns';
UPDATE "DesignCategory" SET "deviceSlugs" = ARRAY['camera','lens','gimbal','phone','laptop','tablet','charger','wireless-earbuds','gaming-consoles','drone']
  WHERE "slug" = 'solid-pattern';
UPDATE "DesignCategory" SET "deviceSlugs" = ARRAY['camera','lens','gimbal','phone']
  WHERE "slug" = 'texture';
