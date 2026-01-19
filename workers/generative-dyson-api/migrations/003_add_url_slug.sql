-- Add url_slug column to products table for matching with listing page images
-- Listing pages use URL slugs like DETECT_YELLOW_NICKEL while product pages have part numbers like 447038-01

ALTER TABLE products ADD COLUMN url_slug TEXT;

-- Create index for efficient joins with product_images
CREATE INDEX IF NOT EXISTS idx_products_url_slug ON products(url_slug);
