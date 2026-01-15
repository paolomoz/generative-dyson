-- Generative Dyson D1 Database Schema
-- Database: generative-dyson-db

-- Products Table
CREATE TABLE IF NOT EXISTS products (
  sku TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,        -- 'vacuum', 'air', 'hair', 'lighting'
  subcategory TEXT,              -- 'cordless', 'robot', 'purifier', etc.
  series TEXT,                   -- 'V15', 'Gen5', 'Supersonic', etc.
  model TEXT,
  price REAL,
  regular_price REAL,
  description TEXT,
  features TEXT,                 -- JSON array
  feature_tags TEXT,             -- Searchable tags: 'pet-hair,lightweight,quiet'
  specs TEXT,                    -- JSON object
  warranty_years INTEGER DEFAULT 2,
  in_stock BOOLEAN DEFAULT 1,
  product_line TEXT DEFAULT 'consumer',  -- 'consumer', 'commercial'
  url TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);

-- Product Specifications Table
CREATE TABLE IF NOT EXISTS product_specs (
  sku TEXT PRIMARY KEY REFERENCES products(sku) ON DELETE CASCADE,
  -- Vacuum specs
  suction_aw INTEGER,            -- Air watts
  runtime_minutes INTEGER,
  runtime_eco_minutes INTEGER,
  bin_capacity_liters REAL,
  weight_kg REAL,
  filtration TEXT,               -- 'Whole-machine HEPA'
  cleaner_head TEXT,             -- 'Motorbar, Fluffy, etc.'
  -- Air specs
  cadr_m3h INTEGER,
  coverage_sqft INTEGER,
  hepa_grade TEXT,
  noise_db REAL,
  -- Hair specs
  heat_settings INTEGER,
  speed_settings INTEGER,
  attachments_included TEXT,     -- JSON array
  -- Common
  dimensions TEXT,
  cord_length_m REAL,
  color_options TEXT             -- JSON array
);

-- Product Images Table
CREATE TABLE IF NOT EXISTS product_images (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sku TEXT NOT NULL REFERENCES products(sku) ON DELETE CASCADE,
  image_url TEXT NOT NULL,
  image_type TEXT DEFAULT 'gallery',  -- 'hero', 'gallery', 'lifestyle', 'detail', 'exploded'
  alt_text TEXT,
  sort_order INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now'))
);

-- Accessories Table
CREATE TABLE IF NOT EXISTS accessories (
  sku TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT,                 -- 'filter', 'attachment', 'battery', 'stand'
  price REAL,
  compatible_products TEXT,      -- JSON array of product SKUs
  replacement_cycle_months INTEGER,
  description TEXT,
  image_url TEXT,
  in_stock BOOLEAN DEFAULT 1,
  created_at TEXT DEFAULT (datetime('now'))
);

-- Videos Table
CREATE TABLE IF NOT EXISTS videos (
  id TEXT PRIMARY KEY,           -- YouTube video ID
  title TEXT NOT NULL,
  description TEXT,
  thumbnail_url TEXT,
  duration_seconds INTEGER,
  published_at TEXT,
  categories TEXT,               -- JSON: ['how-to', 'product', 'comparison', 'unboxing']
  products_mentioned TEXT,       -- JSON array of SKUs
  transcript TEXT,               -- For RAG indexing
  created_at TEXT DEFAULT (datetime('now'))
);

-- Cleaning Guides Table (like Vitamix recipes)
CREATE TABLE IF NOT EXISTS cleaning_guides (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  slug TEXT UNIQUE,
  surface_type TEXT,             -- 'carpet', 'hardwood', 'upholstery', 'mattress', 'car'
  difficulty TEXT DEFAULT 'easy', -- 'easy', 'medium', 'thorough'
  time_minutes INTEGER,
  products_recommended TEXT,     -- JSON array of SKUs
  attachments_recommended TEXT,  -- JSON array of accessory SKUs
  steps TEXT,                    -- JSON array of step objects
  tips TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);

-- FAQs Table
CREATE TABLE IF NOT EXISTS faqs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  category TEXT,                 -- 'warranty', 'troubleshooting', 'maintenance', 'purchase', 'shipping'
  subcategory TEXT,              -- More specific categorization
  topic_tags TEXT,               -- 'battery,charging,runtime'
  products_related TEXT,         -- JSON array of SKUs
  sort_order INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);

-- Comparison Features Table
CREATE TABLE IF NOT EXISTS comparison_features (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category TEXT NOT NULL,        -- 'vacuum', 'air', 'hair', 'lighting'
  feature_name TEXT NOT NULL,
  feature_key TEXT NOT NULL,     -- Column name in product_specs
  feature_description TEXT,
  unit TEXT,                     -- 'AW', 'min', 'dB', 'L', 'kg', etc.
  sort_order INTEGER DEFAULT 0,
  is_higher_better BOOLEAN DEFAULT 1,
  UNIQUE(category, feature_key)
);

-- Support Articles Table (for troubleshooting content)
CREATE TABLE IF NOT EXISTS support_articles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  slug TEXT UNIQUE,
  category TEXT,                 -- 'troubleshooting', 'maintenance', 'setup', 'warranty'
  products_related TEXT,         -- JSON array of SKUs
  symptoms TEXT,                 -- JSON array of symptoms/problems
  solution_steps TEXT,           -- JSON array of solution steps
  when_to_contact_support TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);

-- Technology Pages Table (for Dyson technology explanations)
CREATE TABLE IF NOT EXISTS technology_pages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,            -- 'Hyperdymium motor', 'Root Cyclone', 'HEPA filtration'
  slug TEXT UNIQUE,
  category TEXT,                 -- 'vacuum', 'air', 'hair', 'general'
  description TEXT,
  how_it_works TEXT,
  benefits TEXT,                 -- JSON array
  products_using TEXT,           -- JSON array of SKUs
  created_at TEXT DEFAULT (datetime('now'))
);

-- Create indexes for common queries
CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);
CREATE INDEX IF NOT EXISTS idx_products_series ON products(series);
CREATE INDEX IF NOT EXISTS idx_products_price ON products(price);
CREATE INDEX IF NOT EXISTS idx_products_feature_tags ON products(feature_tags);
CREATE INDEX IF NOT EXISTS idx_product_images_sku ON product_images(sku);
CREATE INDEX IF NOT EXISTS idx_product_images_type ON product_images(image_type);
CREATE INDEX IF NOT EXISTS idx_accessories_category ON accessories(category);
CREATE INDEX IF NOT EXISTS idx_videos_categories ON videos(categories);
CREATE INDEX IF NOT EXISTS idx_cleaning_guides_surface ON cleaning_guides(surface_type);
CREATE INDEX IF NOT EXISTS idx_faqs_category ON faqs(category);
CREATE INDEX IF NOT EXISTS idx_faqs_topic_tags ON faqs(topic_tags);
CREATE INDEX IF NOT EXISTS idx_support_articles_category ON support_articles(category);
CREATE INDEX IF NOT EXISTS idx_technology_pages_category ON technology_pages(category);
