/**
 * Product Listing Page Extractor
 *
 * Extracts product card data from listing pages like /vacuum-cleaners/cordless
 * Captures product images as shown on product cards (with accessories)
 */

import { config } from '../config.js';

/**
 * Extract product cards from a listing page
 * @param {import('playwright').Page} page - Playwright page instance
 * @param {string} url - The page URL
 * @returns {Promise<Object>} - Extracted listing data with product cards
 */
export async function extractListing(page, url) {
  const listing = await page.evaluate(({ url }) => {
    const products = [];
    const seenUrls = new Set();

    // Dyson uses a list structure for product grids
    // Look for links that are product detail pages with both image and heading
    const allLinks = document.querySelectorAll('a[href]');

    // Product URL patterns for different categories
    const productUrlPatterns = [
      /\/vacuum-cleaners\/(?:cordless|upright|cylinder|robot|wet-dry|handhelds)\/[^/]+\/[^/]+/,
      /\/hair-care\/(?:hair-dryers|straighteners|stylers)\/[^/]+\/[^/]+/,
      /\/air-treatment\/(?:purifiers|fans|heaters|humidifiers)\/[^/]+\/[^/]+/,
      /\/lighting\/[^/]+\/[^/]+/,
      /\/floorcare\/[^/]+\/[^/]+/,
      /\/floor-cleaners\/[^/]+\/[^/]+/,
    ];

    // Filter to product links that have both image and title
    const cards = [...allLinks].filter(link => {
      const href = link.getAttribute('href') || link.href || '';

      // Must match a product URL pattern
      const isProductUrl = productUrlPatterns.some(pattern => pattern.test(href));
      if (!isProductUrl) return false;

      // Must have an image (product card image)
      const hasImage = link.querySelector('img') !== null;
      if (!hasImage) return false;

      // Must have a heading (h2 or h3) with product name
      const hasHeading = link.querySelector('h2, h3') !== null;
      if (!hasHeading) return false;

      // Skip if we've already seen this URL (dedup)
      if (seenUrls.has(href)) return false;
      seenUrls.add(href);

      return true;
    });

    for (const card of cards) {
      try {
        // card is already the <a> element
        const href = card.getAttribute('href') || card.href;
        if (!href || href === '#') continue;

        // Extract product image - the main product card image
        const img = card.querySelector('img');
        const imageUrl = img?.src || img?.getAttribute('data-src') || img?.getAttribute('data-lazy-src');
        const imageAlt = img?.alt || '';

        // Get product name
        const nameEl = card.querySelector('h2, h3, .product-name, .product-title, [class*="title"]');
        const name = nameEl?.textContent?.trim() || imageAlt || '';

        // Get price - search in card text for £ price pattern
        let price = null;
        let originalPrice = null;
        const cardText = card.textContent || '';
        const priceMatches = cardText.match(/£([\d,]+(?:\.\d{2})?)/g);
        if (priceMatches && priceMatches.length > 0) {
          // First price is usually current price
          price = parseFloat(priceMatches[0].replace('£', '').replace(',', ''));
          // Second price might be "was" price
          if (priceMatches.length > 1 && cardText.includes('Was')) {
            originalPrice = parseFloat(priceMatches[1].replace('£', '').replace(',', ''));
          }
        }

        // Extract SKU from URL
        let sku = null;
        const urlMatch = href.match(/\/([^\/]+)\/?$/);
        if (urlMatch) {
          sku = urlMatch[1].toUpperCase().replace(/-/g, '_');
        }

        // Get badge/tag (NEW, Latest technology, Only at Dyson, etc.)
        let badge = null;
        const badgePatterns = ['Latest technology', 'Only at Dyson', 'NEW'];
        for (const pattern of badgePatterns) {
          if (cardText.includes(pattern)) {
            badge = pattern;
            break;
          }
        }

        // Get rating if present - look for pattern like "4.6 /5" or "4.6/5"
        let rating = null;
        let ratingCount = null;
        const ratingMatch = cardText.match(/(\d+\.?\d*)\s*\/\s*5/);
        if (ratingMatch) {
          rating = parseFloat(ratingMatch[1]);
        }
        // Rating count is usually in parentheses like "(17310)"
        const countMatch = cardText.match(/\((\d+)\)\s*$/m);
        if (countMatch) {
          ratingCount = parseInt(countMatch[1]);
        }

        // Get features list
        const features = [];
        card.querySelectorAll('li, .feature, [class*="feature"]').forEach(el => {
          const text = el.textContent?.trim();
          if (text && text.length > 5 && text.length < 200) {
            features.push(text);
          }
        });

        // Get available colors/variants from swatches
        const colors = [];
        card.querySelectorAll('[class*="swatch"], [class*="color"], .variant-option').forEach(el => {
          const color = el.getAttribute('title') ||
                       el.getAttribute('aria-label') ||
                       el.getAttribute('data-color') ||
                       el.textContent?.trim();
          if (color && color.length < 50) {
            colors.push(color);
          }
        });

        // Determine if in stock
        const inStock = !card.textContent?.toLowerCase().includes('out of stock');

        // Determine category from URL
        let category = 'general';
        if (url.includes('vacuum') || url.includes('floor-care')) category = 'vacuum';
        else if (url.includes('air-treatment') || url.includes('purifier')) category = 'air';
        else if (url.includes('hair-care') || url.includes('hair')) category = 'hair';
        else if (url.includes('lighting')) category = 'lighting';

        // Only add if we have minimum data
        if (name || sku) {
          products.push({
            sku,
            name,
            price,
            originalPrice,
            badge,
            rating,
            ratingCount,
            features: features.slice(0, 5),
            colors,
            inStock,
            category,
            productUrl: href.startsWith('http') ? href : `https://www.dyson.co.uk${href}`,
            image: {
              url: imageUrl,
              alt: imageAlt,
              type: 'card', // This is the product card image
            },
          });
        }
      } catch (e) {
        // Skip problematic cards
        console.error('Error extracting card:', e);
      }
    }

    // Get page info
    const pageTitle = document.querySelector('h1')?.textContent?.trim() ||
                     document.title?.split('|')[0]?.trim();
    const totalCount = document.querySelector('[class*="count"], [class*="results"]')?.textContent?.match(/(\d+)/)?.[1];

    return {
      pageTitle,
      totalProducts: totalCount ? parseInt(totalCount) : products.length,
      products,
      sourceUrl: url,
      extractedAt: new Date().toISOString(),
    };
  }, { url });

  return listing;
}

