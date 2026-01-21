/**
 * Product Page Extractor
 *
 * Extracts product information from Dyson product pages.
 * Handles product details, specifications, pricing, images, and support links.
 * Adds customer-focused classification for RAG retrieval.
 */

import { config } from '../config.js';

/**
 * Extract product data from a page
 * @param {import('playwright').Page} page - Playwright page instance
 * @param {string} url - The page URL
 * @returns {Promise<Object>} - Extracted product data
 */
export async function extractProduct(page, url) {
  const selectors = config.selectors.product;
  const commonSelectors = config.selectors.common;

  const product = await page.evaluate(({ selectors, commonSelectors, url }) => {
    // Helper to get text content safely
    const getText = (selector) => {
      const el = document.querySelector(selector);
      return el?.textContent?.trim() || null;
    };

    // Helper to get all text from multiple elements
    const getAllText = (selector) => {
      return Array.from(document.querySelectorAll(selector))
        .map(el => el.textContent?.trim())
        .filter(Boolean);
    };

    // Helper to get attribute
    const getAttr = (selector, attr) => {
      const el = document.querySelector(selector);
      return el?.getAttribute(attr) || null;
    };

    // Helper to get all links matching a pattern
    const getLinks = (pattern) => {
      const links = [];
      document.querySelectorAll('a[href]').forEach(a => {
        const href = a.href || a.getAttribute('href');
        if (href && pattern.test(href)) {
          links.push({
            url: href,
            text: a.textContent?.trim() || '',
          });
        }
      });
      return links;
    };

    // Extract product name - try Dyson-specific selectors first
    const name = getText('.product-hero__line1') ||
                 getText('.product-hero__title') ||
                 getText('[data-testid="product-title"]') ||
                 getText(selectors.name) ||
                 getText('h1');

    // Extract subtitle/tagline
    const subtitle = getText('.product-hero__line2') ||
                    getText('.product-hero__subtitle') ||
                    getText('[data-testid="product-subtitle"]');

    // Extract SKU from URL or data attributes
    let sku = getAttr('[data-sku]', 'data-sku') ||
              getAttr('[data-product-id]', 'data-product-id') ||
              getAttr('[data-product-sku]', 'data-product-sku');

    // Always extract URL slug for image matching (listing pages use this format)
    let urlSlug = null;
    const urlSlugMatch = url.match(/\/([^\/]+)\/?$/);
    if (urlSlugMatch) {
      urlSlug = urlSlugMatch[1].toUpperCase().replace(/-/g, '_');
    }

    // Fall back to URL slug for SKU if no data attribute found
    if (!sku) {
      sku = urlSlug;
    }

    // Extract price - try multiple selectors
    let price = null;
    let originalPrice = null;
    const priceSelectors = [
      'span.price',
      '.price__value',
      '.product-price',
      '[data-testid="price"]',
      selectors.price
    ];
    for (const sel of priceSelectors) {
      const priceEl = document.querySelector(sel);
      if (priceEl) {
        const priceText = priceEl.textContent;
        const priceMatch = priceText?.match(/£([\d,]+(?:\.\d{2})?)/);
        if (priceMatch) {
          price = parseFloat(priceMatch[1].replace(',', ''));
          break;
        }
      }
    }
    // Check for sale/original price
    const origPriceEl = document.querySelector('.price--original, .was-price, [data-testid="original-price"]');
    if (origPriceEl) {
      const origMatch = origPriceEl.textContent?.match(/£([\d,]+(?:\.\d{2})?)/);
      if (origMatch) {
        originalPrice = parseFloat(origMatch[1].replace(',', ''));
      }
    }

    // Extract category from breadcrumb or URL
    let category = 'general';
    let subcategory = null;
    const breadcrumbs = getAllText(commonSelectors.breadcrumb + ' a, .breadcrumb a, nav[aria-label="breadcrumb"] a');
    if (breadcrumbs.length > 1) {
      category = breadcrumbs[1].toLowerCase().replace(/\s+/g, '-');
      if (breadcrumbs.length > 2) {
        subcategory = breadcrumbs[2].toLowerCase().replace(/\s+/g, '-');
      }
    } else {
      // Infer from URL
      if (url.includes('vacuum') || url.includes('floor-care')) category = 'vacuum';
      else if (url.includes('air-treatment') || url.includes('purifier')) category = 'air';
      else if (url.includes('hair-care') || url.includes('hair')) category = 'hair';
      else if (url.includes('lighting') || url.includes('light')) category = 'lighting';
    }

    // Extract description - try multiple sources
    const description = getText('.product-description') ||
                       getText('[data-testid="product-description"]') ||
                       getText(selectors.description) ||
                       getText(commonSelectors.description) ||
                       getAttr('meta[name="description"]', 'content');

    // Extract key benefits/selling points
    const keyBenefits = [];
    const benefitSelectors = [
      '.key-benefit',
      '.product-benefit',
      '.selling-point',
      '[data-testid="benefit"]',
      '.feature-highlight'
    ];
    for (const sel of benefitSelectors) {
      document.querySelectorAll(sel).forEach(el => {
        const text = el.textContent?.trim();
        if (text && text.length > 10 && text.length < 300) {
          keyBenefits.push(text);
        }
      });
    }

    // Extract features from lists
    const features = [];
    const featureEls = document.querySelectorAll(
      selectors.features + ' li, .feature-item, [data-testid="feature"], ' +
      '.product-features li, .feature-list li, .specifications-list li'
    );
    for (const el of featureEls) {
      const text = el.textContent?.trim();
      if (text && text.length > 5 && text.length < 500) {
        features.push(text);
      }
    }

    // Extract specifications from tables and definition lists
    const specs = {};
    const specContainers = document.querySelectorAll(
      selectors.specs + ', .spec-table, [data-testid="specifications"], ' +
      '.product-specifications, .specifications-table, .tech-specs'
    );
    for (const container of specContainers) {
      // Try table rows
      const rows = container.querySelectorAll('tr');
      for (const row of rows) {
        const cells = row.querySelectorAll('td, th');
        if (cells.length >= 2) {
          const key = cells[0].textContent?.trim();
          const value = cells[1].textContent?.trim();
          if (key && value) {
            specs[key.toLowerCase().replace(/\s+/g, '_')] = value;
          }
        }
      }

      // Try definition lists
      const dts = container.querySelectorAll('dt');
      const dds = container.querySelectorAll('dd');
      for (let i = 0; i < Math.min(dts.length, dds.length); i++) {
        const key = dts[i].textContent?.trim();
        const value = dds[i].textContent?.trim();
        if (key && value) {
          specs[key.toLowerCase().replace(/\s+/g, '_')] = value;
        }
      }

      // Try key-value pairs
      container.querySelectorAll('.spec-row, .spec-item').forEach(row => {
        const label = row.querySelector('.spec-label, .spec-key')?.textContent?.trim();
        const value = row.querySelector('.spec-value')?.textContent?.trim();
        if (label && value) {
          specs[label.toLowerCase().replace(/\s+/g, '_')] = value;
        }
      });
    }

    // Extract image URLs
    const images = [];
    const imageEls = document.querySelectorAll(
      selectors.images + ', .gallery img, [data-testid="product-image"], ' +
      '.product-gallery img, .product-image img, picture img'
    );
    for (const img of imageEls) {
      const src = img.src || img.getAttribute('data-src') || img.getAttribute('data-lazy-src');
      if (src && !images.includes(src) && !src.includes('data:image')) {
        images.push(src);
      }
    }

    // Also get hero/main image
    const heroImg = document.querySelector(
      '.hero-image img, .product-hero img, [data-testid="hero-image"], ' +
      '.product-hero__image img, .main-product-image img'
    );
    if (heroImg?.src && !images.includes(heroImg.src)) {
      images.unshift(heroImg.src);
    }

    // Extract "in the box" contents
    const inTheBox = getAllText(
      selectors.inTheBox + ' li, .included-items li, ' +
      '.whats-in-the-box li, [data-testid="in-the-box"] li'
    );

    // Extract variant information (colors, models)
    const variants = [];
    const variantEls = document.querySelectorAll(
      selectors.variants + ' button, .color-option, [data-variant], ' +
      '.variant-selector button, .color-selector button, [data-color]'
    );
    for (const el of variantEls) {
      const variantName = el.getAttribute('aria-label') ||
                         el.getAttribute('title') ||
                         el.getAttribute('data-color') ||
                         el.textContent?.trim();
      if (variantName && !variants.includes(variantName)) {
        variants.push(variantName);
      }
    }

    // Extract series from name or URL
    let series = null;
    const seriesPatterns = [
      /V(\d+)/i,
      /Gen(\d+)/i,
      /Supersonic/i,
      /Airwrap/i,
      /Corrale/i,
      /Purifier/i,
      /Humidify/i,
      /Lightcycle/i,
      /Airstrait/i,
      /Detect/i,
      /Outsize/i,
      /Ball/i,
      /Big Ball/i,
      /Cinetic/i,
    ];
    for (const pattern of seriesPatterns) {
      const match = (name || url).match(pattern);
      if (match) {
        series = match[0].toUpperCase();
        break;
      }
    }

    // === FAQs ===
    const faqs = [];
    // Dyson uses Schema.org FAQ markup inside accordions
    document.querySelectorAll('.faq-q-and-a, [itemtype*="Question"]').forEach(faqEl => {
      const questionEl = faqEl.querySelector('.faq-q-and-a__accordion-heading-text, [itemprop="name"]');
      const answerEl = faqEl.querySelector('[itemprop="text"], .faq-q-and-a__accordion-content-wrapper');

      if (questionEl && answerEl) {
        const question = questionEl.textContent?.trim();
        const answer = answerEl.textContent?.trim();

        if (question && answer && question.length > 5 && answer.length > 5) {
          faqs.push({ question, answer });
        }
      }
    });

    // === SUPPORT AND GUIDE LINKS ===
    const supportLinks = getLinks(/\/support\//i);
    const guideLinks = getLinks(/\/(guide|manual|instruction|how-to|journey\/guides)\//i);
    const downloadLinks = [];
    document.querySelectorAll('a[href*=".pdf"], a[download]').forEach(a => {
      const href = a.href || a.getAttribute('href');
      if (href) {
        downloadLinks.push({
          url: href,
          text: a.textContent?.trim() || 'Download',
          type: href.includes('.pdf') ? 'pdf' : 'other',
        });
      }
    });

    // === CUSTOMER-FOCUSED CLASSIFICATION ===
    const content = (
      (name || '') + ' ' +
      (subtitle || '') + ' ' +
      (description || '') + ' ' +
      features.join(' ') +
      keyBenefits.join(' ')
    ).toLowerCase();

    // Feature tags for filtering
    const featureTags = [];
    if (content.includes('pet') || content.includes('animal')) featureTags.push('pet-hair');
    if (content.includes('allergy') || content.includes('hepa') || content.includes('asthma')) featureTags.push('allergy-friendly');
    if (content.includes('cordless') || content.includes('cord-free')) featureTags.push('cordless');
    if (content.includes('laser') || content.includes('detect')) featureTags.push('laser-detect');
    if (content.includes('smart') || content.includes('app') || content.includes('connected')) featureTags.push('smart-connected');
    if (content.includes('powerful') || content.includes('suction')) featureTags.push('powerful');
    if (content.includes('lightweight') || content.includes('light')) featureTags.push('lightweight');
    if (content.includes('quiet') || content.includes('silent')) featureTags.push('quiet');
    if (content.includes('whole home') || content.includes('whole-home')) featureTags.push('whole-home');
    if (content.includes('handheld') || content.includes('hand-held')) featureTags.push('handheld');
    if (content.includes('robot')) featureTags.push('robot');
    if (content.includes('upright')) featureTags.push('upright');
    if (content.includes('stick')) featureTags.push('stick');
    if (content.includes('car') || content.includes('vehicle')) featureTags.push('car-cleaning');
    if (content.includes('mattress') || content.includes('bed')) featureTags.push('mattress-cleaning');
    if (content.includes('hair dryer') || content.includes('hairdryer')) featureTags.push('hair-dryer');
    if (content.includes('straighten')) featureTags.push('straightener');
    if (content.includes('curl') || content.includes('styling')) featureTags.push('styling');

    // Use case classification (who is this product good for?)
    const useCases = [];
    if (content.includes('pet') || content.includes('animal') || content.includes('hair')) {
      useCases.push('homes-with-pets');
    }
    if (content.includes('allergy') || content.includes('hepa') || content.includes('purif') || content.includes('asthma')) {
      useCases.push('allergy-sufferers');
    }
    if (content.includes('large') || content.includes('big') || content.includes('whole home') || content.includes('runtime')) {
      useCases.push('large-homes');
    }
    if (content.includes('compact') || content.includes('small') || content.includes('apartment') || content.includes('lightweight')) {
      useCases.push('small-spaces');
    }
    if (content.includes('stairs') || content.includes('car') || content.includes('furniture') || content.includes('handheld')) {
      useCases.push('stairs-and-car');
    }
    if (content.includes('hard floor') || content.includes('hardwood') || content.includes('tile')) {
      useCases.push('hard-floors');
    }
    if (content.includes('carpet') || content.includes('deep clean')) {
      useCases.push('carpets');
    }
    if (content.includes('quick') || content.includes('everyday') || content.includes('daily')) {
      useCases.push('daily-cleaning');
    }
    if (content.includes('deep clean') || content.includes('thorough')) {
      useCases.push('deep-cleaning');
    }

    // Price tier classification
    let priceTier = null;
    if (price) {
      if (price < 300) priceTier = 'budget';
      else if (price < 500) priceTier = 'mid-range';
      else if (price < 700) priceTier = 'premium';
      else priceTier = 'flagship';
    }

    // Determine if on sale
    const onSale = originalPrice && price && originalPrice > price;
    const discountPercent = onSale ? Math.round((1 - price / originalPrice) * 100) : null;

    return {
      // Core product info
      sku,
      urlSlug, // URL-based slug for matching with listing page images
      name,
      subtitle,
      category,
      subcategory,
      series,

      // Pricing
      price,
      originalPrice,
      onSale,
      discountPercent,
      priceTier,

      // Content
      description,
      keyBenefits,
      features,
      specs,
      faqs,
      images,
      inTheBox,
      variants,

      // Customer-focused classification
      featureTags: [...new Set(featureTags)],
      useCases: [...new Set(useCases)],

      // Support and documentation links
      supportLinks: supportLinks.slice(0, 10), // Limit to avoid noise
      guideLinks: guideLinks.slice(0, 10),
      downloadLinks: downloadLinks.slice(0, 10),

      // Metadata
      sourceUrl: url,
      extractedAt: new Date().toISOString(),
    };
  }, { selectors, commonSelectors, url });

  return product;
}

/**
 * Validate extracted product data
 * @param {Object} product - Extracted product
 * @returns {Object} - Validation result with quality score
 */
export function validateProduct(product) {
  const errors = [];
  const warnings = [];
  let qualityScore = 100;

  // Critical fields
  if (!product.name) {
    errors.push('Missing product name');
    qualityScore -= 30;
  }
  if (!product.sku) {
    warnings.push('Missing SKU');
    qualityScore -= 5;
  }
  if (!product.price) {
    warnings.push('Missing price');
    qualityScore -= 10;
  }
  if (!product.description) {
    warnings.push('Missing description');
    qualityScore -= 15;
  }
  if (!product.images || product.images.length === 0) {
    errors.push('No images found - product images are required');
    qualityScore -= 25;
  }
  if (!product.features || product.features.length === 0) {
    warnings.push('No features extracted');
    qualityScore -= 10;
  }

  // Customer-useful content
  if (!product.useCases || product.useCases.length === 0) {
    warnings.push('No use cases identified');
    qualityScore -= 5;
  }
  if (!product.featureTags || product.featureTags.length === 0) {
    warnings.push('No feature tags generated');
    qualityScore -= 5;
  }
  if (!product.supportLinks || product.supportLinks.length === 0) {
    warnings.push('No support links found');
  }
  if (!product.guideLinks || product.guideLinks.length === 0) {
    warnings.push('No guide links found');
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    qualityScore: Math.max(0, qualityScore),
  };
}

/**
 * Convert product to database record format
 * @param {Object} product - Extracted product
 * @returns {Object} - Database-ready record
 */
export function toProductRecord(product) {
  return {
    sku: product.sku || `SCRAPED_${Date.now()}`,
    url_slug: product.urlSlug, // For matching with listing page images
    name: product.name || 'Unknown Product',
    subtitle: product.subtitle,
    category: product.category || 'general',
    subcategory: product.subcategory,
    series: product.series,
    price: product.price,
    original_price: product.originalPrice || product.price,
    on_sale: product.onSale || false,
    discount_percent: product.discountPercent,
    price_tier: product.priceTier,
    description: product.description,
    short_description: product.description?.substring(0, 200),
    features: JSON.stringify(product.features || []),
    key_benefits: JSON.stringify(product.keyBenefits || []),
    faqs: JSON.stringify(product.faqs || []),
    reviews: JSON.stringify(product.reviews || []),
    aggregate_rating: product.aggregateRating || null,
    total_reviews: product.totalReviews || 0,
    feature_tags: Array.isArray(product.featureTags) ? product.featureTags.join(',') : product.featureTags,
    use_cases: Array.isArray(product.useCases) ? product.useCases.join(',') : product.useCases,
    warranty_years: 2, // Default Dyson warranty
    in_stock: true,
    source_url: product.sourceUrl,
    extracted_at: product.extractedAt,
  };
}

/**
 * Convert product specs to database record format
 * @param {Object} product - Extracted product
 * @returns {Object} - Database-ready specs record
 */
export function toSpecsRecord(product) {
  const specs = product.specs || {};
  const featureTags = Array.isArray(product.featureTags) ? product.featureTags : [];

  return {
    product_sku: product.sku,
    max_suction_aw: specs.suction ? parseInt(specs.suction) : null,
    run_time_minutes: specs.run_time ? parseInt(specs.run_time) : null,
    charge_time_hours: specs.charge_time ? parseFloat(specs.charge_time) : null,
    weight_kg: specs.weight ? parseFloat(specs.weight) : null,
    filtration_type: specs.filtration || (featureTags.includes('allergy-friendly') ? 'HEPA' : null),
    bin_volume_liters: specs.bin_capacity ? parseFloat(specs.bin_capacity) : null,
    cord_length_m: specs.cord_length ? parseFloat(specs.cord_length) : null,
    noise_level_db: specs.noise ? parseInt(specs.noise) : null,
    raw_specs: JSON.stringify(specs), // Store all specs for flexible querying
  };
}

/**
 * Convert product support/guide links to database records
 * @param {Object} product - Extracted product
 * @returns {Array<Object>} - Database-ready link records
 */
export function toSupportLinksRecords(product) {
  const records = [];

  // Support links
  for (const link of (product.supportLinks || [])) {
    records.push({
      product_sku: product.sku,
      link_type: 'support',
      url: link.url,
      title: link.text || 'Support',
    });
  }

  // Guide links
  for (const link of (product.guideLinks || [])) {
    records.push({
      product_sku: product.sku,
      link_type: 'guide',
      url: link.url,
      title: link.text || 'Guide',
    });
  }

  // Download links (PDFs, manuals)
  for (const link of (product.downloadLinks || [])) {
    records.push({
      product_sku: product.sku,
      link_type: link.type === 'pdf' ? 'manual' : 'download',
      url: link.url,
      title: link.text || 'Download',
    });
  }

  return records;
}

/**
 * Generate RAG-optimized text chunks from product
 * @param {Object} product - Extracted product
 * @returns {Array<Object>} - Chunks ready for embedding
 */
export function toRAGChunks(product) {
  const chunks = [];
  const baseMetadata = {
    sku: product.sku,
    name: product.name,
    category: product.category,
    series: product.series,
    priceTier: product.priceTier,
    featureTags: product.featureTags,
    useCases: product.useCases,
    sourceUrl: product.sourceUrl,
  };

  // Main product description chunk
  if (product.description) {
    chunks.push({
      content: `${product.name}${product.subtitle ? ' - ' + product.subtitle : ''}\n\n${product.description}`,
      chunkType: 'product-overview',
      metadata: { ...baseMetadata, price: product.price },
    });
  }

  // Features chunk
  if (product.features && product.features.length > 0) {
    chunks.push({
      content: `${product.name} Features:\n${product.features.map(f => '• ' + f).join('\n')}`,
      chunkType: 'product-features',
      metadata: baseMetadata,
    });
  }

  // Key benefits chunk (good for "what's good about" queries)
  if (product.keyBenefits && product.keyBenefits.length > 0) {
    chunks.push({
      content: `${product.name} Key Benefits:\n${product.keyBenefits.map(b => '• ' + b).join('\n')}`,
      chunkType: 'product-benefits',
      metadata: baseMetadata,
    });
  }

  // Specifications chunk
  if (product.specs && Object.keys(product.specs).length > 0) {
    const specText = Object.entries(product.specs)
      .map(([key, value]) => `${key.replace(/_/g, ' ')}: ${value}`)
      .join('\n');
    chunks.push({
      content: `${product.name} Specifications:\n${specText}`,
      chunkType: 'product-specs',
      metadata: baseMetadata,
    });
  }

  // In the box chunk
  if (product.inTheBox && product.inTheBox.length > 0) {
    chunks.push({
      content: `${product.name} - What's in the box:\n${product.inTheBox.map(i => '• ' + i).join('\n')}`,
      chunkType: 'product-contents',
      metadata: baseMetadata,
    });
  }

  // FAQs chunk (great for question-answer retrieval)
  if (product.faqs && product.faqs.length > 0) {
    const faqText = product.faqs
      .map(faq => `Q: ${faq.question}\nA: ${faq.answer}`)
      .join('\n\n');
    chunks.push({
      content: `${product.name} - Frequently Asked Questions:\n\n${faqText}`,
      chunkType: 'product-faq',
      metadata: baseMetadata,
    });
  }

  // Customer reviews chunk (great for sentiment and real-world feedback queries)
  if (product.reviews && product.reviews.length > 0) {
    // Include aggregate rating in the chunk
    let reviewsHeader = `${product.name} - Customer Reviews`;
    if (product.aggregateRating) {
      reviewsHeader += ` (${product.aggregateRating}/5 average from ${product.totalReviews || product.reviews.length} reviews)`;
    }

    // Format individual reviews
    const reviewText = product.reviews
      .slice(0, 10) // Limit to first 10 reviews for chunk size
      .map(review => {
        let reviewStr = '';
        if (review.rating) reviewStr += `${review.rating}/5 stars`;
        if (review.headline) reviewStr += reviewStr ? ` - "${review.headline}"` : `"${review.headline}"`;
        if (review.author) reviewStr += reviewStr ? ` by ${review.author}` : `By ${review.author}`;
        if (review.body) reviewStr += `\n${review.body}`;
        return reviewStr;
      })
      .filter(Boolean)
      .join('\n\n');

    if (reviewText) {
      chunks.push({
        content: `${reviewsHeader}:\n\n${reviewText}`,
        chunkType: 'product-reviews',
        metadata: {
          ...baseMetadata,
          aggregateRating: product.aggregateRating,
          totalReviews: product.totalReviews,
        },
      });
    }
  }

  // Use case recommendation chunk (for queries like "best vacuum for pets")
  if (product.useCases && product.useCases.length > 0) {
    const useCaseDescriptions = {
      'homes-with-pets': 'excellent for homes with pets, removing pet hair effectively',
      'allergy-sufferers': 'ideal for allergy sufferers with advanced filtration',
      'large-homes': 'suitable for large homes with extended runtime',
      'small-spaces': 'perfect for small apartments and compact spaces',
      'stairs-and-car': 'great for cleaning stairs, cars, and furniture',
      'hard-floors': 'optimized for hard floors like hardwood and tile',
      'carpets': 'designed for deep carpet cleaning',
      'daily-cleaning': 'perfect for quick everyday cleaning',
      'deep-cleaning': 'thorough deep cleaning capability',
    };
    const useCaseText = product.useCases
      .map(uc => useCaseDescriptions[uc] || uc)
      .join(', ');
    chunks.push({
      content: `${product.name} is ${useCaseText}.${product.price ? ` Price: £${product.price}` : ''}`,
      chunkType: 'product-recommendation',
      metadata: baseMetadata,
    });
  }

  return chunks;
}

export default {
  extractProduct,
  validateProduct,
  toProductRecord,
  toSpecsRecord,
  toSupportLinksRecords,
  toRAGChunks,
};
