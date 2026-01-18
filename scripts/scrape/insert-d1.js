/**
 * D1 Database Insertion Script
 *
 * Inserts extracted data into Cloudflare D1 database.
 * Usage:
 *   node scripts/scrape/insert-d1.js
 *   node scripts/scrape/insert-d1.js --dry-run
 *   node scripts/scrape/insert-d1.js --local
 */

import fs from 'fs/promises';
import path from 'path';
import { execSync } from 'child_process';
import crypto from 'crypto';

const CONFIG = {
  extractedDir: './scripts/scrape/extracted',
  workerDir: './workers/generative-dyson-api',
  databaseName: 'generative-dyson-db',
  batchSize: 5, // Small batch - D1 has limits on query size, support articles are large
};

// Parse command line arguments
function parseArgs() {
  return {
    dryRun: process.argv.includes('--dry-run'),
    local: process.argv.includes('--local'),
    schemaOnly: process.argv.includes('--schema-only'),
  };
}

/**
 * Escape string for SQL
 */
function escapeSQL(str) {
  if (str === null || str === undefined) return 'NULL';
  if (typeof str === 'number') return str;
  if (typeof str === 'boolean') return str ? 1 : 0;
  return `'${String(str).replace(/'/g, "''")}'`;
}

/**
 * Generate slug from title
 */
function generateSlug(title) {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 100);
}

/**
 * Generate UUID
 */
function generateUUID() {
  return crypto.randomUUID();
}

/**
 * Find the most recent extracted files
 */
async function findLatestExtractedFiles() {
  const files = await fs.readdir(CONFIG.extractedDir);

  const productFiles = files.filter(f => f.startsWith('products_') && f.endsWith('.json'));
  const supportFiles = files.filter(f => f.startsWith('support_') && f.endsWith('.json'));
  const chunkFiles = files.filter(f => f.startsWith('chunks_') && f.endsWith('.json'));
  const listingFiles = files.filter(f => f === 'listings.json' || f.startsWith('listings-') && f.endsWith('.json'));
  const imageFiles = files.filter(f => f === 'listings-images.json' || f.endsWith('-images.json'));

  // Sort by timestamp in filename (newest first)
  const sortByTimestamp = (a, b) => b.localeCompare(a);

  return {
    products: productFiles.sort(sortByTimestamp)[0],
    support: supportFiles.sort(sortByTimestamp)[0],
    chunks: chunkFiles.sort(sortByTimestamp)[0],
    listings: listingFiles.sort(sortByTimestamp)[0],
    images: imageFiles.sort(sortByTimestamp)[0],
  };
}

/**
 * Generate INSERT SQL for products
 */
function generateProductSQL(product) {
  const columns = [
    'sku', 'url_slug', 'name', 'subtitle', 'category', 'subcategory', 'series',
    'price', 'original_price', 'price_tier', 'on_sale', 'discount_percent',
    'description', 'short_description', 'key_benefits', 'features',
    'feature_tags', 'use_cases', 'specs', 'url', 'extracted_at'
  ];

  const values = [
    escapeSQL(product.sku),
    escapeSQL(product.urlSlug), // URL-based slug for image matching
    escapeSQL(product.name),
    escapeSQL(product.subtitle),
    escapeSQL(product.category),
    escapeSQL(product.subcategory),
    escapeSQL(product.series),
    product.price || 'NULL',
    product.originalPrice || 'NULL',
    escapeSQL(product.priceTier),
    product.onSale ? 1 : 0,
    product.discountPercent || 'NULL',
    escapeSQL(product.description),
    escapeSQL(product.description?.substring(0, 200)),
    escapeSQL(JSON.stringify(product.keyBenefits || [])),
    escapeSQL(JSON.stringify(product.features || [])),
    escapeSQL(Array.isArray(product.featureTags) ? product.featureTags.join(',') : product.featureTags),
    escapeSQL(Array.isArray(product.useCases) ? product.useCases.join(',') : product.useCases),
    escapeSQL(JSON.stringify(product.specs || {})),
    escapeSQL(product.sourceUrl),
    escapeSQL(product.extractedAt),
  ];

  return `INSERT OR REPLACE INTO products (${columns.join(', ')}) VALUES (${values.join(', ')});`;
}

/**
 * Truncate text to max length
 */
function truncateText(text, maxLength = 10000) {
  if (!text || typeof text !== 'string') return text;
  if (text.length <= maxLength) return text;
  return text.substring(0, maxLength) + '... [truncated]';
}

/**
 * Generate INSERT SQL for support articles
 */
