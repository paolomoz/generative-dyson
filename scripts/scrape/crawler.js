/**
 * Dyson UK Website Crawler
 *
 * Discovers URLs from sitemap.xml and builds a queue of pages to scrape.
 * Filters for UK English content only.
 */

import { chromium } from 'playwright';
import { config, classifyUrl, isAllowedUrl } from './config.js';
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
  // So ./scripts/scrape/extracted should become just ./extracted relative to script
  const normalized = configPath.replace(/^\.\/scripts\/scrape\//, './');
  return path.resolve(__dirname, normalized);
}

/**
 * Generate cache path for sitemap XML
 */
function getSitemapCachePath(url) {
  const urlHash = crypto.createHash('md5').update(url).digest('hex').slice(0, 8);
  const safeName = new URL(url).pathname.replace(/[^a-z0-9]/gi, '_').slice(0, 50) || 'sitemap';
  const cacheDir = resolveConfigPath(config.output.cacheDir);
  return path.join(cacheDir, `sitemap_${safeName}_${urlHash}.xml`);
}

/**
 * Get cached sitemap if available and fresh
 */
async function getCachedSitemap(url) {
  if (!config.cache.enabled) return null;

  const cachePath = getSitemapCachePath(url);
  try {
    const stat = await fs.stat(cachePath);
    const ageHours = (Date.now() - stat.mtimeMs) / (1000 * 60 * 60);

    if (ageHours < config.cache.maxAgeHours) {
      const content = await fs.readFile(cachePath, 'utf-8');
      console.log(`  [CACHE HIT] Sitemap: ${url}`);
      return content;
    }
  } catch {
    // Cache miss
  }
  return null;
}

/**
 * Save sitemap to cache
 */
async function cacheSitemap(url, content) {
  if (!config.cache.enabled) return;

  const cachePath = getSitemapCachePath(url);
  await fs.mkdir(path.dirname(cachePath), { recursive: true });
  await fs.writeFile(cachePath, content);
  console.log(`  [CACHED] Sitemap saved: ${cachePath}`);
}

/**
 * Fetch XML content using Playwright (bypasses bot detection)
 * @param {import('playwright').Page} page - Playwright page instance (can be null if using cache)
 * @param {string} url - URL to fetch
 * @param {number} timeout - Timeout in ms (default: sitemapTimeout from config)
 * @param {boolean} forceRefresh - Skip cache and re-fetch
 * @returns {Promise<string>} - XML content
 */
async function fetchXmlWithPlaywright(page, url, timeout = config.browser.sitemapTimeout, forceRefresh = false) {
  // Check cache first
  if (!forceRefresh) {
    const cached = await getCachedSitemap(url);
    if (cached) return cached;
  }

  console.log(`  Fetching: ${url} (timeout: ${timeout}ms)`);

  await page.goto(url, {
    waitUntil: 'domcontentloaded',  // Faster than networkidle for XML
    timeout,
  });

  // Get the raw content (XML is displayed as text in browser)
  const content = await page.content();

  // Extract XML from the page - browser wraps it in HTML
  // Try to get the pre-formatted text or the raw body
  const xmlContent = await page.evaluate(() => {
    // If browser rendered XML, it's usually in a <pre> or the body
    const pre = document.querySelector('pre');
    if (pre) return pre.textContent;

    // Otherwise get body text
    return document.body?.innerText || document.documentElement?.outerHTML;
  });

  const result = xmlContent || content;

  // Cache the sitemap
  await cacheSitemap(url, result);

  return result;
}

/**
 * Parse sitemap XML and extract URLs
 * @param {string} xml - XML content
 * @returns {Array<{url: string, lastmod?: string}>}
 */
function parseSitemap(xml) {
  const urls = [];

  // Parse sitemap index (contains links to other sitemaps)
  const sitemapMatches = xml.matchAll(/<sitemap>\s*<loc>([^<]+)<\/loc>(?:\s*<lastmod>([^<]+)<\/lastmod>)?/g);
  for (const match of sitemapMatches) {
    urls.push({
      url: match[1].trim(),
      lastmod: match[2]?.trim(),
      isSitemap: true,
    });
  }

  // Parse URL entries
  const urlMatches = xml.matchAll(/<url>\s*<loc>([^<]+)<\/loc>(?:\s*<lastmod>([^<]+)<\/lastmod>)?/g);
  for (const match of urlMatches) {
    urls.push({
      url: match[1].trim(),
      lastmod: match[2]?.trim(),
      isSitemap: false,
    });
  }

  return urls;
}

/**
 * Crawl all sitemaps and collect URLs (uses Playwright to bypass bot detection)
 * @returns {Promise<Map<string, {url: string, type: string, lastmod?: string}>>}
 */
