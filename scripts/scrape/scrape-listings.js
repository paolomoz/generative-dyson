#!/usr/bin/env node
/**
 * Dyson Product Listing Page Scraper
 *
 * Scrapes product listing pages to extract product card images.
 * These are the hero product images shown in category grids (with accessories).
 *
 * Usage:
 *   node scripts/scrape/scrape-listings.js
 *   node scripts/scrape/scrape-listings.js --url="https://www.dyson.co.uk/vacuum-cleaners/cordless"
 *   node scripts/scrape/scrape-listings.js --output=./data/listings.json
 */

import { chromium } from 'playwright';
import fs from 'fs/promises';
import path from 'path';
import { config } from './config.js';
import { extractListing, validateListing, toProductImageRecords } from './extractors/listing-extractor.js';

// Default listing URLs to scrape
const LISTING_URLS = [
  'https://www.dyson.co.uk/vacuum-cleaners/cordless',
  'https://www.dyson.co.uk/vacuum-cleaners/upright',
  'https://www.dyson.co.uk/vacuum-cleaners/cylinder',
  'https://www.dyson.co.uk/vacuum-cleaners/robot',
  'https://www.dyson.co.uk/hair-care/hair-dryers',
  'https://www.dyson.co.uk/hair-care/straighteners',
  'https://www.dyson.co.uk/hair-care/stylers',
  'https://www.dyson.co.uk/air-treatment/purifiers',
  'https://www.dyson.co.uk/air-treatment/fans',
  'https://www.dyson.co.uk/air-treatment/heaters',
];

// Parse command line arguments
function parseArgs() {
  const args = process.argv.slice(2);
  const options = {
    url: null,
    output: './scripts/scrape/extracted/listings.json',
    verbose: false,
  };

  for (const arg of args) {
    if (arg.startsWith('--url=')) {
      options.url = arg.split('=')[1];
    } else if (arg.startsWith('--output=')) {
      options.output = arg.split('=')[1];
    } else if (arg === '--verbose' || arg === '-v') {
      options.verbose = true;
    }
  }

  return options;
}

/**
 * Wait for product cards to load
 */
async function waitForProducts(page) {
  // Wait for any of these selectors that indicate product grid is loaded
  const productSelectors = [
    'a[href*="/vacuum-cleaners/"][href*="/"] h2',
    'a[href*="/hair-care/"][href*="/"] h2',
    'a[href*="/air-treatment/"][href*="/"] h2',
    'a[href*="/floor-cleaners/"][href*="/"] h2',
  ];

  for (const selector of productSelectors) {
    try {
      await page.waitForSelector(selector, { timeout: 10000 });
      console.log(`  Products detected with: ${selector.substring(0, 40)}...`);
      return true;
    } catch {
      // Try next selector
    }
  }

  return false;
}

/**
 * Scroll page to load all lazy-loaded content
 */
async function scrollToLoadAll(page) {
  // First, wait for initial content to load
  await page.waitForTimeout(3000);

  // Scroll through the page to trigger lazy loading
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
          // Scroll back to top then to middle where products typically are
          window.scrollTo(0, 0);
          setTimeout(() => {
            window.scrollTo(0, document.body.scrollHeight / 3);
            resolve();
          }, 1000);
        }
      }, 150); // Slower scroll to allow lazy load
    });
  });

  // Wait longer for lazy-loaded images and content
  await page.waitForTimeout(4000);
}

/**
 * Dismiss cookie consent if present
 */
async function dismissCookies(page) {
  const selectors = [
    '#onetrust-accept-btn-handler',
    '[data-testid="cookie-accept"]',
    'button:has-text("Accept all")',
    'button:has-text("Accept cookies")',
  ];

  for (const selector of selectors) {
    try {
      const button = await page.$(selector);
      if (button) {
        await button.click();
        await page.waitForTimeout(500);
        break;
      }
    } catch {
      // Ignore
    }
  }
}

/**
 * Scrape a single listing page
 */
async function scrapeListing(page, url, options) {
  console.log(`\nScraping: ${url}`);

  try {
    await page.goto(url, {
      waitUntil: 'domcontentloaded',
      timeout: 60000,  // Longer timeout for initial load
    });

    await page.waitForTimeout(3000);
    await dismissCookies(page);

    // Wait for product cards to appear
    const productsFound = await waitForProducts(page);
    if (!productsFound) {
      console.log('  Warning: No product selectors found, continuing anyway...');
    }

    await scrollToLoadAll(page);

    const listing = await extractListing(page, url);
    const validation = validateListing(listing);

    console.log(`  Found ${listing.products.length} products`);

    if (validation.warnings.length > 0 && options.verbose) {
      console.log(`  Warnings: ${validation.warnings.slice(0, 3).join(', ')}`);
    }

    return { listing, validation, success: true };
  } catch (error) {
    console.error(`  Error: ${error.message}`);
    return { listing: null, validation: null, success: false, error: error.message };
  }
}