/**
 * Validate extracted listing data
 * @param {Object} listing - Extracted listing
 * @returns {Object} - Validation result
 */
export function validateListing(listing) {
  const errors = [];
  const warnings = [];

  if (!listing.products || listing.products.length === 0) {
    errors.push('No products extracted from listing');
  }

  for (const product of (listing.products || [])) {
    if (!product.name && !product.sku) {
      warnings.push(`Product missing name and SKU`);
    }
    if (!product.image?.url) {
      warnings.push(`Product ${product.name || product.sku} missing image`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    productCount: listing.products?.length || 0,
  };
}

/**
 * Convert listing products to product_images records
 * @param {Object} listing - Extracted listing
 * @returns {Array<Object>} - Database-ready image records
 */
export function toProductImageRecords(listing) {
  const records = [];

  for (const product of (listing.products || [])) {
    if (product.image?.url && product.sku) {
      records.push({
        sku: product.sku,
        image_url: product.image.url,
        image_type: 'card', // Product card image (with accessories)
        alt_text: product.image.alt || product.name || '',
        sort_order: 0, // Primary image
      });
    }
  }

  return records;
}

/**
 * Convert listing to basic product records (for upsert)
 * @param {Object} listing - Extracted listing
 * @returns {Array<Object>} - Database-ready product records
 */
export function toProductRecords(listing) {
  return (listing.products || []).map(product => ({
    sku: product.sku,
    name: product.name,
    category: product.category,
    price: product.price,
    in_stock: product.inStock,
    badge: product.badge,
    rating: product.rating,
    rating_count: product.ratingCount,
    features: JSON.stringify(product.features),
    colors: JSON.stringify(product.colors),
    product_url: product.productUrl,
    source_url: listing.sourceUrl,
    extracted_at: listing.extractedAt,
  }));
}

export default {
  extractListing,
  validateListing,
  toProductImageRecords,
  toProductRecords,
};
