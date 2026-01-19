-- Migration: Remove foreign key constraint from product_images
-- Reason: Image SKUs are variant/color slugs from URLs, not product SKUs
-- The listing scraper extracts color variants like 'SUBMARINE_BLACK_COPPER'
-- while product scraper extracts SKUs like '447033-01' or 'V16_PISTON_ANIMAL'

-- SQLite doesn't support ALTER TABLE DROP FOREIGN KEY
-- Must recreate the table without the constraint

-- Step 1: Create new table without FK constraint
CREATE TABLE product_images_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sku TEXT NOT NULL,  -- No longer references products(sku)
  image_url TEXT NOT NULL,
  image_type TEXT DEFAULT 'gallery',
  alt_text TEXT,
  sort_order INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now'))
);

-- Step 2: Copy existing data (if any)
INSERT INTO product_images_new (id, sku, image_url, image_type, alt_text, sort_order, created_at)
SELECT id, sku, image_url, image_type, alt_text, sort_order, created_at
FROM product_images;

-- Step 3: Drop old table
DROP TABLE product_images;

-- Step 4: Rename new table
ALTER TABLE product_images_new RENAME TO product_images;

-- Step 5: Recreate indexes
CREATE INDEX IF NOT EXISTS idx_product_images_sku ON product_images(sku);
CREATE INDEX IF NOT EXISTS idx_product_images_type ON product_images(image_type);