function generateSupportSQL(article, index) {
  const slug = generateSlug(article.title || `support-${index}`);

  const columns = [
    'title', 'subtitle', 'slug', 'category', 'subcategory', 'description',
    'solution', 'solution_steps', 'warnings', 'symptoms', 'symptom_types',
    'intent_tags', 'difficulty', 'estimated_time', 'requires_tools',
    'requires_contact', 'products_related', 'inferred_product',
    'inferred_product_line', 'video_links', 'url', 'extracted_at'
  ];

  // Truncate long text fields to avoid SQLITE_TOOBIG
  const stepsJson = JSON.stringify(article.steps || []);
  const truncatedSteps = truncateText(stepsJson, 20000);

  const values = [
    escapeSQL(truncateText(article.title, 500)),
    escapeSQL(truncateText(article.subtitle, 500)),
    escapeSQL(slug),
    escapeSQL(article.category),
    escapeSQL(article.subcategory),
    escapeSQL(truncateText(article.description, 2000)),
    escapeSQL(truncateText(article.solution, 30000)),
    escapeSQL(truncatedSteps),
    escapeSQL(JSON.stringify(article.warnings || [])),
    escapeSQL(Array.isArray(article.symptoms) ? article.symptoms.join(',') : article.symptoms),
    escapeSQL(Array.isArray(article.symptomTypes) ? article.symptomTypes.join(',') : article.symptomTypes),
    escapeSQL(Array.isArray(article.intentTags) ? article.intentTags.join(',') : article.intentTags),
    escapeSQL(article.difficulty),
    escapeSQL(article.estimatedTime),
    article.requiresTools ? 1 : 0,
    article.requiresContact ? 1 : 0,
    escapeSQL(JSON.stringify(article.relatedProducts || [])),
    escapeSQL(truncateText(article.inferredProduct, 200)),
    escapeSQL(truncateText(article.inferredProductLine, 100)),
    escapeSQL(JSON.stringify(article.videoLinks || [])),
    escapeSQL(article.sourceUrl),
    escapeSQL(article.extractedAt),
  ];

  return `INSERT OR REPLACE INTO support_articles (${columns.join(', ')}) VALUES (${values.join(', ')});`;
}

/**
 * Generate INSERT SQL for product images
 */
function generateProductImageSQL(image) {
  const columns = ['sku', 'image_url', 'image_type', 'alt_text', 'sort_order'];

  const values = [
    escapeSQL(image.sku),
    escapeSQL(image.image_url),
    escapeSQL(image.image_type || 'card'),
    escapeSQL(image.alt_text),
    image.sort_order || 0,
  ];

  return `INSERT OR REPLACE INTO product_images (${columns.join(', ')}) VALUES (${values.join(', ')});`;
}

/**
 * Generate INSERT SQL for RAG chunks
 */
function generateChunkSQL(chunk) {
  const id = generateUUID();
  const sourceType = chunk.chunkType.startsWith('product-') ? 'product' :
                     chunk.chunkType.startsWith('support-') ? 'support' : 'other';

  const columns = [
    'id', 'content', 'chunk_type', 'source_type', 'source_id',
    'source_url', 'metadata'
  ];

  // Truncate content and metadata for D1 limits
  const truncatedContent = truncateText(chunk.content, 8000);
  const metadataJson = JSON.stringify(chunk.metadata || {});
  const truncatedMetadata = truncateText(metadataJson, 5000);

  const values = [
    escapeSQL(id),
    escapeSQL(truncatedContent),
    escapeSQL(chunk.chunkType),
    escapeSQL(sourceType),
    escapeSQL(chunk.metadata?.sku || chunk.metadata?.title),
    escapeSQL(chunk.metadata?.sourceUrl),
    escapeSQL(truncatedMetadata),
  ];

  return {
    sql: `INSERT INTO rag_chunks (${columns.join(', ')}) VALUES (${values.join(', ')});`,
    id,
    content: truncatedContent,
    metadata: chunk.metadata,
  };
}

/**
 * Execute SQL using wrangler
 */
async function executeSQL(sql, args) {
  const localFlag = args.local ? '--local' : '--remote';

  if (args.dryRun) {
    console.log('DRY RUN - Would execute:', sql.substring(0, 200) + '...');
    return;
  }

  try {
    // Write SQL to temp file to avoid command line escaping issues
    const tempFile = `/tmp/d1-insert-${Date.now()}.sql`;
    await fs.writeFile(tempFile, sql);

    const cmd = `cd ${CONFIG.workerDir} && npx wrangler d1 execute ${CONFIG.databaseName} ${localFlag} --file=${tempFile}`;
    execSync(cmd, { stdio: 'pipe' });

    // Clean up temp file
    await fs.unlink(tempFile);
  } catch (error) {
    console.error('SQL execution error:', error.message);
    throw error;
  }
}

/**
 * Execute SQL in batches
 */
async function executeBatch(statements, args, label) {
  const total = statements.length;
  let processed = 0;

  console.log(`\nInserting ${total} ${label}...`);

  for (let i = 0; i < statements.length; i += CONFIG.batchSize) {
    const batch = statements.slice(i, i + CONFIG.batchSize);
    const sql = batch.join('\n');

    await executeSQL(sql, args);

    processed += batch.length;
    const pct = Math.round((processed / total) * 100);
    process.stdout.write(`\r  Progress: ${processed}/${total} (${pct}%)`);
  }

  console.log(''); // New line after progress
}

