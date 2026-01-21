/**
 * D1 Database Insertion Script (HTTP API Version)
 *
 * Uses Cloudflare D1 HTTP API directly for faster batch operations.
 * Deletes existing data before insert for clean slate.
 *
 * Required environment variables:
 *   CLOUDFLARE_API_TOKEN - Cloudflare API token with D1 permissions
 *   CLOUDFLARE_ACCOUNT_ID - Cloudflare account ID
 *
 * Usage:
 *   node scripts/scrape/insert-d1.js
 *   node scripts/scrape/insert-d1.js --dry-run
 *   node scripts/scrape/insert-d1.js --products-only
 *   node scripts/scrape/insert-d1.js --chunks-only
 */

import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';

const CONFIG = {
  extractedDir: './scripts/scrape/extracted',
  databaseId: 'a3b45586-7782-4fa4-9b36-25d95bbd7014',
  batchSize: 50, // Statements per API call
  maxRetries: 3,
  retryDelayMs: 1000,
};

// Parse command line arguments
function parseArgs() {
  return {
    dryRun: process.argv.includes('--dry-run'),
    productsOnly: process.argv.includes('--products-only'),
    chunksOnly: process.argv.includes('--chunks-only'),
    skipDelete: process.argv.includes('--skip-delete'),
  };
}

/**
 * Read wrangler OAuth config
 */
async function readWranglerConfig() {
  const configPaths = [
    path.join(process.env.HOME, 'Library/Preferences/.wrangler/config/default.toml'),
    path.join(process.env.HOME, '.wrangler/config/default.toml'),
    path.join(process.env.HOME, '.config/.wrangler/config/default.toml'),
  ];

  for (const configPath of configPaths) {
    try {
      const content = await fs.readFile(configPath, 'utf-8');
      const tokenMatch = content.match(/oauth_token\s*=\s*"([^"]+)"/);
      if (tokenMatch) {
        return { token: tokenMatch[1], source: configPath };
      }
    } catch {
      // Try next path
    }
  }
  return null;
}

/**
 * Get account ID using wrangler whoami
 */
async function getAccountIdFromWrangler() {
  const { execSync } = await import('child_process');
  try {
    const output = execSync('npx wrangler whoami', { encoding: 'utf-8', stdio: ['pipe', 'pipe', 'pipe'] });
    // Match 32-character hex account ID
    const match = output.match(/│[^│]+│\s*([a-f0-9]{32})\s*│/);
    if (match) {
      return match[1];
    }
  } catch {
    // Fallback
  }
  return null;
}

/**
 * Get Cloudflare credentials from environment or wrangler config
 */
async function getCredentials() {
  let apiToken = process.env.CLOUDFLARE_API_TOKEN;
  let accountId = process.env.CLOUDFLARE_ACCOUNT_ID;

  // Try to read from wrangler config if not in environment
  if (!apiToken) {
    const wranglerConfig = await readWranglerConfig();
    if (wranglerConfig) {
      apiToken = wranglerConfig.token;
      console.log(`Using OAuth token from: ${wranglerConfig.source}`);
    }
  }

  if (!accountId) {
    accountId = await getAccountIdFromWrangler();
    if (accountId) {
      console.log(`Using account ID from wrangler: ${accountId}`);
    }
  }

  if (!apiToken || !accountId) {
    console.error('Missing credentials:');
    if (!apiToken) console.error('  - No CLOUDFLARE_API_TOKEN and no wrangler OAuth token found');
    if (!accountId) console.error('  - No CLOUDFLARE_ACCOUNT_ID and wrangler whoami failed');
    console.error('\nEither set environment variables or run: wrangler login');
    process.exit(1);
  }

  return { apiToken, accountId };
}

/**
 * Execute SQL via D1 HTTP API
 */
