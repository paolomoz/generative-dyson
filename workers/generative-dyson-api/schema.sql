-- Generative Dyson D1 Database Schema
-- Database: generative-dyson-db

-- Products Table
CREATE TABLE IF NOT EXISTS products (
  sku TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  subtitle TEXT,                 -- Product tagline/subtitle
  category TEXT NOT NULL,        -- 'vacuum', 'air', 'hair', 'lighting'
  subcategory TEXT,              -- 'cordless', 'robot', 'purifier', etc.
  series TEXT,                   -- 'V15', 'Gen5', 'Supersonic', etc.
  model TEXT,
  price REAL,
  original_price REAL,           -- For sale items
  price_tier TEXT,               -- 'budget', 'mid-range', 'premium', 'flagship'
  on_sale BOOLEAN DEFAULT 0,
  discount_percent INTEGER,
  description TEXT,
  short_description TEXT,        -- First 200 chars for previews
  key_benefits TEXT,             -- JSON array of key selling points
  features TEXT,                 -- JSON array
  feature_tags TEXT,             -- Searchable tags: 'pet-hair,lightweight,quiet'
  use_cases TEXT,                -- Customer use cases: 'homes-with-pets,large-homes'
  specs TEXT,                    -- JSON object
  warranty_years INTEGER DEFAULT 2,
  in_stock BOOLEAN DEFAULT 1,
  product_line TEXT DEFAULT 'consumer',  -- 'consumer', 'commercial'
  product_image TEXT,            -- Primary carousel image URL
  url TEXT,
  extracted_at TEXT,             -- When data was scraped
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
  subtitle TEXT,
  slug TEXT UNIQUE,
  category TEXT,                 -- 'troubleshooting', 'maintenance', 'setup', 'warranty', 'how-to'
  subcategory TEXT,              -- More specific: 'filter-care', 'battery', 'power', etc.
  description TEXT,              -- Summary/meta description
  solution TEXT,                 -- Full solution content
  solution_steps TEXT,           -- JSON array of step objects
  warnings TEXT,                 -- JSON array of warning messages
  symptoms TEXT,                 -- Comma-separated symptom keywords
  symptom_types TEXT,            -- Comma-separated: 'power,battery,suction'
  intent_tags TEXT,              -- Customer intent: 'fix-problem,get-started,maintain-product'
  difficulty TEXT DEFAULT 'easy', -- 'easy', 'moderate', 'advanced'
  estimated_time TEXT,           -- '5 minutes', '10-15 minutes', etc.
  requires_tools BOOLEAN DEFAULT 0,
  requires_contact BOOLEAN DEFAULT 0,
  products_related TEXT,         -- JSON array of SKUs
  inferred_product TEXT,         -- Product name inferred from content
  inferred_product_line TEXT,    -- V15, PURIFIER, etc.
  video_links TEXT,              -- JSON array of video links
  url TEXT,
  extracted_at TEXT,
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

-- ============================================
-- Scraping Infrastructure Tables
-- ============================================

-- Scraped Pages Table (track crawled URLs)
CREATE TABLE IF NOT EXISTS scraped_pages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  url TEXT UNIQUE NOT NULL,
  page_type TEXT NOT NULL,          -- 'product', 'support', 'faq', 'guide', 'accessory', 'technology'
  content_hash TEXT,                -- MD5 hash for change detection
  title TEXT,
  last_scraped_at TEXT NOT NULL,
  status TEXT DEFAULT 'success',    -- 'success', 'error', 'skipped', 'pending'
  error_message TEXT,
  retry_count INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_scraped_pages_type ON scraped_pages(page_type);
CREATE INDEX IF NOT EXISTS idx_scraped_pages_status ON scraped_pages(status);
CREATE INDEX IF NOT EXISTS idx_scraped_pages_last_scraped ON scraped_pages(last_scraped_at);

-- Scraped Content Table (raw extracted content for debugging/reprocessing)
CREATE TABLE IF NOT EXISTS scraped_content (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  scraped_page_id INTEGER NOT NULL REFERENCES scraped_pages(id) ON DELETE CASCADE,
  content_type TEXT NOT NULL,       -- 'html', 'json', 'text'
  content TEXT NOT NULL,
  extracted_at TEXT DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_scraped_content_page ON scraped_content(scraped_page_id);

-- ============================================
-- RAG Chunks Table (for Vectorize)
-- ============================================

CREATE TABLE IF NOT EXISTS rag_chunks (
  id TEXT PRIMARY KEY,           -- UUID for Vectorize reference
  content TEXT NOT NULL,         -- The text content for embedding
  chunk_type TEXT NOT NULL,      -- 'product-overview', 'support-solution', etc.
  source_type TEXT NOT NULL,     -- 'product', 'support', 'faq', 'guide'
  source_id TEXT,                -- Reference to source record (sku, article id, etc.)
  source_url TEXT,
  metadata TEXT,                 -- JSON metadata for filtering
  embedding_model TEXT,          -- Model used for embedding
  vectorize_id TEXT,             -- ID in Vectorize index
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_rag_chunks_type ON rag_chunks(chunk_type);
CREATE INDEX IF NOT EXISTS idx_rag_chunks_source ON rag_chunks(source_type, source_id);

-- Additional indexes for new fields
CREATE INDEX IF NOT EXISTS idx_products_price_tier ON products(price_tier);
CREATE INDEX IF NOT EXISTS idx_products_use_cases ON products(use_cases);
CREATE INDEX IF NOT EXISTS idx_support_symptom_types ON support_articles(symptom_types);
CREATE INDEX IF NOT EXISTS idx_support_difficulty ON support_articles(difficulty);
CREATE INDEX IF NOT EXISTS idx_support_product_line ON support_articles(inferred_product_line);