export async function discoverUrls() {
  console.log('Starting URL discovery from sitemap...');
  console.log('(Using Playwright to bypass bot detection)');

  const discoveredUrls = new Map();
  const sitemapsToProcess = [config.sitemapUrl];
  const processedSitemaps = new Set();

  // Launch browser for sitemap fetching
  const browser = await chromium.launch({
    headless: config.browser.headless,
    args: [
      '--disable-http2',  // Force HTTP/1.1 to avoid protocol errors
      '--disable-blink-features=AutomationControlled',  // Hide automation
    ],
  });

  try {
    const context = await browser.newContext({
      userAgent: config.browser.userAgent,
      viewport: config.browser.viewport,
      locale: 'en-GB',
      timezoneId: 'Europe/London',
      // Bypass some bot detection
      bypassCSP: true,
      extraHTTPHeaders: {
        'Accept-Language': 'en-GB,en;q=0.9',
      },
    });

    // Set default timeout for all operations
    context.setDefaultTimeout(config.browser.navigationTimeout);

    const page = await context.newPage();

    while (sitemapsToProcess.length > 0) {
      const sitemapUrl = sitemapsToProcess.pop();

      if (processedSitemaps.has(sitemapUrl)) {
        continue;
      }
      processedSitemaps.add(sitemapUrl);

      console.log(`Processing sitemap: ${sitemapUrl}`);

      try {
        const xml = await fetchXmlWithPlaywright(page, sitemapUrl);
        const entries = parseSitemap(xml);

        console.log(`  Found ${entries.length} entries`);

        for (const entry of entries) {
          if (entry.isSitemap) {
            // Add child sitemap to queue
            sitemapsToProcess.push(entry.url);
            console.log(`  -> Queued child sitemap: ${entry.url}`);
          } else {
            // Process URL
            if (!isAllowedUrl(entry.url)) {
              continue;
            }

            const pageType = classifyUrl(entry.url);
            if (pageType) {
              discoveredUrls.set(entry.url, {
                url: entry.url,
                type: pageType,
                lastmod: entry.lastmod,
              });
            }
          }
        }

        // Rate limiting between sitemap fetches
        await new Promise(resolve => setTimeout(resolve, 1000));
      } catch (error) {
        console.error(`Error processing sitemap ${sitemapUrl}:`, error.message);
      }
    }
  } finally {
    await browser.close();
  }

  console.log(`Discovered ${discoveredUrls.size} URLs from sitemaps`);
  return discoveredUrls;
}

/**
 * Crawl website by following links (fallback if sitemap incomplete)
 * @param {string} startUrl - Starting URL
 * @param {number} maxDepth - Maximum crawl depth
 * @returns {Promise<Map<string, {url: string, type: string}>>}
 */
export async function crawlLinks(startUrl = config.baseUrl + '/en', maxDepth = 3) {
  console.log(`Starting link crawl from ${startUrl}...`);

  const discoveredUrls = new Map();
  const visited = new Set();
  const queue = [{ url: startUrl, depth: 0 }];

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

    // Set default timeout
    context.setDefaultTimeout(config.browser.navigationTimeout);

    const page = await context.newPage();

    while (queue.length > 0 && discoveredUrls.size < config.limits.maxPages) {
      const { url, depth } = queue.shift();

      if (visited.has(url) || depth > maxDepth) {
        continue;
      }
      visited.add(url);

      console.log(`Crawling [depth=${depth}]: ${url} (timeout: ${config.browser.navigationTimeout}ms)`);

      try {
        await page.goto(url, {
          waitUntil: 'domcontentloaded',
          timeout: config.browser.navigationTimeout,
        });

        // Classify current page
        const pageType = classifyUrl(url);
        if (pageType) {
          discoveredUrls.set(url, { url, type: pageType });
        }

        // Extract links if not at max depth
        if (depth < maxDepth) {
          const links = await page.evaluate(() => {
            return Array.from(document.querySelectorAll('a[href]'))
              .map(a => a.href)
              .filter(href => href.startsWith('http'));
          });

          for (const link of links) {
            if (isAllowedUrl(link) && !visited.has(link)) {
              queue.push({ url: link, depth: depth + 1 });
            }
          }
        }

        // Rate limiting
        await new Promise(resolve =>
          setTimeout(resolve, 1000 / config.rateLimit.requestsPerSecond)
        );
      } catch (error) {
        console.error(`Error crawling ${url}:`, error.message);
      }
    }
  } finally {
    await browser.close();
  }

  console.log(`Crawled ${discoveredUrls.size} URLs via links`);
  return discoveredUrls;
}

/**
 * Load previously saved crawl state
 * @returns {Promise<Object|null>}
 */
