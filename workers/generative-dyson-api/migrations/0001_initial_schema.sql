-- Migration: 0001_initial_schema
-- Created: 2026-01-15
-- Description: Initial database schema for Generative Dyson

-- Products Table
CREATE TABLE IF NOT EXISTS products (
  sku TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  subcategory TEXT,
  series TEXT,
  model TEXT,
  price REAL,
  regular_price REAL,
  description TEXT,
  features TEXT,
  feature_tags TEXT,
  specs TEXT,
  warranty_years INTEGER DEFAULT 2,
  in_stock BOOLEAN DEFAULT 1,
  product_line TEXT DEFAULT 'consumer',
  url TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);

-- Product Specifications Table
CREATE TABLE IF NOT EXISTS product_specs (
  sku TEXT PRIMARY KEY REFERENCES products(sku) ON DELETE CASCADE,
  suction_aw INTEGER,
  runtime_minutes INTEGER,
  runtime_eco_minutes INTEGER,
  bin_capacity_liters REAL,
  weight_kg REAL,
  filtration TEXT,
  cleaner_head TEXT,
  cadr_m3h INTEGER,
  coverage_sqft INTEGER,
  hepa_grade TEXT,
  noise_db REAL,
  heat_settings INTEGER,
  speed_settings INTEGER,
  attachments_included TEXT,
  dimensions TEXT,
  cord_length_m REAL,
  color_options TEXT
);

-- Product Images Table
CREATE TABLE IF NOT EXISTS product_images (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sku TEXT NOT NULL REFERENCES products(sku) ON DELETE CASCADE,
  image_url TEXT NOT NULL,
  image_type TEXT DEFAULT 'gallery',
  alt_text TEXT,
  sort_order INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now'))
);

-- Accessories Table
CREATE TABLE IF NOT EXISTS accessories (
  sku TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT,
  price REAL,
  compatible_products TEXT,
  replacement_cycle_months INTEGER,
  description TEXT,
  image_url TEXT,
  in_stock BOOLEAN DEFAULT 1,
  created_at TEXT DEFAULT (datetime('now'))
);

-- Videos Table
CREATE TABLE IF NOT EXISTS videos (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  thumbnail_url TEXT,
  duration_seconds INTEGER,
  published_at TEXT,
  categories TEXT,
  products_mentioned TEXT,
  transcript TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

-- Cleaning Guides Table
CREATE TABLE IF NOT EXISTS cleaning_guides (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  slug TEXT UNIQUE,
  surface_type TEXT,
  difficulty TEXT DEFAULT 'easy',
  time_minutes INTEGER,
  products_recommended TEXT,
  attachments_recommended TEXT,
  steps TEXT,
  tips TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);

-- FAQs Table
CREATE TABLE IF NOT EXISTS faqs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  category TEXT,
  subcategory TEXT,
  topic_tags TEXT,
  products_related TEXT,
  sort_order INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);

-- Comparison Features Table
CREATE TABLE IF NOT EXISTS comparison_features (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category TEXT NOT NULL,
  feature_name TEXT NOT NULL,
  feature_key TEXT NOT NULL,
  feature_description TEXT,
  unit TEXT,
  sort_order INTEGER DEFAULT 0,
  is_higher_better BOOLEAN DEFAULT 1,
  UNIQUE(category, feature_key)
);

-- Support Articles Table
CREATE TABLE IF NOT EXISTS support_articles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  slug TEXT UNIQUE,
  category TEXT,
  products_related TEXT,
  symptoms TEXT,
  solution_steps TEXT,
  when_to_contact_support TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);

-- Technology Pages Table
CREATE TABLE IF NOT EXISTS technology_pages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  slug TEXT UNIQUE,
  category TEXT,
  description TEXT,
  how_it_works TEXT,
  benefits TEXT,
  products_using TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

-- Indexes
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