/**
 * Main function
 */
async function main() {
  const options = parseArgs();

  console.log('='.repeat(60));
  console.log('Dyson Product Listing Scraper');
  console.log('='.repeat(60));

  const urls = options.url ? [options.url] : LISTING_URLS;
  console.log(`Scraping ${urls.length} listing page(s)...`);

  const browser = await chromium.launch({
    headless: config.browser.headless,
    args: ['--disable-http2', '--disable-blink-features=AutomationControlled'],
  });

  const context = await browser.newContext({
    userAgent: config.browser.userAgent,
    viewport: config.browser.viewport,
    locale: 'en-GB',
  });

  const page = await context.newPage();
  context.setDefaultTimeout(config.browser.navigationTimeout);

  // Warmup: Navigate to homepage first to establish cookies/session
  console.log('\nWarming up browser session...');
  try {
    await page.goto('https://www.dyson.co.uk/', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(2000);
    await dismissCookies(page);
    console.log('  Browser ready.\n');
  } catch (e) {
    console.log(`  Warmup warning: ${e.message}\n`);
  }

  const results = {
    listings: [],
    allProducts: [],
    productImages: [],
    errors: [],
  };

  for (const url of urls) {
    const { listing, validation, success, error } = await scrapeListing(page, url, options);

    if (success && listing) {
      results.listings.push({
        url,
        pageTitle: listing.pageTitle,
        productCount: listing.products.length,
        extractedAt: listing.extractedAt,
      });

      // Collect all products
      for (const product of listing.products) {
        // Check if we already have this product (avoid duplicates)
        const existing = results.allProducts.find(p => p.sku === product.sku);
        if (!existing) {
          results.allProducts.push(product);
        }
      }

      // Collect product images
      const imageRecords = toProductImageRecords(listing);
      for (const img of imageRecords) {
        const existing = results.productImages.find(i => i.sku === img.sku);
        if (!existing) {
          results.productImages.push(img);
        }
      }
    } else {
      results.errors.push({ url, error });
    }

    // Rate limiting - longer delay between pages for stability
    await page.waitForTimeout(3000);
  }

  await browser.close();

  // Ensure output directory exists
  const outputDir = path.dirname(options.output);
  await fs.mkdir(outputDir, { recursive: true });

  // Save full results
  await fs.writeFile(options.output, JSON.stringify(results, null, 2));

  // Save product images separately for easy D1 import
  const imagesPath = options.output.replace('.json', '-images.json');
  await fs.writeFile(imagesPath, JSON.stringify(results.productImages, null, 2));

  // Save SQL for D1 import
  const sqlPath = options.output.replace('.json', '-images.sql');
  const sqlStatements = results.productImages.map(img => {
    const escape = (s) => s?.replace(/'/g, "''") || '';
    return `INSERT OR REPLACE INTO product_images (sku, image_url, image_type, alt_text, sort_order)
VALUES ('${escape(img.sku)}', '${escape(img.image_url)}', '${escape(img.image_type)}', '${escape(img.alt_text)}', ${img.sort_order});`;
  });
  await fs.writeFile(sqlPath, sqlStatements.join('\n\n'));

  // Print summary
  console.log('\n' + '='.repeat(60));
  console.log('SCRAPING COMPLETE');
  console.log('='.repeat(60));
  console.log(`Listings scraped:    ${results.listings.length}`);
  console.log(`Products found:      ${results.allProducts.length}`);
  console.log(`Product images:      ${results.productImages.length}`);
  console.log(`Errors:              ${results.errors.length}`);
  console.log('');
  console.log(`Output saved to: ${options.output}`);
  console.log(`Images JSON:     ${imagesPath}`);
  console.log(`Images SQL:      ${sqlPath}`);

  // Sample output
  if (results.productImages.length > 0) {
    console.log('\nSample product images:');
    for (const img of results.productImages.slice(0, 5)) {
      console.log(`  ${img.sku}: ${img.image_url?.substring(0, 60)}...`);
    }
  }

  return results;
}

main().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});