export async function loadState() {
  try {
    const stateFile = resolveConfigPath(config.output.stateFile);
    const content = await fs.readFile(stateFile, 'utf-8');
    return JSON.parse(content);
  } catch {
    return null;
  }
}

/**
 * Save crawl state for resume capability
 * @param {Object} state - State to save
 */
export async function saveState(state) {
  const stateFile = resolveConfigPath(config.output.stateFile);
  await fs.mkdir(path.dirname(stateFile), { recursive: true });
  await fs.writeFile(stateFile, JSON.stringify(state, null, 2));
}

/**
 * Build URL queue with prioritization
 * @param {Map} urls - Discovered URLs
 * @returns {Array} - Prioritized URL queue
 */
export function buildQueue(urls) {
  const queue = Array.from(urls.values());

  // Priority order: products > support > faq > guide > accessory > technology
  const priority = {
    product: 1,
    support: 2,
    faq: 3,
    guide: 4,
    accessory: 5,
    technology: 6,
  };

  queue.sort((a, b) => (priority[a.type] || 99) - (priority[b.type] || 99));

  // Apply limits per type
  const counts = {};
  const limited = queue.filter(item => {
    const limit = config.limits[`max${item.type.charAt(0).toUpperCase() + item.type.slice(1)}Pages`];
    // If limit is explicitly 0, skip all of this type
    if (limit === 0) return false;
    // If no limit defined, allow all
    if (limit === undefined) return true;
    // Otherwise apply the limit
    counts[item.type] = (counts[item.type] || 0) + 1;
    return counts[item.type] <= limit;
  });

  return limited;
}

/**
 * Generate an HTML review file for discovered URLs
 * @param {Array} queue - URL queue
 * @param {Object} typeCounts - Counts by type
 * @param {string} outputPath - Path to save HTML file
 */
