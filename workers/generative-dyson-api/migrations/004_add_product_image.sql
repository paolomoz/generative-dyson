-- Add product_image column to products table
-- This stores the primary carousel image URL directly on the product for fast access

ALTER TABLE products ADD COLUMN product_image TEXT;

-- Create index for queries that filter on products with images
CREATE INDEX IF NOT EXISTS idx_products_product_image ON products(product_image);