async function executeD1Query(sql, params = [], credentials, dryRun = false) {
  if (dryRun) {
    console.log('DRY RUN:', sql.substring(0, 100) + (sql.length > 100 ? '...' : ''));
    return { success: true, results: [] };
  }

  const url = `https://api.cloudflare.com/client/v4/accounts/${credentials.accountId}/d1/database/${CONFIG.databaseId}/query`;

  for (let attempt = 1; attempt <= CONFIG.maxRetries; attempt++) {
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${credentials.apiToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ sql, params }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(`D1 API error: ${JSON.stringify(data.errors || data)}`);
      }

      if (!data.success) {
        throw new Error(`D1 query failed: ${JSON.stringify(data.errors)}`);
      }

      return data;
    } catch (error) {
      if (attempt < CONFIG.maxRetries) {
        console.log(`  Retry ${attempt}/${CONFIG.maxRetries} after error: ${error.message}`);
        await sleep(CONFIG.retryDelayMs * attempt);
      } else {
        throw error;
      }
    }
  }
}

/**
 * Execute multiple SQL statements in a batch
 */
async function executeBatch(statements, credentials, dryRun = false) {
  if (dryRun) {
    console.log(`DRY RUN: Would execute ${statements.length} statements`);
    return { success: true };
  }

  const url = `https://api.cloudflare.com/client/v4/accounts/${credentials.accountId}/d1/database/${CONFIG.databaseId}/raw`;

  for (let attempt = 1; attempt <= CONFIG.maxRetries; attempt++) {
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${credentials.apiToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ sql: statements.join('\n') }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(`D1 API error: ${JSON.stringify(data.errors || data)}`);
      }

      return data;
    } catch (error) {
      if (attempt < CONFIG.maxRetries) {
        console.log(`  Retry ${attempt}/${CONFIG.maxRetries}: ${error.message}`);
        await sleep(CONFIG.retryDelayMs * attempt);
      } else {
        throw error;
      }
    }
  }
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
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
 * Generate content-based hash ID for deduplication
 */
