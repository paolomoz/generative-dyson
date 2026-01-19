/**
 * Dyson UK Website Scraping Configuration
 *
 * Configuration for crawling dyson.co.uk/en and extracting content
 * for the generative website demo.
 */

export const config = {
  // Base configuration
  baseUrl: 'https://www.dyson.co.uk',
  sitemapUrl: 'https://www.dyson.co.uk/sitemap.xml',
  allowedLocales: ['/en'],  // Only UK English

  // Rate limiting (be respectful)
  rateLimit: {
    requestsPerSecond: 0.5,  // 1 request every 2 seconds
    maxConcurrent: 1,
    retryAttempts: 3,
    retryDelayMs: 5000,
  },

  // Browser configuration
  browser: {
    headless: false,  // Run visible browser to bypass bot detection
    timeout: 30000,           // Default page load timeout
    sitemapTimeout: 15000,    // Shorter timeout for sitemap fetches
    navigationTimeout: 30000, // Timeout for page navigation
    viewport: { width: 1920, height: 1080 },
    // Use a real browser user agent to avoid bot detection
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  },

  // URL patterns for page type classification
  pageTypes: {
    // Product listing pages (category pages with product cards)
    listing: {
      patterns: [
        /\/vacuum-cleaners\/cordless\/?$/,
        /\/vacuum-cleaners\/upright\/?$/,
        /\/vacuum-cleaners\/cylinder\/?$/,
        /\/vacuum-cleaners\/robot\/?$/,
        /\/vacuum-cleaners\/handheld\/?$/,
        /\/vacuum-cleaners\/?$/,
        /\/hair-care\/hair-dryers\/?$/,
        /\/hair-care\/straighteners\/?$/,
        /\/hair-care\/stylers\/?$/,
        /\/hair-care\/?$/,
        /\/air-treatment\/purifiers\/?$/,
        /\/air-treatment\/humidifiers\/?$/,
        /\/air-treatment\/fans\/?$/,
        /\/air-treatment\/heaters\/?$/,
        /\/air-treatment\/?$/,
        /\/lighting\/?$/,
        /\/floorcare\/?$/,
      ],
      excludePatterns: [
        /\?.*$/,  // Query strings (filters, pagination)
      ],
    },
    // Review pages (product reviews - will be merged into parent product)
    review: {
      patterns: [
        /\/vacuum-cleaners\/.+\/reviews\/?$/,
        /\/air-treatment\/.+\/reviews\/?$/,
        /\/hair-care\/.+\/reviews\/?$/,
        /\/lighting\/.+\/reviews\/?$/,
        /\/floorcare\/.+\/reviews\/?$/,
      ],
    },
    // Informational pages (technology, features, overview - NOT purchasable products)
    informational: {
      patterns: [
        /\/overview\/?$/,
        /\/technology\/?$/,
        /\/features\/?$/,
        /\/stories\/?$/,
        /\/how-to-use\/?$/,
        /\/owners\/?$/,
        /\/app\/?$/,
        /\/education\/?$/,
        /\/engineering\/?$/,
        /\/comparison\/?$/,
        /\/thank-you\/?$/,
        /\/legacy\/?$/,
        /\/frequently-asked-questions\/?$/,
        /\/all\/?$/,  // All-variants listing pages
        /\/help-me-choose\/tool\/?$/,
        /\/CADR\/?$/,
        /-overview\d*\/?$/,  // e.g., /dyson-corrale-straightener-overview1
        /-features\/?$/,
        /-technology\/?$/,
        /-performance\/?$/,
        /-app\/?$/,
        /-case-study\/?$/,
        /\/accessories-tools\/?$/,  // Accessory landing pages
        /\/stylists\/professional-accessories\/?$/,
      ],
    },
    // Product detail pages (individual products)
    product: {
      patterns: [
        /\/vacuum-cleaners\/.+\/.+/,
        /\/air-treatment\/.+\/.+/,
        /\/hair-care\/.+\/.+/,
        /\/lighting\/.+\/.+/,
        /\/floorcare\/.+\/.+/,
      ],
      // Exclude listing pages, review pages, and informational pages
      excludePatterns: [
        /\/vacuum-cleaners\/cordless\/?$/,
        /\/vacuum-cleaners\/upright\/?$/,
        /\/vacuum-cleaners\/cylinder\/?$/,
        /\/vacuum-cleaners\/robot\/?$/,
        /\/vacuum-cleaners\/handheld\/?$/,
        /\/vacuum-cleaners\/?$/,
        /\/hair-care\/hair-dryers\/?$/,
        /\/hair-care\/straighteners\/?$/,
        /\/hair-care\/stylers\/?$/,
        /\/hair-care\/?$/,
        /\/air-treatment\/purifiers\/?$/,
        /\/air-treatment\/humidifiers\/?$/,
        /\/air-treatment\/fans\/?$/,
        /\/air-treatment\/heaters\/?$/,
        /\/air-treatment\/?$/,
        /\/lighting\/?$/,
        /\/floorcare\/?$/,
        /\/reviews\/?$/,  // Exclude review pages (handled separately)
        /\?.*$/,  // Query strings (filters, pagination)
        // Informational page patterns
        /\/overview\/?$/,
        /\/technology\/?$/,
        /\/features\/?$/,
        /\/stories\/?$/,
        /\/how-to-use\/?$/,
        /\/owners\/?$/,
        /\/app\/?$/,
        /\/education\/?$/,
        /\/engineering\/?$/,
        /\/comparison\/?$/,
        /\/thank-you\/?$/,
        /\/legacy\/?$/,
        /\/frequently-asked-questions\/?$/,
        /\/all\/?$/,
        /\/help-me-choose\/tool\/?$/,
        /\/CADR\/?$/,
        /-overview\d*\/?$/,
        /-features\/?$/,
        /-technology\/?$/,
        /-performance\/?$/,
        /-app\/?$/,
        /-case-study\/?$/,
        /\/accessories-tools\/?$/,
        /\/stylists\/professional-accessories\/?$/,
      ],
    },
    support: {
      patterns: [
        /\/support\/.+/,
      ],
      excludePatterns: [
        /\/support\/?$/,
        /\/support\/contact/,
        /\/support\/register/,
        /\/support\/journey\/troubleshooting/,  // Skip troubleshooting wizard pages
      ],
    },
    faq: {
      patterns: [
        /\/support\/troubleshooting\/.+/,
        /\/support\/journey\/.+/,
      ],
    },
    guide: {
      patterns: [
        /\/guides?\/.+/,
        /\/how-to\/.+/,
        /\/tips\/.+/,
      ],
    },
    accessory: {
      patterns: [
        /\/accessories\/.+/,
        /\/spare-parts\/.+/,
        /\/replacement\/.+/,
      ],
      excludePatterns: [
        /\/spare-parts\//,  // Skip spare parts pages
      ],
    },
    technology: {
      patterns: [
        /\/technology\/.+/,
        /\/inside-dyson\/.+/,
      ],
    },
  },

  // CSS selectors for content extraction (will be refined during testing)
  selectors: {
    common: {
      title: 'h1, [data-testid="product-title"], .product-title',
      description: '[data-testid="product-description"], .product-description, meta[name="description"]',
      breadcrumb: '[data-testid="breadcrumb"], .breadcrumb, nav[aria-label="breadcrumb"]',
      mainContent: 'main, [role="main"], .main-content, #main',
    },
    product: {
      name: 'h1, [data-testid="product-name"]',
      price: '[data-testid="price"], .price, .product-price',
      sku: '[data-testid="sku"], [data-sku], .sku',
      specs: 'table, .specifications, [data-testid="specifications"]',
      features: '.features, [data-testid="features"], .key-features ul',
      images: '.product-gallery img, [data-testid="product-image"], .hero-image img',
      category: '[data-testid="category"], .category, nav[aria-label="breadcrumb"] a',
      variants: '.variants, [data-testid="variants"], .color-selector',
      inTheBox: '.in-the-box, [data-testid="in-the-box"]',
    },
    support: {
      problemTitle: 'h1, h2, .problem-title',
      solution: '.solution, .answer, .content, article',
      relatedProducts: '.related-products a, [data-testid="related-products"]',
      steps: '.steps, ol, .numbered-list',
    },
    faq: {
      question: '.question, [data-testid="question"], dt, h2, h3',
      answer: '.answer, [data-testid="answer"], dd, .faq-answer',
      category: '.category, [data-testid="faq-category"]',
    },
    accessory: {
      name: 'h1, .accessory-name',
      price: '.price, [data-testid="price"]',
      compatibility: '.compatibility, [data-testid="compatible-with"]',
      partNumber: '.part-number, [data-testid="part-number"]',
    },
    listing: {
      productCard: '[data-testid="product-card"], .product-card, .product-tile',
      productImage: 'img, picture img',
      productName: 'h2, h3, .product-name, .product-title',
      productPrice: '.price, [class*="price"]',
      productBadge: '.badge, .tag, [class*="badge"]',
      productRating: '[class*="rating"], [class*="star"]',
    },
  },

  // Output configuration
  output: {
    dataDir: './scripts/scrape/data',
    stateFile: './scripts/scrape/state.json',
    logsDir: './scripts/scrape/logs',
    cacheDir: './scripts/scrape/cache',  // Local HTML cache
    extractedDir: './scripts/scrape/extracted',  // Extracted JSON data
    exportJson: true,
  },

  // Cache configuration
  cache: {
    enabled: true,
    maxAgeHours: 24 * 7,  // Re-download after 7 days
    saveHtml: true,
    saveScreenshots: false,  // Set true for debugging
  },

  // Limits for demo
  limits: {
    maxPages: 10000,  // Limit for demo, increase for full crawl
    maxProductPages: 5000,
    maxSupportPages: 0,   // Skip support pages
    maxFaqPages: 0,       // Skip FAQ pages (also under /support/)
  },
};