/**
 * Apply schema updates
 */
async function applySchema(args) {
  console.log('Checking database schema...');

  // Schema has been applied via migration - skip full schema application
  // Just verify tables exist
  const localFlag = args.local ? '--local' : '--remote';

  if (args.dryRun) {
    console.log('DRY RUN - Would verify schema');
    return;
  }

  try {
    const cmd = `cd ${CONFIG.workerDir} && npx wrangler d1 execute ${CONFIG.databaseName} ${localFlag} --command="SELECT name FROM sqlite_master WHERE type='table' AND name='rag_chunks';"`;
    const result = execSync(cmd, { stdio: 'pipe' }).toString();

    if (result.includes('rag_chunks')) {
      console.log('Schema verified - rag_chunks table exists');
    } else {
      console.log('Schema may need migration - run migrations first');
    }
  } catch (error) {
    console.error('Schema verification error:', error.message);
  }
}

/**
 * Main insertion process
 */
async function main() {
  const args = parseArgs();

  console.log('='.repeat(50));
  console.log('D1 DATABASE INSERTION');
  console.log('='.repeat(50));
  console.log(`Mode: ${args.dryRun ? 'DRY RUN' : args.local ? 'LOCAL' : 'REMOTE'}`);

  // Apply schema first
  await applySchema(args);

  if (args.schemaOnly) {
    console.log('\nSchema-only mode, skipping data insertion.');
    return;
  }

  // Find latest extracted files
  const files = await findLatestExtractedFiles();
  console.log('\nUsing extracted files:');
  console.log('  Products:', files.products);
  console.log('  Support:', files.support);
  console.log('  Chunks:', files.chunks);
  console.log('  Images:', files.images || '(none found)');

  // Load extracted data
  const products = JSON.parse(
    await fs.readFile(path.join(CONFIG.extractedDir, files.products), 'utf-8')
  );
  const support = JSON.parse(
    await fs.readFile(path.join(CONFIG.extractedDir, files.support), 'utf-8')
  );
  const chunks = JSON.parse(
    await fs.readFile(path.join(CONFIG.extractedDir, files.chunks), 'utf-8')
  );

  // Load product images if available
  let productImages = [];
  if (files.images) {
    try {
      productImages = JSON.parse(
        await fs.readFile(path.join(CONFIG.extractedDir, files.images), 'utf-8')
      );
    } catch (e) {
      console.log('  Note: Could not load product images file');
    }
  }

  console.log('\nData loaded:');
  console.log(`  Products: ${products.length}`);
  console.log(`  Support articles: ${support.length}`);
  console.log(`  RAG chunks: ${chunks.length}`);
  console.log(`  Product images: ${productImages.length}`);

  // Filter valid data
  const validProducts = products.filter(p => p.name && p.name !== 'null');
  const validSupport = support.filter(s => s.title && s.title !== 'null');
  const validChunks = chunks.filter(c => c.content && c.content.length > 10);
  const validImages = productImages.filter(i => i.sku && i.image_url);

  console.log('\nAfter filtering invalid data:');
  console.log(`  Valid products: ${validProducts.length}`);
  console.log(`  Valid support articles: ${validSupport.length}`);
  console.log(`  Valid RAG chunks: ${validChunks.length}`);
  console.log(`  Valid product images: ${validImages.length}`);

  // Generate and execute SQL
  const productSQL = validProducts.map(p => generateProductSQL(p));
  const supportSQL = validSupport.map((s, i) => generateSupportSQL(s, i));
  const chunkData = validChunks.map(c => generateChunkSQL(c));
  const chunkSQL = chunkData.map(c => c.sql);
  const imageSQL = validImages.map(i => generateProductImageSQL(i));

  await executeBatch(productSQL, args, 'products');
  await executeBatch(supportSQL, args, 'support articles');
  await executeBatch(chunkSQL, args, 'RAG chunks');

  if (imageSQL.length > 0) {
    await executeBatch(imageSQL, args, 'product images');
  }

  // Save chunk IDs for Vectorize insertion
  const chunkMapping = chunkData.map(c => ({
    id: c.id,
    content: c.content,
    metadata: c.metadata,
  }));

  const mappingPath = path.join(CONFIG.extractedDir, 'chunk_ids.json');
  await fs.writeFile(mappingPath, JSON.stringify(chunkMapping, null, 2));
  console.log(`\nChunk ID mapping saved to: ${mappingPath}`);

  // Summary
  console.log('\n' + '='.repeat(50));
  console.log('INSERTION COMPLETE');
  console.log('='.repeat(50));
  console.log(`Products inserted: ${validProducts.length}`);
  console.log(`Support articles inserted: ${validSupport.length}`);
  console.log(`RAG chunks inserted: ${validChunks.length}`);
  console.log(`Product images inserted: ${validImages.length}`);

  if (args.dryRun) {
    console.log('\n(DRY RUN - no data was actually inserted)');
  }
}

main().catch(console.error);
