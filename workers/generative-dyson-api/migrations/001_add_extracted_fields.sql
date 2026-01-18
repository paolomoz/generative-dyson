-- Migration: Add extracted data fields
-- Run with: wrangler d1 execute generative-dyson-db --remote --file=migrations/001_add_extracted_fields.sql

-- Add new columns to products table
ALTER TABLE products ADD COLUMN subtitle TEXT;
ALTER TABLE products ADD COLUMN price_tier TEXT;
ALTER TABLE products ADD COLUMN on_sale INTEGER DEFAULT 0;
ALTER TABLE products ADD COLUMN discount_percent INTEGER;
ALTER TABLE products ADD COLUMN short_description TEXT;
ALTER TABLE products ADD COLUMN key_benefits TEXT;
ALTER TABLE products ADD COLUMN use_cases TEXT;
ALTER TABLE products ADD COLUMN extracted_at TEXT;

-- Rename regular_price to original_price if it exists (skip if error)
-- ALTER TABLE products RENAME COLUMN regular_price TO original_price;

-- Add new columns to support_articles table
ALTER TABLE support_articles ADD COLUMN subtitle TEXT;
ALTER TABLE support_articles ADD COLUMN subcategory TEXT;
ALTER TABLE support_articles ADD COLUMN description TEXT;
ALTER TABLE support_articles ADD COLUMN solution TEXT;
ALTER TABLE support_articles ADD COLUMN warnings TEXT;
ALTER TABLE support_articles ADD COLUMN symptom_types TEXT;
ALTER TABLE support_articles ADD COLUMN intent_tags TEXT;
ALTER TABLE support_articles ADD COLUMN difficulty TEXT DEFAULT 'easy';
ALTER TABLE support_articles ADD COLUMN estimated_time TEXT;
ALTER TABLE support_articles ADD COLUMN requires_tools INTEGER DEFAULT 0;
ALTER TABLE support_articles ADD COLUMN requires_contact INTEGER DEFAULT 0;
ALTER TABLE support_articles ADD COLUMN inferred_product TEXT;
ALTER TABLE support_articles ADD COLUMN inferred_product_line TEXT;
ALTER TABLE support_articles ADD COLUMN video_links TEXT;
ALTER TABLE support_articles ADD COLUMN url TEXT;
ALTER TABLE support_articles ADD COLUMN extracted_at TEXT;

-- Rename solution_steps to solution_steps if needed
-- ALTER TABLE support_articles RENAME COLUMN solution_steps TO solution_steps;

-- Create RAG chunks table
CREATE TABLE IF NOT EXISTS rag_chunks (
  id TEXT PRIMARY KEY,
  content TEXT NOT NULL,
  chunk_type TEXT NOT NULL,
  source_type TEXT NOT NULL,
  source_id TEXT,
  source_url TEXT,
  metadata TEXT,
  embedding_model TEXT,
  vectorize_id TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

-- Create scraped_pages table if not exists
CREATE TABLE IF NOT EXISTS scraped_pages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  url TEXT UNIQUE NOT NULL,
  page_type TEXT NOT NULL,
  content_hash TEXT,
  title TEXT,
  last_scraped_at TEXT NOT NULL,
  status TEXT DEFAULT 'success',
  error_message TEXT,
  retry_count INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);

-- Create scraped_content table if not exists
CREATE TABLE IF NOT EXISTS scraped_content (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  scraped_page_id INTEGER NOT NULL REFERENCES scraped_pages(id) ON DELETE CASCADE,
  content_type TEXT NOT NULL,
  content TEXT NOT NULL,
  extracted_at TEXT DEFAULT (datetime('now'))
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_rag_chunks_type ON rag_chunks(chunk_type);
CREATE INDEX IF NOT EXISTS idx_rag_chunks_source ON rag_chunks(source_type, source_id);
CREATE INDEX IF NOT EXISTS idx_products_price_tier ON products(price_tier);
CREATE INDEX IF NOT EXISTS idx_products_use_cases ON products(use_cases);
CREATE INDEX IF NOT EXISTS idx_support_symptom_types ON support_articles(symptom_types);
CREATE INDEX IF NOT EXISTS idx_support_difficulty ON support_articles(difficulty);
CREATE INDEX IF NOT EXISTS idx_support_product_line ON support_articles(inferred_product_line);
CREATE INDEX IF NOT EXISTS idx_scraped_pages_type ON scraped_pages(page_type);
CREATE INDEX IF NOT EXISTS idx_scraped_pages_status ON scraped_pages(status);
CREATE INDEX IF NOT EXISTS idx_scraped_content_page ON scraped_content(scraped_page_id);
