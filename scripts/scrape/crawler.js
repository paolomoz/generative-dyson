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

/**
 * Generate cache path for sitemap XML
 */
function getSitemapCachePath(url) {
  const urlHash = crypto.createHash('md5').update(url).digest('hex').slice(0, 8);
  const safeName = new URL(url).pathname.replace(/[^a-z0-9]/gi, '_').slice(0, 50) || 'sitemap';
  return path.join(config.output.cacheDir, `sitemap_${safeName}_${urlHash}.xml`);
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
    const content = await fs.readFile(config.output.stateFile, 'utf-8');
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
  await fs.mkdir(path.dirname(config.output.stateFile), { recursive: true });
  await fs.writeFile(config.output.stateFile, JSON.stringify(state, null, 2));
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
    counts[item.type] = (counts[item.type] || 0) + 1;
    const limit = config.limits[`max${item.type.charAt(0).toUpperCase() + item.type.slice(1)}Pages`];
    return !limit || counts[item.type] <= limit;
  });

  return limited;
}

/**
 * Main crawler entry point
 */
export async function main() {
  console.log('='.repeat(60));
  console.log('Dyson UK Website Crawler');
  console.log('='.repeat(60));

  // Check for resume state
  const savedState = await loadState();
  if (savedState?.discoveredUrls) {
    console.log(`Resuming from saved state with ${savedState.discoveredUrls.length} URLs`);
    return savedState;
  }

  // Discover URLs from sitemap
  const urls = await discoverUrls();

  // If sitemap didn't yield enough URLs, supplement with link crawling
  if (urls.size < 50) {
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

  // Save state
  const state = {
    discoveredUrls: queue,
    typeCounts,
    timestamp: new Date().toISOString(),
  };
  await saveState(state);

  console.log(`\nState saved to ${config.output.stateFile}`);

  return state;
}

// CLI entry point
if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch(console.error);
}