async function generateReviewHtml(queue, typeCounts, outputPath) {
  const groupedByType = {};
  for (const item of queue) {
    if (!groupedByType[item.type]) {
      groupedByType[item.type] = [];
    }
    groupedByType[item.type].push(item);
  }

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Sitemap Discovery Review - ${new Date().toISOString()}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      max-width: 1400px;
      margin: 0 auto;
      padding: 20px;
      background: #f5f5f5;
    }
    h1 { color: #333; border-bottom: 2px solid #6366f1; padding-bottom: 10px; }
    h2 {
      color: #6366f1;
      margin-top: 30px;
      position: sticky;
      top: 0;
      background: #f5f5f5;
      padding: 10px 0;
      z-index: 10;
    }
    .summary {
      background: white;
      padding: 20px;
      border-radius: 8px;
      box-shadow: 0 2px 4px rgba(0,0,0,0.1);
      margin-bottom: 20px;
    }
    .summary-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
      gap: 15px;
      margin-top: 15px;
    }
    .summary-card {
      background: #f0f0ff;
      padding: 15px;
      border-radius: 6px;
      text-align: center;
    }
    .summary-card .count { font-size: 2em; font-weight: bold; color: #6366f1; }
    .summary-card .label { color: #666; font-size: 0.9em; }
    .url-list {
      background: white;
      border-radius: 8px;
      box-shadow: 0 2px 4px rgba(0,0,0,0.1);
      overflow: hidden;
    }
    .url-item {
      padding: 12px 15px;
      border-bottom: 1px solid #eee;
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .url-item:last-child { border-bottom: none; }
    .url-item:hover { background: #f9f9ff; }
    .url-item a {
      color: #333;
      text-decoration: none;
      word-break: break-all;
      flex: 1;
    }
    .url-item a:hover { color: #6366f1; text-decoration: underline; }
    .url-item .lastmod {
      color: #999;
      font-size: 0.85em;
      white-space: nowrap;
    }
    .badge {
      background: #6366f1;
      color: white;
      padding: 2px 8px;
      border-radius: 4px;
      font-size: 0.75em;
      white-space: nowrap;
    }
    .type-product .badge { background: #10b981; }
    .type-support .badge { background: #f59e0b; }
    .type-faq .badge { background: #8b5cf6; }
    .type-guide .badge { background: #3b82f6; }
    .type-accessory .badge { background: #ec4899; }
    .type-technology .badge { background: #14b8a6; }
    .type-listing .badge { background: #f97316; }
    .limits-note {
      background: #fef3c7;
      border: 1px solid #f59e0b;
      padding: 15px;
      border-radius: 6px;
      margin-top: 10px;
    }
    .limits-note strong { color: #b45309; }
    .timestamp { color: #999; font-size: 0.9em; }
  </style>
</head>
<body>
  <h1>🔍 Sitemap Discovery Review</h1>
  <p class="timestamp">Generated: ${new Date().toLocaleString()}</p>

  <div class="summary">
    <h3>Summary</h3>
    <div class="summary-grid">
      <div class="summary-card">
        <div class="count">${queue.length}</div>
        <div class="label">Total URLs</div>
      </div>
      ${Object.entries(typeCounts).map(([type, count]) => `
      <div class="summary-card">
        <div class="count">${count}</div>
        <div class="label">${type}</div>
      </div>
      `).join('')}
    </div>
    <div class="limits-note">
      <strong>Note:</strong> These URLs have been filtered by configured limits:
      <ul>
        <li>Max product pages: ${config.limits.maxProductPages}</li>
        <li>Max support pages: ${config.limits.maxSupportPages}</li>
        <li>Max FAQ pages: ${config.limits.maxFaqPages}</li>
        <li>Max total pages: ${config.limits.maxPages}</li>
      </ul>
    </div>
  </div>

  ${Object.entries(groupedByType).map(([type, items]) => `
  <h2 class="type-${type}">${type.charAt(0).toUpperCase() + type.slice(1)} (${items.length})</h2>
  <div class="url-list">
    ${items.map(item => `
    <div class="url-item type-${type}">
      <span class="badge">${type}</span>
      <a href="${item.url}" target="_blank">${item.url}</a>
      ${item.lastmod ? `<span class="lastmod">${item.lastmod}</span>` : ''}
    </div>
    `).join('')}
  </div>
  `).join('')}

  <script>
    // Add click-to-copy functionality
    document.querySelectorAll('.url-item a').forEach(a => {
      a.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        navigator.clipboard.writeText(a.href);
        alert('URL copied to clipboard!');
      });
    });
  </script>
</body>
</html>`;

  await fs.writeFile(outputPath, html);
  return outputPath;
}

/**
 * Main crawler entry point
 * @param {Object} options - CLI options
 * @param {boolean} options.discoverOnly - Only discover URLs, don't prepare for scraping
 */
export async function main(options = {}) {
  const discoverOnly = options.discoverOnly || false;

  console.log('='.repeat(60));
  console.log('Dyson UK Website Crawler');
  console.log(discoverOnly ? '(Discovery Mode - Review Only)' : '');
  console.log('='.repeat(60));

  // Check for resume state (skip in discover-only mode)
  if (!discoverOnly) {
    const savedState = await loadState();
    if (savedState?.discoveredUrls) {
      console.log(`Resuming from saved state with ${savedState.discoveredUrls.length} URLs`);
      return savedState;
    }
  }

  // Discover URLs from sitemap
  const urls = await discoverUrls();

  // If sitemap didn't yield enough URLs, supplement with link crawling
  if (urls.size < 50 && !discoverOnly) {
    console.log('Sitemap yielded few URLs, supplementing with link crawling...');
    const crawledUrls = await crawlLinks();
    for (const [url, data] of crawledUrls) {
      if (!urls.has(url)) {
        urls.set(url, data);
      }
    }
  }

  // Build prioritized queue
  const queue = buildQueue(urls);

  // Summary
  const typeCounts = {};
  for (const item of queue) {
    typeCounts[item.type] = (typeCounts[item.type] || 0) + 1;
  }

  console.log('\nURL Discovery Summary:');
  console.log('-'.repeat(40));
  for (const [type, count] of Object.entries(typeCounts)) {
    console.log(`  ${type}: ${count} pages`);
  }
  console.log(`  Total: ${queue.length} pages`);

  // In discover-only mode, generate HTML review file
  if (discoverOnly) {
    const extractedDir = resolveConfigPath(config.output.extractedDir);
    const reviewPath = path.join(extractedDir, 'sitemap-review.html');
    await fs.mkdir(extractedDir, { recursive: true });
    await generateReviewHtml(queue, typeCounts, reviewPath);
    console.log(`\n✅ Review file saved to: ${reviewPath}`);
    console.log('Open this file in a browser to review URLs before scraping.');
    return { reviewPath, queue, typeCounts };
  }

  // Save state
  const state = {
    discoveredUrls: queue,
    typeCounts,
    timestamp: new Date().toISOString(),
  };
  await saveState(state);

  console.log(`\nState saved to ${resolveConfigPath(config.output.stateFile)}`);

  return state;
}

// CLI entry point
if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const discoverOnly = args.includes('--discover-only') || args.includes('-d');

  if (args.includes('--help') || args.includes('-h')) {
    console.log(`
Dyson UK Website Crawler

Usage: node crawler.js [options]

Options:
  --discover-only, -d   Only fetch sitemap and generate review HTML (no scraping)
  --help, -h            Show this help message

Examples:
  node crawler.js --discover-only   # Fetch sitemap, filter URLs, generate review file
  node crawler.js                   # Full crawl (discovery + prepare state for scraping)
`);
    process.exit(0);
  }

  main({ discoverOnly }).catch(console.error);
}