/**
 * Classify a URL into a page type
 * @param {string} url - The URL to classify
 * @returns {string|null} - Page type or null if not recognized
 */
export function classifyUrl(url) {
  const urlPath = new URL(url).pathname;

  for (const [type, typeConfig] of Object.entries(config.pageTypes)) {
    // Check exclude patterns first
    if (typeConfig.excludePatterns?.some(pattern => pattern.test(urlPath))) {
      continue;
    }

    // Check include patterns
    if (typeConfig.patterns.some(pattern => pattern.test(urlPath))) {
      return type;
    }
  }

  return null;
}

/**
 * Check if URL is allowed (UK English only)
 * @param {string} url - The URL to check
 * @returns {boolean}
 */
export function isAllowedUrl(url) {
  try {
    const urlObj = new URL(url);

    // Must be dyson.co.uk
    if (!urlObj.hostname.includes('dyson.co.uk')) {
      return false;
    }

    // Must be English locale or no locale (defaults to EN)
    const path = urlObj.pathname;

    // Exclude other language paths
    const otherLocales = ['/de', '/fr', '/es', '/it', '/nl', '/be', '/at', '/ch'];
    if (otherLocales.some(locale => path.startsWith(locale + '/') || path === locale)) {
      return false;
    }

    // Exclude support and spare-parts pages
    if (path.startsWith('/support') || path.startsWith('/spare-parts')) {
      return false;
    }

    return true;
  } catch {
    return false;
  }
}

export default config;
