/**
 * Dyson UK Website Scraper - Main Orchestrator
 *
 * Coordinates the crawling and content extraction process.
 * Usage:
 *   node scripts/scrape/scraper.js --mode=full
 *   node scripts/scrape/scraper.js --mode=incremental
 *   node scripts/scrape/scraper.js --url="https://www.dyson.co.uk/en/..."
 */

import { chromium } from 'playwright';
import { config, classifyUrl } from './config.js';
import { discoverUrls, loadState, saveState, buildQueue } from './crawler.js';
import { extractProduct, validateProduct, toProductRecord, toSpecsRecord } from './extractors/product-extractor.js';
import { extractSupport, validateSupport, toSupportRecord } from './extractors/support-extractor.js';
import { extractFaqs, validateFaqs, toFaqRecord } from './extractors/faq-extractor.js';
import { extractGuide, validateGuide, toGuideRecord } from './extractors/guide-extractor.js';
import { extractReviews, validateReviews, toReviewRecord } from './extractors/review-extractor.js';
import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

// Get directory of this script for resolving relative paths
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Resolve a config path relative to the script directory
 */
function resolveConfigPath(configPath) {
  if (path.isAbsolute(configPath)) return configPath;
  // Config paths are relative to project root, script is in scripts/scrape/
  const normalized = configPath.replace(/^\.\/scripts\/scrape\//, './');
  return path.resolve(__dirname, normalized);
}

/**
 * Generate cache file path from URL
 */
function getCachePath(url) {
  const urlHash = crypto.createHash('md5').update(url).digest('hex');
  const urlObj = new URL(url);
  const safePath = urlObj.pathname.replace(/[^a-z0-9]/gi, '_').slice(0, 100);
  const cacheDir = resolveConfigPath(config.output.cacheDir);
  return path.join(cacheDir, `${safePath}_${urlHash}`);
}

/**
 * Check if cached version exists and is fresh
 */
async function getCachedPage(url) {
  if (!config.cache.enabled) return null;

  const cachePath = getCachePath(url);
  const htmlPath = `${cachePath}.html`;
  const metaPath = `${cachePath}.meta.json`;

  try {
    const [htmlStat, metaContent] = await Promise.all([
      fs.stat(htmlPath),
      fs.readFile(metaPath, 'utf-8'),
    ]);

    const meta = JSON.parse(metaContent);
    const ageHours = (Date.now() - new Date(meta.cachedAt).getTime()) / (1000 * 60 * 60);

    if (ageHours < config.cache.maxAgeHours) {
      const html = await fs.readFile(htmlPath, 'utf-8');
      return { html, meta, fromCache: true };
    }
  } catch {
    // Cache miss or invalid cache
  }

  return null;
}

/**
 * Save page to cache
 */
async function cachePage(url, html, metadata = {}) {
  if (!config.cache.enabled || !config.cache.saveHtml) return;

  const cachePath = getCachePath(url);
  const htmlPath = `${cachePath}.html`;
  const metaPath = `${cachePath}.meta.json`;

  await fs.mkdir(path.dirname(cachePath), { recursive: true });

  const meta = {
    url,
    cachedAt: new Date().toISOString(),
    ...metadata,
  };

  await Promise.all([
    fs.writeFile(htmlPath, html),
    fs.writeFile(metaPath, JSON.stringify(meta, null, 2)),
  ]);
}

/**
 * Save screenshot to cache (optional)
 */
async function cacheScreenshot(url, page) {
  if (!config.cache.enabled || !config.cache.saveScreenshots) return;

  const cachePath = getCachePath(url);
  const screenshotPath = `${cachePath}.png`;

  await fs.mkdir(path.dirname(cachePath), { recursive: true });
  await page.screenshot({ path: screenshotPath, fullPage: true });
}

// Parse command line arguments
function parseArgs() {
  const args = process.argv.slice(2);
  const options = {
    mode: 'full',  // 'full', 'incremental', 'single'
    url: null,
    limit: null,
    dryRun: false,
    verbose: false,
    forceRefresh: false,  // Ignore cache and re-download
    cacheOnly: false,     // Only process cached pages, no network
  };

  for (const arg of args) {
    if (arg.startsWith('--mode=')) {
      options.mode = arg.split('=')[1];
    } else if (arg.startsWith('--url=')) {
      options.url = arg.split('=')[1];
      options.mode = 'single';
    } else if (arg.startsWith('--limit=')) {
      options.limit = parseInt(arg.split('=')[1]);
    } else if (arg === '--dry-run') {
      options.dryRun = true;
    } else if (arg === '--verbose' || arg === '-v') {
      options.verbose = true;
    } else if (arg === '--force-refresh' || arg === '--no-cache') {
      options.forceRefresh = true;
    } else if (arg === '--cache-only' || arg === '--offline') {
      options.cacheOnly = true;
    }
  }

  return options;
}

/**
 * Generate MD5 hash of content for change detection
 */
function contentHash(content) {
  return crypto.createHash('md5').update(JSON.stringify(content)).digest('hex');
}

/**
 * Scrape a single URL (with caching support)
 */
async function scrapeUrl(page, url, pageType, options = {}) {
  const result = {
    url,
    pageType,
    success: false,
    data: null,
    validation: null,
    error: null,
    fromCache: false,
  };

  try {
    // Check cache first (unless force refresh)
    if (!options.forceRefresh) {
      const cached = await getCachedPage(url);
      if (cached) {
        console.log(`  [CACHE HIT] [${pageType}]: ${url}`);
        result.fromCache = true;

        // Load cached HTML into page for extraction
        await page.setContent(cached.html, { waitUntil: 'domcontentloaded' });

        // Continue to extraction below...
      }
    }

    // Fetch from network if not cached
    if (!result.fromCache) {
      if (options.cacheOnly) {
        console.log(`  [CACHE MISS - SKIPPED] [${pageType}]: ${url}`);
        result.error = 'Not in cache (running in cache-only mode)';
        return result;
      }

      console.log(`  [FETCHING] [${pageType}]: ${url}`);

      // Navigate to page
      await page.goto(url, {
        waitUntil: 'domcontentloaded',  // Faster than networkidle
        timeout: config.browser.navigationTimeout,
      });

      // Wait for content to load
      await page.waitForTimeout(1000);

      // Scroll to trigger lazy loading
      await autoScroll(page);

      // Handle cookie consent if present
      await dismissCookieConsent(page);

      // Save to cache
      const html = await page.content();
      await cachePage(url, html, { pageType });

      // Optionally save screenshot
      await cacheScreenshot(url, page);
    }

    // Extract content based on page type
    let data;
    let validation;

    switch (pageType) {
      case 'product':
        data = await extractProduct(page, url);
        validation = validateProduct(data);
        break;
      case 'review':
        data = await extractReviews(page, url);
        validation = validateReviews(data);
        break;
      case 'support':
        data = await extractSupport(page, url);
        validation = validateSupport(data);
        break;
      case 'faq':
        data = await extractFaqs(page, url);
        validation = validateFaqs(data);
        break;
      case 'guide':
        data = await extractGuide(page, url);
        validation = validateGuide(data);
        break;
      default:
        throw new Error(`Unknown page type: ${pageType}`);
    }

    result.data = data;
    result.validation = validation;
    result.success = validation.valid;
    result.hash = contentHash(data);

    if (validation.warnings.length > 0) {
      console.log(`    Warnings: ${validation.warnings.join(', ')}`);
    }

  } catch (error) {
    result.error = error.message;
    console.error(`    Error: ${error.message}`);
  }

  return result;
}

/**
 * Auto-scroll page to trigger lazy loading
 */
async function autoScroll(page) {
  await page.evaluate(async () => {
    await new Promise((resolve) => {
      let totalHeight = 0;
      const distance = 300;
      const timer = setInterval(() => {
        const scrollHeight = document.body.scrollHeight;
        window.scrollBy(0, distance);
        totalHeight += distance;

        if (totalHeight >= scrollHeight) {
          clearInterval(timer);
          window.scrollTo(0, 0);  // Scroll back to top
          resolve();
        }
      }, 100);
    });
  });
  await page.waitForTimeout(500);
}

/**
 * Dismiss cookie consent popup if present
 */
async function dismissCookieConsent(page) {
  const consentSelectors = [
    '[data-testid="cookie-accept"]',
    '#onetrust-accept-btn-handler',
    '.cookie-accept',
    'button[aria-label*="Accept"]',
    'button:has-text("Accept all")',
    'button:has-text("Accept cookies")',
  ];

  for (const selector of consentSelectors) {
    try {
      const button = await page.$(selector);
      if (button) {
        await button.click();
        await page.waitForTimeout(500);
        break;
      }
    } catch {
      // Ignore errors, button might not exist
    }
  }
}

/**
 * Save scraped data to JSON files
 */
async function saveScrapedData(results, outputDir) {
  await fs.mkdir(outputDir, { recursive: true });

  // Group by page type
  const grouped = {
    products: [],
    reviews: [],  // Temporary storage for review data
    support: [],
    faqs: [],
    guides: [],
  };

  for (const result of results) {
    if (!result.success || !result.data) continue;

    switch (result.pageType) {
      case 'product':
        // Skip products without images
        if (!result.data.images || result.data.images.length === 0) {
          console.log(`  Skipping product (no images): ${result.data.name || result.url}`);
          break;
        }
        grouped.products.push({
          ...toProductRecord(result.data),
          specs: toSpecsRecord(result.data),
          images: result.data.images,
          raw: result.data,
        });
        break;
      case 'review':
        // Store reviews temporarily for merging with products
        grouped.reviews.push(toReviewRecord(result.data));
        break;
      case 'support':
        grouped.support.push({
          ...toSupportRecord(result.data),
          raw: result.data,
        });
        break;
      case 'faq':
        // FAQs return multiple items per page
        for (const faq of result.data.faqs) {
          grouped.faqs.push({
            ...toFaqRecord(faq),
            raw: faq,
          });
        }
        break;
      case 'guide':
        grouped.guides.push({
          ...toGuideRecord(result.data),
          raw: result.data,
        });
        break;
    }
  }

  // Merge reviews into their parent products
  if (grouped.reviews.length > 0) {
    // Create a map of parent product URL to reviews
    const reviewsByProductUrl = new Map();
    for (const reviewData of grouped.reviews) {
      const parentUrl = reviewData.parent_product_url;
      if (!reviewsByProductUrl.has(parentUrl)) {
        reviewsByProductUrl.set(parentUrl, reviewData);
      }
    }

    // Merge reviews into products
    for (const product of grouped.products) {
      const productUrl = product.source_url;
      const reviewData = reviewsByProductUrl.get(productUrl);
      if (reviewData) {
        product.aggregate_rating = reviewData.aggregate_rating;
        product.total_reviews = reviewData.total_reviews;
        product.reviews = JSON.stringify(reviewData.reviews);
        // Also update the raw data
        if (product.raw) {
          product.raw.aggregateRating = reviewData.aggregate_rating;
          product.raw.totalReviews = reviewData.total_reviews;
          product.raw.reviews = reviewData.reviews;
        }
        console.log(`  Merged ${reviewData.reviews.length} reviews into ${product.name}`);
      }
    }

    // Remove reviews from grouped since they're now merged
    delete grouped.reviews;
  }

  // Save each type to JSON
  for (const [type, items] of Object.entries(grouped)) {
    if (items.length > 0) {
      const filePath = path.join(outputDir, `scraped-${type}.json`);
      await fs.writeFile(filePath, JSON.stringify(items, null, 2));
      console.log(`Saved ${items.length} ${type} to ${filePath}`);
    }
  }

  // Save summary
  const summary = {
    timestamp: new Date().toISOString(),
    counts: {
      products: grouped.products.length,
      support: grouped.support.length,
      faqs: grouped.faqs.length,
      guides: grouped.guides.length,
    },
    totalPages: results.length,
    successfulPages: results.filter(r => r.success).length,
    failedPages: results.filter(r => !r.success).length,
  };

  await fs.writeFile(
    path.join(outputDir, 'scrape-summary.json'),
    JSON.stringify(summary, null, 2)
  );

  return summary;
}

/**
 * Generate SQL statements for scraped data
 */
async function generateSql(results, outputDir) {
  const statements = [];

  for (const result of results) {
    if (!result.success || !result.data) continue;

    const escape = (str) => str?.replace(/'/g, "''") || '';

    switch (result.pageType) {
      case 'product': {
        const p = toProductRecord(result.data);
        statements.push(`
INSERT OR REPLACE INTO products (sku, name, category, series, price, description, feature_tags, warranty_years, in_stock, url)
VALUES ('${escape(p.sku)}', '${escape(p.name)}', '${escape(p.category)}', '${escape(p.series)}', ${p.price || 'NULL'}, '${escape(p.description)}', '${escape(p.feature_tags)}', ${p.warranty_years}, 1, '${escape(p.source_url)}');
        `.trim());
        break;
      }
      case 'support': {
        const s = toSupportRecord(result.data);
        statements.push(`
INSERT INTO support_articles (title, category, symptoms, solution_steps, created_at)
VALUES ('${escape(s.title)}', '${escape(s.category)}', '${escape(s.symptoms)}', '${escape(s.solution)}', datetime('now'));
        `.trim());
        break;
      }
      case 'faq': {
        for (const faq of result.data.faqs) {
          const f = toFaqRecord(faq);
          statements.push(`
INSERT INTO faqs (question, answer, category, topic_tags, created_at)
VALUES ('${escape(f.question)}', '${escape(f.answer)}', '${escape(f.category)}', '${escape(f.topic_tags)}', datetime('now'));
          `.trim());
        }
        break;
      }
      case 'guide': {
        const g = toGuideRecord(result.data);
        statements.push(`
INSERT INTO cleaning_guides (title, surface_type, difficulty, time_minutes, steps, created_at)
VALUES ('${escape(g.title)}', '${escape(g.surface_type)}', '${escape(g.difficulty)}', ${g.time_minutes}, '${escape(g.steps_json)}', datetime('now'));
        `.trim());
        break;
      }
    }
  }

  const sqlContent = statements.join('\n\n');
  const sqlPath = path.join(outputDir, 'scraped-data.sql');
  await fs.writeFile(sqlPath, sqlContent);
  console.log(`Generated SQL: ${sqlPath}`);

  return sqlPath;
}

/**
 * Main scraper function
 */
async function main() {
  const options = parseArgs();

  console.log('='.repeat(60));
  console.log('Dyson UK Website Scraper');
  console.log('='.repeat(60));
  console.log(`Mode: ${options.mode}`);
  if (options.url) console.log(`URL: ${options.url}`);
  if (options.limit) console.log(`Limit: ${options.limit}`);
  if (options.dryRun) console.log('DRY RUN - No data will be saved');
  if (options.forceRefresh) console.log('FORCE REFRESH - Ignoring cache');
  if (options.cacheOnly) console.log('CACHE ONLY - No network requests');
  const cacheDir = resolveConfigPath(config.output.cacheDir);
  const dataDir = resolveConfigPath(config.output.dataDir);
  const logsDir = resolveConfigPath(config.output.logsDir);
  console.log(`Cache: ${config.cache.enabled ? 'enabled' : 'disabled'} (${cacheDir})`);
  console.log('');

  // Ensure output directories exist
  await fs.mkdir(dataDir, { recursive: true });
  await fs.mkdir(logsDir, { recursive: true });
  await fs.mkdir(cacheDir, { recursive: true });

  // Build URL queue
  let urlQueue = [];

  if (options.mode === 'single' && options.url) {
    const pageType = classifyUrl(options.url);
    if (!pageType) {
      console.error(`Could not classify URL: ${options.url}`);
      process.exit(1);
    }
    urlQueue = [{ url: options.url, type: pageType }];
  } else {
    // Load or discover URLs
    let state = await loadState();
    if (!state?.discoveredUrls || options.mode === 'full') {
      console.log('Discovering URLs...');
      state = await (await import('./crawler.js')).main();
    }
    urlQueue = state.discoveredUrls;
  }

  // Apply limit
  if (options.limit) {
    urlQueue = urlQueue.slice(0, options.limit);
  }

  console.log(`\nProcessing ${urlQueue.length} URLs...\n`);

  if (options.dryRun) {
    console.log('Dry run - URLs that would be scraped:');
    for (const item of urlQueue.slice(0, 20)) {
      console.log(`  [${item.type}] ${item.url}`);
    }
    if (urlQueue.length > 20) {
      console.log(`  ... and ${urlQueue.length - 20} more`);
    }
    return;
  }

  // Parallel worker configuration
  const PARALLEL_WORKERS = 4;

  /**
   * Worker function - processes a subset of URLs with its own browser
   */
  async function scrapeWorker(workerId, urls, options) {
    const workerResults = [];

    const browser = await chromium.launch({
      headless: config.browser.headless,
      args: [
        '--disable-http2',
        '--disable-blink-features=AutomationControlled',
      ],
    });

    try {
      const context = await browser.newContext({
        userAgent: config.browser.userAgent,
        viewport: config.browser.viewport,
        locale: 'en-GB',
        timezoneId: 'Europe/London',
        bypassCSP: true,
        extraHTTPHeaders: {
          'Accept-Language': 'en-GB,en;q=0.9',
        },
      });

      context.setDefaultTimeout(config.browser.navigationTimeout);
      const page = await context.newPage();

      for (let i = 0; i < urls.length; i++) {
        const item = urls[i];
        const globalIndex = item._globalIndex;
        console.log(`[Worker ${workerId}] [${globalIndex + 1}/${urlQueue.length}]`);

        const result = await scrapeUrl(page, item.url, item.type, {
          forceRefresh: options.forceRefresh,
          cacheOnly: options.cacheOnly,
        });
        workerResults.push(result);

        // Rate limiting (only for network requests, not cache hits)
        if (!result.fromCache && !result.error) {
          await new Promise(resolve =>
            setTimeout(resolve, 1000 / config.rateLimit.requestsPerSecond)
          );
        }
      }
    } finally {
      await browser.close();
    }

    return workerResults;
  }

  // Split URLs among workers (interleaved for better distribution)
  const workerQueues = Array.from({ length: PARALLEL_WORKERS }, () => []);
  urlQueue.forEach((item, index) => {
    const workerId = index % PARALLEL_WORKERS;
    workerQueues[workerId].push({ ...item, _globalIndex: index });
  });

  console.log(`\nStarting ${PARALLEL_WORKERS} parallel workers...`);
  workerQueues.forEach((q, i) => console.log(`  Worker ${i}: ${q.length} URLs`));
  console.log('');

  // Run workers in parallel
  const workerPromises = workerQueues.map((urls, workerId) =>
    scrapeWorker(workerId, urls, options)
  );

  const workerResults = await Promise.all(workerPromises);

  // Flatten results and restore original order
  const results = [];
  const allResults = workerResults.flat();

  // Sort by original index to maintain order
  urlQueue.forEach((item, index) => {
    const result = allResults.find(r => r.url === item.url);
    if (result) results.push(result);
  });

  const successCount = results.filter(r => r.success).length;
  const errorCount = results.filter(r => !r.success).length;

  // Save results
  console.log('\n' + '='.repeat(60));
  console.log('Saving results...');

  const summary = await saveScrapedData(results, dataDir);
  await generateSql(results, dataDir);

  // Final summary
  const cacheHits = results.filter(r => r.fromCache).length;
  const networkFetches = results.filter(r => !r.fromCache && !r.error).length;

  console.log('\n' + '='.repeat(60));
  console.log('Scraping Complete!');
  console.log('='.repeat(60));
  console.log(`Total pages: ${results.length}`);
  console.log(`Successful: ${successCount}`);
  console.log(`Failed: ${errorCount}`);
  console.log('');
  console.log('Cache statistics:');
  console.log(`  Cache hits: ${cacheHits}`);
  console.log(`  Network fetches: ${networkFetches}`);
  console.log(`  Cache directory: ${cacheDir}`);
  console.log('');
  console.log('Content extracted:');
  for (const [type, count] of Object.entries(summary.counts)) {
    if (count > 0) console.log(`  ${type}: ${count}`);
  }
  console.log(`\nOutput saved to: ${dataDir}`);

  // Update state
  await saveState({
    ...await loadState(),
    lastRun: {
      timestamp: new Date().toISOString(),
      mode: options.mode,
      summary,
    },
  });
}

// CLI entry point
main().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});