function generateContentHash(content, chunkType, sourceUrl) {
  const hash = crypto.createHash('sha256');
  hash.update(`${chunkType}:${sourceUrl}:${content}`);
  return hash.digest('hex').substring(0, 32);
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
 * Find the most recent extracted files
 */
async function findLatestExtractedFiles() {
  const files = await fs.readdir(CONFIG.extractedDir);

  const productFiles = files.filter(f => f.startsWith('products_') && f.endsWith('.json'));
  const supportFiles = files.filter(f => f.startsWith('support_') && f.endsWith('.json') && !f.includes('chunks'));
  // Main product chunks
  const chunkFiles = files.filter(f => f.startsWith('chunks_') && f.endsWith('.json'));
  // Support chunks (contain support-problem, support-solution, support-symptoms)
  const supportChunkFiles = files.filter(f => f.startsWith('support_chunks_') && f.endsWith('.json'));
  // Informational chunks
  const infoChunkFiles = files.filter(f => f.startsWith('informational_chunks_') && f.endsWith('.json'));
  const imageFiles = files.filter(f => f === 'listings-images.json' || f.endsWith('-images.json'));

  const sortByTimestamp = (a, b) => b.localeCompare(a);

  return {
    products: productFiles.sort(sortByTimestamp)[0],
    support: supportFiles.sort(sortByTimestamp)[0],
    chunks: chunkFiles.sort(sortByTimestamp)[0],
    supportChunks: supportChunkFiles.sort(sortByTimestamp)[0],
    infoChunks: infoChunkFiles.sort(sortByTimestamp)[0],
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
    'feature_tags', 'use_cases', 'specs', 'product_image', 'url', 'extracted_at'
  ];

  const values = [
    escapeSQL(product.sku),
    escapeSQL(product.urlSlug),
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
    escapeSQL(product.productImage),
    escapeSQL(product.sourceUrl),
    escapeSQL(product.extractedAt),
  ];

  return `INSERT OR REPLACE INTO products (${columns.join(', ')}) VALUES (${values.join(', ')});`;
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

  const stepsJson = JSON.stringify(article.steps || []);

  const values = [
    escapeSQL(truncateText(article.title, 500)),
    escapeSQL(truncateText(article.subtitle, 500)),
    escapeSQL(slug),
    escapeSQL(article.category),
    escapeSQL(article.subcategory),
    escapeSQL(truncateText(article.description, 2000)),
    escapeSQL(truncateText(article.solution, 30000)),
    escapeSQL(truncateText(stepsJson, 20000)),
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
 * Generate INSERT SQL for RAG chunks (with content-based ID for deduplication)
 */
function generateChunkSQL(chunk) {
  // Use content hash as ID to prevent duplicates
  const id = generateContentHash(chunk.content, chunk.chunkType, chunk.metadata?.sourceUrl || '');
  const sourceType = chunk.chunkType.startsWith('product-') ? 'product' :
                     chunk.chunkType.startsWith('support-') ? 'support' : 'other';

  const columns = [
    'id', 'content', 'chunk_type', 'source_type', 'source_id',
    'source_url', 'metadata'
  ];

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
    sql: `INSERT OR REPLACE INTO rag_chunks (${columns.join(', ')}) VALUES (${values.join(', ')});`,
    id,
    content: truncatedContent,
    metadata: chunk.metadata,
  };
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
 * Process items in batches with progress reporting
 */
async function processBatches(items, label, credentials, args) {
  const total = items.length;
  let processed = 0;
  let errors = 0;

  console.log(`\nInserting ${total} ${label}...`);

  for (let i = 0; i < items.length; i += CONFIG.batchSize) {
    const batch = items.slice(i, i + CONFIG.batchSize);

    try {
      // D1 HTTP API handles batches atomically - no explicit transaction needed
      await executeBatch(batch, credentials, args.dryRun);
      processed += batch.length;
    } catch (error) {
      console.error(`\n  Batch error at ${i}: ${error.message}`);
      errors += batch.length;
    }

    const pct = Math.round((processed / total) * 100);
    process.stdout.write(`\r  Progress: ${processed}/${total} (${pct}%)${errors > 0 ? ` [${errors} errors]` : ''}`);
  }

  console.log(''); // New line after progress
  return { processed, errors };
}

/**
 * Delete all data from tables (clean slate)
 */
async function deleteExistingData(tables, credentials, args) {
  console.log('\nDeleting existing data...');

  for (const table of tables) {
    try {
      console.log(`  Deleting from ${table}...`);
      await executeD1Query(`DELETE FROM ${table};`, [], credentials, args.dryRun);
      console.log(`  ✓ ${table} cleared`);
    } catch (error) {
      console.error(`  ✗ Error deleting from ${table}: ${error.message}`);
    }
  }
}

/**
 * Main insertion process
 */
async function main() {
  const args = parseArgs();
  const credentials = await getCredentials();

  console.log('='.repeat(50));
  console.log('D1 DATABASE INSERTION (HTTP API)');
  console.log('='.repeat(50));
  console.log(`Mode: ${args.dryRun ? 'DRY RUN' : 'LIVE'}`);
  console.log(`Batch size: ${CONFIG.batchSize}`);

  // Find latest extracted files
  const files = await findLatestExtractedFiles();
  console.log('\nUsing extracted files:');
  console.log('  Products:', files.products);
  console.log('  Support:', files.support);
  console.log('  Chunks:', files.chunks);
  console.log('  Support chunks:', files.supportChunks || '(none found)');
  console.log('  Info chunks:', files.infoChunks || '(none found)');
  console.log('  Images:', files.images || '(none found)');

  // Load extracted data
  const products = JSON.parse(
    await fs.readFile(path.join(CONFIG.extractedDir, files.products), 'utf-8')
  );
  const support = JSON.parse(
    await fs.readFile(path.join(CONFIG.extractedDir, files.support), 'utf-8')
  );

  // Load all chunk files and merge them
  let chunks = JSON.parse(
    await fs.readFile(path.join(CONFIG.extractedDir, files.chunks), 'utf-8')
  );

  // Load and merge support chunks (support-problem, support-solution, etc.)
  if (files.supportChunks) {
    try {
      const supportChunks = JSON.parse(
        await fs.readFile(path.join(CONFIG.extractedDir, files.supportChunks), 'utf-8')
      );
      chunks = chunks.concat(supportChunks);
      console.log(`  Merged ${supportChunks.length} support chunks`);
    } catch (e) {
      console.log('  Note: Could not load support chunks file');
    }
  }

  // Load and merge informational chunks
  if (files.infoChunks) {
    try {
      const infoChunks = JSON.parse(
        await fs.readFile(path.join(CONFIG.extractedDir, files.infoChunks), 'utf-8')
      );
      chunks = chunks.concat(infoChunks);
      console.log(`  Merged ${infoChunks.length} informational chunks`);
    } catch (e) {
      console.log('  Note: Could not load informational chunks file');
    }
  }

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
  console.log(`  RAG chunks (total): ${chunks.length}`);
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

  // Delete existing data for clean slate (unless skipped)
  if (!args.skipDelete) {
    const tablesToDelete = [];
    if (!args.chunksOnly) {
      tablesToDelete.push('products', 'support_articles', 'product_images');
    }
    if (!args.productsOnly) {
      tablesToDelete.push('rag_chunks');
    }
    await deleteExistingData(tablesToDelete, credentials, args);
  }

  // Generate SQL statements
  const stats = { products: 0, support: 0, chunks: 0, images: 0 };

  if (!args.chunksOnly) {
    // Products
    const productSQL = validProducts.map(p => generateProductSQL(p.raw || p));
    const productResult = await processBatches(productSQL, 'products', credentials, args);
    stats.products = productResult.processed;

    // Support articles
    const supportSQL = validSupport.map((s, i) => generateSupportSQL(s, i));
    const supportResult = await processBatches(supportSQL, 'support articles', credentials, args);
    stats.support = supportResult.processed;

    // Product images
    if (validImages.length > 0) {
      const imageSQL = validImages.map(i => generateProductImageSQL(i));
      const imageResult = await processBatches(imageSQL, 'product images', credentials, args);
      stats.images = imageResult.processed;
    }
  }

  if (!args.productsOnly) {
    // RAG chunks
    const chunkData = validChunks.map(c => generateChunkSQL(c));
    const chunkSQL = chunkData.map(c => c.sql);
    const chunkResult = await processBatches(chunkSQL, 'RAG chunks', credentials, args);
    stats.chunks = chunkResult.processed;

    // Save chunk IDs for Vectorize insertion
    // Include chunkType so insert-vectorize.js can map to correct type filter
    const chunkMapping = chunkData.map((c, idx) => ({
      id: c.id,
      content: c.content,
      chunkType: validChunks[idx].chunkType,  // Preserve chunkType for Vectorize type mapping
      metadata: c.metadata,
    }));

    const mappingPath = path.join(CONFIG.extractedDir, 'chunk_ids.json');
    await fs.writeFile(mappingPath, JSON.stringify(chunkMapping, null, 2));
    console.log(`\nChunk ID mapping saved to: ${mappingPath}`);
  }

  // Summary
  console.log('\n' + '='.repeat(50));
  console.log('INSERTION COMPLETE');
  console.log('='.repeat(50));
  console.log(`Products inserted: ${stats.products}`);
  console.log(`Support articles inserted: ${stats.support}`);
  console.log(`RAG chunks inserted: ${stats.chunks}`);
  console.log(`Product images inserted: ${stats.images}`);

  if (args.dryRun) {
    console.log('\n(DRY RUN - no data was actually inserted)');
  }
}

main().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});
