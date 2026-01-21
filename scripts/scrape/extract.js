/**
 * Cheerio-based Content Extractor
 *
 * Extracts structured data from cached HTML files without opening a browser.
 * No network requests, no Chrome, just fast HTML parsing.
 *
 * Usage:
 *   node extract.js                    # Extract all cached pages
 *   node extract.js --limit=10         # Extract first 10 pages
 *   node extract.js --type=product     # Extract only product pages
 */

import * as cheerio from 'cheerio';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { config, classifyUrl } from './config.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const BASE_URL = 'https://www.dyson.co.uk';

/**
 * Resolve a potentially relative URL to an absolute URL
 * @param {string} url - The URL to resolve (may be relative or absolute)
 * @returns {string|null} - The absolute URL or null if input is falsy
 */
function resolveUrl(url) {
  if (!url) return null;
  // Already absolute
  if (url.startsWith('http://') || url.startsWith('https://')) {
    return url;
  }
  // Protocol-relative
  if (url.startsWith('//')) {
    return 'https:' + url;
  }
  // Relative URL - prefix with base
  if (url.startsWith('/')) {
    return BASE_URL + url;
  }
  // Relative without leading slash
  return BASE_URL + '/' + url;
}

/**
 * Resolve config paths relative to script directory
 */
function resolveConfigPath(configPath) {
  if (path.isAbsolute(configPath)) return configPath;
  const normalized = configPath.replace(/^\.\/scripts\/scrape\//, './');
  return path.resolve(__dirname, normalized);
}

/**
 * Extract product data using Cheerio
 * @param {cheerio.CheerioAPI} $ - Cheerio instance
 * @param {string} url - Source URL
 * @returns {Object} - Extracted product data
 */
function extractProduct($, url) {
  // Helper to get text content safely
  const getText = (selector) => {
    const el = $(selector).first();
    return el.length ? el.text().trim() : null;
  };

  // Helper to get all text from multiple elements
  const getAllText = (selector) => {
    return $(selector).map((_, el) => $(el).text().trim()).get().filter(Boolean);
  };

  // Helper to get attribute
  const getAttr = (selector, attr) => {
    const el = $(selector).first();
    return el.length ? el.attr(attr) : null;
  };

  // Helper to get all links matching a pattern
  const getLinks = (pattern) => {
    const links = [];
    $('a[href]').each((_, a) => {
      const href = $(a).attr('href');
      if (href && pattern.test(href)) {
        links.push({
          url: resolveUrl(href),
          text: $(a).text().trim() || '',
        });
      }
    });
    return links;
  };

  // Extract product name - try Dyson-specific selectors first
  const name = getText('.product-hero__line1') ||
               getText('.product-hero__title') ||
               getText('[data-testid="product-title"]') ||
               getText('h1');

  // Extract subtitle/tagline
  const subtitle = getText('.product-hero__line2') ||
                  getText('.product-hero__subtitle') ||
                  getText('[data-testid="product-subtitle"]');

  // Extract SKU from URL or data attributes
  let sku = getAttr('[data-sku]', 'data-sku') ||
            getAttr('[data-product-id]', 'data-product-id') ||
            getAttr('[data-product-sku]', 'data-product-sku');

  // Extract URL slug for image matching
  let urlSlug = null;
  const urlSlugMatch = url.match(/\/([^\/]+)\/?$/);
  if (urlSlugMatch) {
    urlSlug = urlSlugMatch[1].toUpperCase().replace(/-/g, '_');
  }

  // Fall back to URL slug for SKU
  if (!sku) {
    sku = urlSlug;
  }

  // Extract price
  let price = null;
  let originalPrice = null;
  const priceSelectors = [
    'span.price',
    '.price__value',
    '.product-price',
    '[data-testid="price"]',
  ];
  for (const sel of priceSelectors) {
    const priceEl = $(sel).first();
    if (priceEl.length) {
      const priceText = priceEl.text();
      const priceMatch = priceText?.match(/£([\d,]+(?:\.\d{2})?)/);
      if (priceMatch) {
        price = parseFloat(priceMatch[1].replace(',', ''));
        break;
      }
    }
  }

  // Check for sale/original price
  const origPriceEl = $('.price--original, .was-price, [data-testid="original-price"]').first();
  if (origPriceEl.length) {
    const origMatch = origPriceEl.text()?.match(/£([\d,]+(?:\.\d{2})?)/);
    if (origMatch) {
      originalPrice = parseFloat(origMatch[1].replace(',', ''));
    }
  }

  // Extract category from breadcrumb or URL
  let category = 'general';
  let subcategory = null;
  const breadcrumbs = getAllText('[data-testid="breadcrumb"] a, .breadcrumb a, nav[aria-label="breadcrumb"] a');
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

  // Extract description
  const description = getText('.product-description') ||
                     getText('[data-testid="product-description"]') ||
                     getAttr('meta[name="description"]', 'content');

  // Extract key benefits/selling points from Dyson's reasons-to-buy sections
  const keyBenefits = [];

  // Dyson-specific: reasons-to-buy feature headings and descriptions
  $('.reasons-to-buy__feature-heading, .reasons-to-buy__feature-title, [class*="reasons-to-buy"] h3, [class*="reasons-to-buy"] h4').each((_, el) => {
    const text = $(el).text().trim();
    if (text && text.length > 10 && text.length < 300 && !keyBenefits.includes(text)) {
      keyBenefits.push(text);
    }
  });

  // Also try generic selectors as fallback
  const benefitSelectors = ['.key-benefit', '.product-benefit', '.selling-point', '[data-testid="benefit"]', '.feature-highlight'];
  for (const sel of benefitSelectors) {
    $(sel).each((_, el) => {
      const text = $(el).text().trim();
      if (text && text.length > 10 && text.length < 300 && !keyBenefits.includes(text)) {
        keyBenefits.push(text);
      }
    });
  }

  // Extract features from Dyson's hero carousel sections (main product features)
  const features = [];
  const seenFeatures = new Set();

  // Dyson-specific: hero-carousel text containers with h3/h4 title + p description
  $('.hero-carousel__text-container, .js-hero-carousel-text').each((_, el) => {
    const $el = $(el);
    const title = $el.find('h3, h4').first().text().trim();
    const description = $el.find('div > p, p').first().text().trim();

    if (title && title.length > 5 && title.length < 200) {
      const featureKey = title.toLowerCase();
      if (!seenFeatures.has(featureKey)) {
        seenFeatures.add(featureKey);
        const featureText = description && description !== title ? `${title}: ${description}` : title;
        features.push(featureText);
      }
    }
  });

  // Dyson-specific: reasons-to-buy feature tiles (buying benefits like warranty, delivery)
  $('.reasons-to-buy__reason, [class*="reasons-to-buy__feature"]').each((_, el) => {
    const $el = $(el);
    const text = $el.find('.reasons-to-buy__text, [class*="__text"]').first().text().trim();
    const subtext = $el.find('.reasons-to-buy__subtext, [class*="__subtext"]').first().text().trim();

    if (text && text.length > 5 && text.length < 200) {
      const featureKey = text.toLowerCase();
      if (!seenFeatures.has(featureKey)) {
        seenFeatures.add(featureKey);
        const featureText = subtext ? `${text}: ${subtext}` : text;
        features.push(featureText);
      }
    }
  });

  // Try generic selectors as fallback
  const featureSelector = '.features li, .feature-item, [data-testid="feature"], .product-features li, .feature-list li';
  $(featureSelector).each((_, el) => {
    const text = $(el).text().trim();
    const featureKey = text.toLowerCase();
    if (text && text.length > 5 && text.length < 500 && !seenFeatures.has(featureKey)) {
      seenFeatures.add(featureKey);
      features.push(text);
    }
  });

  // Extract specifications from Dyson's product-specification structure
  const specs = {};

  // Dyson-specific: product-specification__column with label-top and label-bottom
  $('.product-specification__column, [class*="product-specification"] li').each((_, col) => {
    const $col = $(col);
    const label = $col.find('.product-specification__label-top, [class*="label-top"]').text().trim();
    const valueEl = $col.find('.product-specification__label-bottom-value, [class*="label-bottom-value"]');
    const symbolEl = $col.find('.product-specification__label-bottom-symbol, [class*="label-bottom-symbol"]');
    const titleEl = $col.find('.product-specification__label-bottom-title, [class*="label-bottom-title"]');

    if (label) {
      let fullValue = '';
      if (valueEl.length) {
        const value = valueEl.text().trim();
        const symbol = symbolEl.length ? symbolEl.text().trim() : '';
        fullValue = symbol ? `${value} ${symbol}` : value;
      } else if (titleEl.length) {
        // Text description instead of numeric value
        fullValue = titleEl.text().trim();
      }

      if (fullValue) {
        specs[label.toLowerCase().replace(/\s+/g, '_')] = fullValue;
      }
    }
  });

  // Fallback: try tables and definition lists
  const specContainers = $('table, .spec-table, [data-testid="specifications"], .product-specifications, .specifications-table, .tech-specs');
  specContainers.each((_, container) => {
    const $container = $(container);

    // Try table rows
    $container.find('tr').each((_, row) => {
      const cells = $(row).find('td, th');
      if (cells.length >= 2) {
        const key = $(cells[0]).text().trim();
        const value = $(cells[1]).text().trim();
        if (key && value && !specs[key.toLowerCase().replace(/\s+/g, '_')]) {
          specs[key.toLowerCase().replace(/\s+/g, '_')] = value;
        }
      }
    });

    // Try definition lists
    const dts = $container.find('dt');
    const dds = $container.find('dd');
    dts.each((i, dt) => {
      if (i < dds.length) {
        const key = $(dt).text().trim();
        const value = $(dds[i]).text().trim();
        if (key && value && !specs[key.toLowerCase().replace(/\s+/g, '_')]) {
          specs[key.toLowerCase().replace(/\s+/g, '_')] = value;
        }
      }
    });

    // Try key-value pairs
    $container.find('.spec-row, .spec-item').each((_, row) => {
      const label = $(row).find('.spec-label, .spec-key').text().trim();
      const value = $(row).find('.spec-value').text().trim();
      if (label && value && !specs[label.toLowerCase().replace(/\s+/g, '_')]) {
        specs[label.toLowerCase().replace(/\s+/g, '_')] = value;
      }
    });
  });

  // Extract product carousel gallery images (from product detail pages)
  // These are the main product images shown in the carousel/gallery
  const images = [];
  const seenImageUrls = new Set();

  // Primary: Product carousel gallery images (main slider images, not thumbnails)
  // Look for images in the main slider (.slider-for) with product-gallery__main-image class
  // Images have IDs like "{guid}-0", "{guid}-1" etc. where the number is the carousel position
  const carouselImages = [];
  $('.js-product-carousel-gallery-container .product-gallery__main-image, .product-gallery--image.slider-for .product-gallery__main-image').each((_, img) => {
    // Prefer data-src (original quality) over src (may be placeholder or resized)
    const dataSrc = $(img).attr('data-src');
    const src = $(img).attr('src');
    const id = $(img).attr('id') || '';

    // Extract carousel index from ID (e.g., "abc123-2" -> 2)
    const indexMatch = id.match(/-(\d+)$/);
    const carouselIndex = indexMatch ? parseInt(indexMatch[1], 10) : 999; // No index = put at end

    // Use data-src if available and not a placeholder
    let imageUrl = dataSrc || src;
    if (imageUrl && !imageUrl.includes('data:image') && !seenImageUrls.has(imageUrl)) {
      // Clean up the URL - remove query params to get original image
      const cleanUrl = imageUrl.split('?')[0];
      if (!seenImageUrls.has(cleanUrl)) {
        seenImageUrls.add(cleanUrl);
        seenImageUrls.add(imageUrl);
        const resolvedUrl = resolveUrl(cleanUrl);
        if (resolvedUrl) {
          carouselImages.push({
            url: resolvedUrl,
            alt: $(img).attr('alt') || null,
            type: 'gallery',
            _index: carouselIndex,
          });
        }
      }
    }
  });

  // Sort by carousel index to ensure first image is the cover image
  carouselImages.sort((a, b) => a._index - b._index);

  // Add to images array without the internal _index property
  for (const img of carouselImages) {
    const { _index, ...imageData } = img;
    images.push(imageData);
  }

  // Fallback: If no carousel images found, try generic product image selectors
  if (images.length === 0) {
    const fallbackSelector = '.product-hero__image img, [data-testid="product-image"], .hero-image img, .main-product-image img';
    $(fallbackSelector).each((_, img) => {
      const src = $(img).attr('data-src') || $(img).attr('src');
      if (src && !src.includes('data:image')) {
        const cleanUrl = src.split('?')[0];
        if (!seenImageUrls.has(cleanUrl)) {
          seenImageUrls.add(cleanUrl);
          const resolvedUrl = resolveUrl(cleanUrl);
          if (resolvedUrl) {
            images.push({
              url: resolvedUrl,
              alt: $(img).attr('alt') || null,
              type: 'hero',
            });
          }
        }
      }
    });
  }

  // Extract product videos from the carousel
  const videos = [];
  const seenVideoUrls = new Set();

  // Look for video sources in the product gallery
  // Videos are typically in elements with data-video-src attribute
  $('.js-video-viewer[data-video-src], [data-video-src]').each((_, el) => {
    const videoSrc = $(el).attr('data-video-src');
    if (videoSrc && !seenVideoUrls.has(videoSrc)) {
      seenVideoUrls.add(videoSrc);
      const resolvedUrl = resolveUrl(videoSrc);
      if (resolvedUrl) {
        videos.push({
          url: resolvedUrl,
          type: 'mp4',
        });
      }
    }
  });

  // Also check for video URLs in JSON-LD schema
  $('script[type="application/ld+json"]').each((_, script) => {
    try {
      const json = JSON.parse($(script).html());
      // Look for VideoObject or video contentUrl
      const findVideos = (obj) => {
        if (!obj || typeof obj !== 'object') return;
        if (obj['@type'] === 'VideoObject' && obj.contentUrl) {
          if (!seenVideoUrls.has(obj.contentUrl)) {
            seenVideoUrls.add(obj.contentUrl);
            videos.push({
              url: resolveUrl(obj.contentUrl),
              name: obj.name || null,
              type: 'mp4',
            });
          }
        }
        // Recurse into arrays and objects
        if (Array.isArray(obj)) {
          obj.forEach(findVideos);
        } else {
          Object.values(obj).forEach(findVideos);
        }
      };
      findVideos(json);
    } catch (e) {
      // Ignore JSON parse errors
    }
  });

  // Extract "in the box" contents
  const inTheBox = getAllText('.in-the-box li, .included-items li, .whats-in-the-box li, [data-testid="in-the-box"] li');

  // Extract variant information (colors, models)
  const variants = [];
  const variantSelector = '.variants button, .color-option, [data-variant], .variant-selector button, .color-selector button, [data-color]';
  $(variantSelector).each((_, el) => {
    const variantName = $(el).attr('aria-label') ||
                       $(el).attr('title') ||
                       $(el).attr('data-color') ||
                       $(el).text().trim();
    if (variantName && !variants.includes(variantName)) {
      variants.push(variantName);
    }
  });

  // Extract series from name or URL
  let series = null;
  const seriesPatterns = [
    /V(\d+)/i, /Gen(\d+)/i, /Supersonic/i, /Airwrap/i, /Corrale/i,
    /Purifier/i, /Humidify/i, /Lightcycle/i, /Airstrait/i, /Detect/i,
    /Outsize/i, /Ball/i, /Big Ball/i, /Cinetic/i,
  ];
  for (const pattern of seriesPatterns) {
    const match = (name || url).match(pattern);
    if (match) {
      series = match[0].toUpperCase();
      break;
    }
  }

  // Support and guide links (deduplicated by URL)
  const supportLinksRaw = getLinks(/\/support\//i);
  const supportLinks = [];
  const seenSupportUrls = new Set();
  for (const link of supportLinksRaw) {
    if (!seenSupportUrls.has(link.url)) {
      seenSupportUrls.add(link.url);
      supportLinks.push(link);
    }
  }

  const guideLinksRaw = getLinks(/\/(guide|manual|instruction|how-to|journey\/guides)\//i);
  const guideLinks = [];
  const seenGuideUrls = new Set();
  for (const link of guideLinksRaw) {
    if (!seenGuideUrls.has(link.url)) {
      seenGuideUrls.add(link.url);
      guideLinks.push(link);
    }
  }

  const downloadLinks = [];
  const seenDownloadUrls = new Set();
  $('a[href*=".pdf"], a[download]').each((_, a) => {
    const href = $(a).attr('href');
    if (href) {
      const resolvedHref = resolveUrl(href);
      if (resolvedHref && !seenDownloadUrls.has(resolvedHref)) {
        seenDownloadUrls.add(resolvedHref);
        downloadLinks.push({
          url: resolvedHref,
          text: $(a).text().trim() || 'Download',
          type: href.includes('.pdf') ? 'pdf' : 'other',
        });
      }
    }
  });

  // Customer-focused classification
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

  // Use case classification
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

  // Extract FAQs from accordion sections
  const faqs = [];
  // Dyson uses Schema.org FAQ markup inside accordions
  // Use .faq-q-and-a__accordion which is the actual question container
  $('.faq-q-and-a__accordion').each((_, faqEl) => {
    const $faq = $(faqEl);
    const questionEl = $faq.find('.faq-q-and-a__accordion-heading-text, [itemprop="name"]').first();
    const answerEl = $faq.find('[itemprop="text"]').first();

    if (questionEl.length && answerEl.length) {
      const question = questionEl.text().trim();
      const answer = answerEl.text().trim();

      if (question && answer && question.length > 5 && answer.length > 5) {
        faqs.push({ question, answer });
      }
    }
  });

  return {
    sku,
    urlSlug,
    name,
    subtitle,
    category,
    subcategory,
    series,
    price,
    originalPrice,
    onSale,
    discountPercent,
    priceTier,
    description,
    keyBenefits,
    features,
    specs,
    faqs,
    productImage: images.length > 0 ? images[0].url : null,
    images,
    videos,
    inTheBox,
    variants,
    featureTags: [...new Set(featureTags)],
    useCases: [...new Set(useCases)],
    supportLinks: supportLinks.slice(0, 10),
    guideLinks: guideLinks.slice(0, 10),
    downloadLinks: downloadLinks.slice(0, 10),
    sourceUrl: url,
    extractedAt: new Date().toISOString(),
  };
}

/**
 * Extract reviews from a review page using Cheerio
 * Reviews are in JSON-LD format (Bazaarvoice)
 * @param {cheerio.CheerioAPI} $ - Cheerio instance
 * @param {string} url - Source URL (should end in /reviews)
 * @returns {Object} - Extracted review data
 */
function extractReviews($, url) {
  // Extract parent product URL (remove /reviews suffix)
  const parentProductUrl = url.replace(/\/reviews\/?$/, '');

  // Extract aggregate rating from JSON-LD
  let aggregateRating = null;
  const aggregateScript = $('#bv-jsonld-aggregate-rating-data').html();
  if (aggregateScript) {
    try {
      const data = JSON.parse(aggregateScript);
      if (data.aggregateRating) {
        aggregateRating = {
          ratingValue: parseFloat(data.aggregateRating.ratingValue),
          reviewCount: parseInt(data.aggregateRating.reviewCount, 10),
          bestRating: data.aggregateRating.bestRating || 5,
        };
      }
    } catch (e) {
      // Ignore parse errors
    }
  }

  // Extract individual reviews from JSON-LD
  const reviews = [];
  const reviewsScript = $('#bv-jsonld-reviews-data').html();
  if (reviewsScript) {
    try {
      const data = JSON.parse(reviewsScript);
      if (data.review && Array.isArray(data.review)) {
        for (const review of data.review) {
          reviews.push({
            author: review.author?.name || 'Anonymous',
            rating: review.reviewRating?.ratingValue || null,
            headline: review.headline || null,
            body: review.reviewBody || '',
            dateCreated: review.dateCreated || null,
            datePublished: review.datePublished || null,
          });
        }
      }
    } catch (e) {
      // Ignore parse errors
    }
  }

  return {
    parentProductUrl,
    aggregateRating,
    reviews,
    sourceUrl: url,
    extractedAt: new Date().toISOString(),
  };
}

/**
 * Extract support article data using Cheerio
 * @param {cheerio.CheerioAPI} $ - Cheerio instance
 * @param {string} url - Source URL
 * @returns {Object} - Extracted support data
 */
function extractSupport($, url) {
  const getText = (selector) => {
    const el = $(selector).first();
    return el.length ? el.text().trim() : null;
  };

  const getAttr = (selector, attr) => {
    const el = $(selector).first();
    return el.length ? el.attr(attr) : null;
  };

  // Title
  const title = getText('.support-article__title') ||
               getText('[data-testid="article-title"]') ||
               getText('h1');

  const subtitle = getText('.support-article__subtitle') ||
                  getText('.article-summary');

  // Solution content
  let solution = '';
  const contentSelectors = ['.support-article__content', '.article-content', '[data-testid="article-body"]', 'main', 'article'];
  for (const sel of contentSelectors) {
    const el = $(sel);
    if (el.length) {
      const paragraphs = el.find('p, li, h2, h3');
      solution = paragraphs.map((_, p) => {
        const tag = p.tagName.toLowerCase();
        const text = $(p).text().trim();
        if (!text || text.length < 5) return null;
        if (tag.startsWith('h')) return `\n## ${text}\n`;
        if (tag === 'li') return `• ${text}`;
        return text;
      }).get().filter(Boolean).join('\n\n');
      if (solution.length > 100) break;
    }
  }

  // Steps
  const steps = [];
  $('.step-by-step li, .instruction-step, [data-testid="step"], .numbered-steps li').each((i, el) => {
    const text = $(el).text().trim();
    if (text && text.length > 5) {
      steps.push({ number: i + 1, text });
    }
  });

  // Infer product from URL
  let inferredProductLine = null;
  const productPatterns = /V\d+|Gen\d+|Supersonic|Airwrap|Corrale|Purifier|Detect|Outsize/gi;
  const urlMatch = url.match(productPatterns);
  if (urlMatch) {
    inferredProductLine = urlMatch[0].toUpperCase();
  }

  // Symptoms detection
  const content = ((title || '') + ' ' + (subtitle || '') + ' ' + solution).toLowerCase();
  const symptomPatterns = {
    power: ['not working', 'won\'t turn on', 'no power', 'not charging'],
    battery: ['battery', 'charge', 'runtime', 'dies quickly'],
    suction: ['suction', 'not picking up', 'weak'],
    noise: ['noise', 'loud', 'grinding', 'rattling'],
    blockage: ['blocked', 'clogged', 'jammed'],
    filter: ['filter', 'hepa', 'dirty filter'],
    brush: ['brush bar', 'brush roll', 'tangled'],
    motor: ['motor', 'overheating', 'cut out', 'stops'],
  };

  const symptoms = [];
  const symptomTypes = [];
  for (const [type, keywords] of Object.entries(symptomPatterns)) {
    for (const keyword of keywords) {
      if (content.includes(keyword)) {
        if (!symptoms.includes(keyword)) symptoms.push(keyword);
        if (!symptomTypes.includes(type)) symptomTypes.push(type);
      }
    }
  }

  // Category
  let category = 'general';
  if (url.includes('troubleshoot') || content.includes('troubleshoot') || symptomTypes.length > 0) {
    category = 'troubleshooting';
  } else if (url.includes('setup') || content.includes('setup')) {
    category = 'setup';
  } else if (content.includes('clean') || content.includes('maintain')) {
    category = 'maintenance';
  } else if (url.includes('guide') || content.includes('how to')) {
    category = 'how-to';
  }

  // Difficulty
  let difficulty = 'easy';
  if (steps.length > 5) difficulty = 'moderate';
  if (steps.length > 10) difficulty = 'advanced';

  const estimatedTime = steps.length <= 3 ? '5 minutes' :
                       steps.length <= 6 ? '10-15 minutes' :
                       steps.length <= 10 ? '15-30 minutes' : '30+ minutes';

  const description = subtitle ||
                     getAttr('meta[name="description"]', 'content') ||
                     (solution ? solution.substring(0, 300) : null);

  return {
    title,
    subtitle,
    description,
    solution,
    steps,
    category,
    symptoms: [...new Set(symptoms)],
    symptomTypes: [...new Set(symptomTypes)],
    inferredProductLine,
    difficulty,
    estimatedTime: steps.length > 0 ? estimatedTime : null,
    sourceUrl: url,
    extractedAt: new Date().toISOString(),
  };
}

/**
 * Extract informational page data using Cheerio
 * (technology pages, features, overview, stories, etc.)
 * @param {cheerio.CheerioAPI} $ - Cheerio instance
 * @param {string} url - Source URL
 * @returns {Object} - Extracted informational data
 */
function extractInformational($, url) {
  const getText = (selector) => {
    const el = $(selector).first();
    return el.length ? el.text().trim() : null;
  };

  const getAttr = (selector, attr) => {
    const el = $(selector).first();
    return el.length ? el.attr(attr) : null;
  };

  // Extract title
  const title = getText('.product-hero__line1') ||
               getText('.hero__title') ||
               getText('[data-testid="page-title"]') ||
               getText('h1');

  const subtitle = getText('.product-hero__line2') ||
                  getText('.hero__subtitle') ||
                  getText('[data-testid="page-subtitle"]');

  // Extract description
  const description = getText('.product-description') ||
                     getText('[data-testid="description"]') ||
                     getAttr('meta[name="description"]', 'content');

  // Determine page subtype from URL
  let pageSubtype = 'general';
  if (url.includes('/technology')) pageSubtype = 'technology';
  else if (url.includes('/features')) pageSubtype = 'features';
  else if (url.includes('/overview')) pageSubtype = 'overview';
  else if (url.includes('/stories')) pageSubtype = 'stories';
  else if (url.includes('/how-to')) pageSubtype = 'how-to';
  else if (url.includes('/owners')) pageSubtype = 'owners';
  else if (url.includes('/app')) pageSubtype = 'app';
  else if (url.includes('/all')) pageSubtype = 'all-variants';
  else if (url.includes('/comparison')) pageSubtype = 'comparison';
  else if (url.includes('/education')) pageSubtype = 'education';
  else if (url.includes('frequently-asked-questions')) pageSubtype = 'faq';
  else if (url.includes('-case-study')) pageSubtype = 'case-study';
  else if (url.includes('accessories')) pageSubtype = 'accessories';

  // Infer related product line from URL
  let relatedProductLine = null;
  const productPatterns = /\/(supersonic|airwrap|corrale|airstrait|v\d+|gen5detect|purifier|humidif|lightcycle|solarcycle|360-vis-nav)/i;
  const match = url.match(productPatterns);
  if (match) {
    relatedProductLine = match[1].toUpperCase().replace(/-/g, ' ');
  }

  // Extract main content sections
  const contentSections = [];
  const seenContent = new Set();

  // Dyson hero carousel sections (main feature highlights)
  $('.hero-carousel__text-container, .js-hero-carousel-text').each((_, el) => {
    const $el = $(el);
    const sectionTitle = $el.find('h3, h4').first().text().trim();
    const sectionText = $el.find('div > p, p').first().text().trim();

    if (sectionTitle && sectionTitle.length > 5 && !seenContent.has(sectionTitle.toLowerCase())) {
      seenContent.add(sectionTitle.toLowerCase());
      contentSections.push({
        title: sectionTitle,
        text: sectionText || null,
      });
    }
  });

  // Generic content sections
  $('section, .content-section, [class*="section"]').each((_, section) => {
    const $section = $(section);
    const sectionTitle = $section.find('h2, h3').first().text().trim();
    const sectionText = $section.find('p').first().text().trim();

    if (sectionTitle && sectionTitle.length > 5 && sectionTitle.length < 200 && !seenContent.has(sectionTitle.toLowerCase())) {
      seenContent.add(sectionTitle.toLowerCase());
      contentSections.push({
        title: sectionTitle,
        text: sectionText && sectionText.length > 20 ? sectionText : null,
      });
    }
  });

  // Extract key points/bullets
  const keyPoints = [];
  const bulletSelectors = [
    '.key-features li',
    '.feature-list li',
    '.benefits li',
    '[class*="reasons"] li',
    '.highlights li',
  ];
  for (const sel of bulletSelectors) {
    $(sel).each((_, el) => {
      const text = $(el).text().trim();
      if (text && text.length > 10 && text.length < 300 && !keyPoints.includes(text)) {
        keyPoints.push(text);
      }
    });
    if (keyPoints.length > 0) break;
  }

  // Extract images (for context)
  const images = [];
  $('.hero-image img, .product-hero img, picture img, .gallery img').each((_, img) => {
    const src = $(img).attr('src') || $(img).attr('data-src');
    if (src && !src.includes('data:image')) {
      const resolvedSrc = resolveUrl(src);
      if (resolvedSrc && !images.includes(resolvedSrc)) {
        images.push(resolvedSrc);
      }
    }
  });

  // For "all variants" pages, try to extract variant list
  const variants = [];
  if (pageSubtype === 'all-variants') {
    $('.variant-card, .color-option, [data-variant], .product-tile').each((_, el) => {
      const $el = $(el);
      const variantName = $el.find('h3, .variant-name, .product-name').first().text().trim() ||
                         $el.attr('aria-label') ||
                         $el.attr('data-variant');
      const variantUrl = resolveUrl($el.find('a[href]').first().attr('href'));
      if (variantName && !variants.some(v => v.name === variantName)) {
        variants.push({ name: variantName, url: variantUrl });
      }
    });
  }

  // Extract FAQs if present (same selector as product pages)
  const faqs = [];
  $('.faq-q-and-a__accordion, .js-faq-q-and-a .accordion').each((_, faqEl) => {
    const $faq = $(faqEl);
    const questionEl = $faq.find('.faq-q-and-a__accordion-heading-text, [itemprop="name"]').first();
    const answerEl = $faq.find('[itemprop="text"]').first();

    if (questionEl.length && answerEl.length) {
      const question = questionEl.text().trim();
      const answer = answerEl.text().trim();

      if (question && answer && question.length > 5 && answer.length > 5) {
        faqs.push({ question, answer });
      }
    }
  });

  // Determine category from URL
  let category = 'general';
  if (url.includes('vacuum') || url.includes('floorcare')) category = 'vacuum-cleaners';
  else if (url.includes('air-treatment') || url.includes('purifier')) category = 'air-treatment';
  else if (url.includes('hair-care') || url.includes('hair')) category = 'hair-care';
  else if (url.includes('lighting')) category = 'lighting';

  return {
    title,
    subtitle,
    description,
    pageSubtype,
    category,
    relatedProductLine,
    contentSections: contentSections.slice(0, 20),
    keyPoints: keyPoints.slice(0, 15),
    variants: variants.slice(0, 30),
    faqs: faqs.slice(0, 50),
    images: images.slice(0, 5),
    sourceUrl: url,
    extractedAt: new Date().toISOString(),
  };
}

/**
 * Extract listing page data using Cheerio
 * @param {cheerio.CheerioAPI} $ - Cheerio instance
 * @param {string} url - Source URL
 * @returns {Object} - Extracted listing data
 */
function extractListing($, url) {
  const products = [];

  // Find product cards
  const cardSelectors = [
    '[data-testid="product-card"]',
    '.product-card',
    '.product-tile',
    '[class*="ProductCard"]',
    '[class*="product-card"]',
  ];

  let cards = $();
  for (const sel of cardSelectors) {
    cards = $(sel);
    if (cards.length > 0) break;
  }

  cards.each((_, card) => {
    const $card = $(card);

    const link = $card.find('a[href]').first();
    const productUrl = resolveUrl(link.attr('href'));
    const name = $card.find('h2, h3, .product-name, .product-title, [class*="title"]').first().text().trim();

    let price = null;
    const priceText = $card.find('.price, [class*="price"]').first().text();
    const priceMatch = priceText?.match(/£([\d,]+(?:\.\d{2})?)/);
    if (priceMatch) {
      price = parseFloat(priceMatch[1].replace(',', ''));
    }

    const img = $card.find('img').first();
    const image = resolveUrl(img.attr('src') || img.attr('data-src'));

    const badges = $card.find('.badge, .tag, [class*="badge"]').map((_, el) => $(el).text().trim()).get();

    if (name || productUrl) {
      products.push({ name, url: productUrl, price, image, badges });
    }
  });

  let category = 'general';
  if (url.includes('vacuum')) category = 'vacuum-cleaners';
  else if (url.includes('air-treatment')) category = 'air-treatment';
  else if (url.includes('hair-care')) category = 'hair-care';
  else if (url.includes('lighting')) category = 'lighting';

  return {
    category,
    products,
    totalProducts: products.length,
    sourceUrl: url,
    extractedAt: new Date().toISOString(),
  };
}

/**
 * Validate extracted product data
 */
function validateProduct(product) {
  const errors = [];
  const warnings = [];
  let qualityScore = 100;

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
    warnings.push('No images found');
    qualityScore -= 5;
  }
  if (!product.features || product.features.length === 0) {
    warnings.push('No features extracted');
    qualityScore -= 10;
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
 */
function toProductRecord(product) {
  return {
    sku: product.sku || `SCRAPED_${Date.now()}`,
    url_slug: product.urlSlug,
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
    feature_tags: Array.isArray(product.featureTags) ? product.featureTags.join(',') : product.featureTags,
    use_cases: Array.isArray(product.useCases) ? product.useCases.join(',') : product.useCases,
    warranty_years: 2,
    in_stock: true,
    product_image: product.productImage,
    source_url: product.sourceUrl,
    extracted_at: product.extractedAt,
  };
}

/**
 * Sanitize text for RAG chunks
 * - Collapse multiple newlines to max 2
 * - Collapse multiple spaces to single space
 * - Trim whitespace
 */
function sanitizeChunkText(text) {
  if (!text) return '';
  return text
    .replace(/\n{3,}/g, '\n\n')      // Max 2 consecutive newlines
    .replace(/[ \t]{2,}/g, ' ')       // Collapse multiple spaces/tabs
    .replace(/\n +/g, '\n')           // Remove leading spaces after newline
    .replace(/ +\n/g, '\n')           // Remove trailing spaces before newline
    .trim();
}

/**
 * Classify FAQ content into use-case categories for personalized retrieval
 * @param {string} question - The FAQ question
 * @param {string} answer - The FAQ answer
 * @returns {string[]} - Array of use-case tags
 */
function classifyFAQUseCases(question, answer) {
  const content = (question + ' ' + answer).toLowerCase();
  const useCases = [];

  // User characteristics / accessibility
  if (/elderly|senior|aging|arthritis|limited mobility|older/i.test(content)) useCases.push('elderly-friendly');
  if (/lightweight|easy to use|ergonomic|comfortable|effortless/i.test(content)) useCases.push('ergonomic');

  // Household types
  if (/family|families|children|kids|busy household/i.test(content)) useCases.push('family-homes');
  if (/pet|dog|cat|fur|dander|animal hair/i.test(content)) useCases.push('homes-with-pets');
  if (/allergy|allergies|asthma|hepa|filtration|dust|pollen/i.test(content)) useCases.push('allergy-sufferers');

  // Space considerations
  if (/large home|big home|multi-story|multi-room|whole house|spacious/i.test(content)) useCases.push('large-homes');
  if (/small|apartment|compact|studio|limited space/i.test(content)) useCases.push('small-spaces');

  // Surface types
  if (/carpet|rug|soft floor/i.test(content)) useCases.push('carpet-cleaning');
  if (/hard floor|hardwood|tile|laminate/i.test(content)) useCases.push('hard-floors');

  // Use patterns
  if (/quick clean|daily|everyday|regular/i.test(content)) useCases.push('daily-cleaning');
  if (/deep clean|thorough|intensive/i.test(content)) useCases.push('deep-cleaning');
  if (/cordless|portable|handheld|car|stairs/i.test(content)) useCases.push('portability');

  return [...new Set(useCases)];
}

/**
 * Generate RAG-optimized text chunks from product
 */
function toRAGChunks(product) {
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

  if (product.description) {
    chunks.push({
      content: sanitizeChunkText(`${product.name}${product.subtitle ? ' - ' + product.subtitle : ''}\n\n${product.description}`),
      chunkType: 'product-overview',
      metadata: { ...baseMetadata, price: product.price },
    });
  }

  if (product.features && product.features.length > 0) {
    chunks.push({
      content: sanitizeChunkText(`${product.name} Features:\n${product.features.map(f => '• ' + f).join('\n')}`),
      chunkType: 'product-features',
      metadata: baseMetadata,
    });
  }

  if (product.keyBenefits && product.keyBenefits.length > 0) {
    chunks.push({
      content: sanitizeChunkText(`${product.name} Key Benefits:\n${product.keyBenefits.map(b => '• ' + b).join('\n')}`),
      chunkType: 'product-benefits',
      metadata: baseMetadata,
    });
  }

  if (product.specs && Object.keys(product.specs).length > 0) {
    const specText = Object.entries(product.specs)
      .map(([key, value]) => `${key.replace(/_/g, ' ')}: ${value}`)
      .join('\n');
    chunks.push({
      content: sanitizeChunkText(`${product.name} Specifications:\n${specText}`),
      chunkType: 'product-specs',
      metadata: baseMetadata,
    });
  }

  if (product.inTheBox && product.inTheBox.length > 0) {
    chunks.push({
      content: sanitizeChunkText(`${product.name} - What's in the box:\n${product.inTheBox.map(i => '• ' + i).join('\n')}`),
      chunkType: 'product-contents',
      metadata: baseMetadata,
    });
  }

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
      content: sanitizeChunkText(`${product.name} is ${useCaseText}.${product.price ? ` Price: £${product.price}` : ''}`),
      chunkType: 'product-recommendation',
      metadata: baseMetadata,
    });
  }

  // FAQ chunks - great for question-answer retrieval
  // Split into individual Q&A chunks if combined chunk would be too large
  const MAX_CHUNK_SIZE = 4000;
  if (product.faqs && product.faqs.length > 0) {
    const faqText = product.faqs
      .map(faq => `Q: ${faq.question}\nA: ${faq.answer}`)
      .join('\n\n');
    const combinedContent = `${product.name} - Frequently Asked Questions:\n\n${faqText}`;

    if (combinedContent.length <= MAX_CHUNK_SIZE) {
      // Small enough to keep as single chunk
      chunks.push({
        content: sanitizeChunkText(combinedContent),
        chunkType: 'product-faq',
        metadata: { ...baseMetadata, faqCount: product.faqs.length },
      });
    } else {
      // Split into individual Q&A chunks
      product.faqs.forEach((faq, index) => {
        chunks.push({
          content: sanitizeChunkText(`${product.name} - FAQ:\n\nQ: ${faq.question}\nA: ${faq.answer}`),
          chunkType: 'product-faq',
          metadata: { ...baseMetadata, faqIndex: index + 1, faqCount: product.faqs.length },
        });
      });
    }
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
        content: sanitizeChunkText(`${reviewsHeader}:\n\n${reviewText}`),
        chunkType: 'product-reviews',
        metadata: {
          ...baseMetadata,
          aggregateRating: product.aggregateRating,
          totalReviews: product.totalReviews,
        },
      });
    }
  }

  return chunks;
}

/**
 * Generate RAG chunks from informational page data
 */
function toInformationalRAGChunks(data) {
  const chunks = [];
  const baseMetadata = {
    title: data.title,
    pageSubtype: data.pageSubtype,
    category: data.category,
    relatedProductLine: data.relatedProductLine,
    sourceUrl: data.sourceUrl,
  };

  // Main overview chunk
  if (data.title && data.description) {
    chunks.push({
      content: sanitizeChunkText(`${data.title}${data.subtitle ? ' - ' + data.subtitle : ''}\n\n${data.description}`),
      chunkType: 'informational-overview',
      metadata: baseMetadata,
    });
  }

  // Content sections chunk (technology explanations, feature details)
  if (data.contentSections && data.contentSections.length > 0) {
    const sectionsText = data.contentSections
      .filter(s => s.text)
      .map(s => `${s.title}\n${s.text}`)
      .join('\n\n');

    if (sectionsText.length > 50) {
      chunks.push({
        content: sanitizeChunkText(`${data.title} - ${data.pageSubtype}:\n\n${sectionsText}`),
        chunkType: 'informational-content',
        metadata: baseMetadata,
      });
    }
  }

  // Key points chunk
  if (data.keyPoints && data.keyPoints.length > 0) {
    chunks.push({
      content: sanitizeChunkText(`${data.title} - Key Points:\n${data.keyPoints.map(p => '• ' + p).join('\n')}`),
      chunkType: 'informational-highlights',
      metadata: baseMetadata,
    });
  }

  // Variants listing chunk (for /all pages)
  if (data.pageSubtype === 'all-variants' && data.variants && data.variants.length > 0) {
    const variantText = data.variants.map(v => `• ${v.name}`).join('\n');
    chunks.push({
      content: sanitizeChunkText(`${data.relatedProductLine || data.title} - Available Variants:\n${variantText}`),
      chunkType: 'informational-variants',
      metadata: { ...baseMetadata, variantCount: data.variants.length },
    });
  }

  // FAQ chunks - generate individual chunks for better retrieval
  if (data.faqs && data.faqs.length > 0) {
    data.faqs.forEach((faq) => {
      const useCases = classifyFAQUseCases(faq.question, faq.answer);
      chunks.push({
        content: sanitizeChunkText(`Q: ${faq.question}\nA: ${faq.answer}`),
        chunkType: 'informational-faq',
        metadata: {
          ...baseMetadata,
          question: faq.question.substring(0, 200),
          useCases: useCases.join(','),
        },
      });
    });
  }

  return chunks;
}

/**
 * Generate RAG chunks from support data
 */
function toSupportRAGChunks(data) {
  const chunks = [];
  const baseMetadata = {
    title: data.title,
    category: data.category,
    productLine: data.inferredProductLine,
    symptoms: data.symptoms,
    difficulty: data.difficulty,
    sourceUrl: data.sourceUrl,
  };

  // Problem chunk
  chunks.push({
    content: sanitizeChunkText(data.subtitle ? `${data.title}\n${data.subtitle}` : data.title),
    chunkType: 'support-problem',
    metadata: baseMetadata,
  });

  // Solution chunk
  if (data.solution && data.solution.length > 100) {
    chunks.push({
      content: sanitizeChunkText(`${data.title}\n\n${data.solution.substring(0, 1500)}`),
      chunkType: 'support-solution',
      metadata: baseMetadata,
    });
  }

  // Steps chunk
  if (data.steps && data.steps.length > 0) {
    const stepsText = data.steps.map(s => `${s.number}. ${s.text}`).join('\n');
    chunks.push({
      content: sanitizeChunkText(`${data.title} - Step-by-step guide:\n\n${stepsText}`),
      chunkType: 'support-steps',
      metadata: { ...baseMetadata, stepCount: data.steps.length },
    });
  }

  // Symptoms chunk
  if (data.symptoms && data.symptoms.length > 0) {
    chunks.push({
      content: sanitizeChunkText(`If your ${data.inferredProductLine || 'Dyson'} has these symptoms: ${data.symptoms.join(', ')}. This article about "${data.title}" may help.`),
      chunkType: 'support-symptoms',
      metadata: baseMetadata,
    });
  }

  return chunks;
}

/**
 * Parse command line arguments
 */
function parseArgs() {
  const args = process.argv.slice(2);
  const options = {
    limit: null,
    type: null,  // 'product', 'listing', 'support'
    verbose: false,
  };

  for (const arg of args) {
    if (arg.startsWith('--limit=')) {
      options.limit = parseInt(arg.split('=')[1]);
    } else if (arg.startsWith('--type=')) {
      options.type = arg.split('=')[1];
    } else if (arg === '--verbose' || arg === '-v') {
      options.verbose = true;
    }
  }

  return options;
}

/**
 * Main extraction function
 */
async function main() {
  const options = parseArgs();
  const cacheDir = resolveConfigPath(config.output.cacheDir);
  const extractedDir = resolveConfigPath(config.output.extractedDir);

  console.log('='.repeat(60));
  console.log('Cheerio-based Content Extractor');
  console.log('(No browser, no network requests)');
  console.log('='.repeat(60));
  console.log(`Cache directory: ${cacheDir}`);
  console.log(`Output directory: ${extractedDir}`);
  if (options.limit) console.log(`Limit: ${options.limit}`);
  if (options.type) console.log(`Type filter: ${options.type}`);
  console.log('');

  // Ensure output directory exists
  await fs.mkdir(extractedDir, { recursive: true });

  // Find all cached HTML files
  const files = await fs.readdir(cacheDir);
  const htmlFiles = files.filter(f => f.endsWith('.html'));

  console.log(`Found ${htmlFiles.length} cached HTML files\n`);

  const results = {
    products: [],
    reviews: [],  // Temporary storage for merging into products
    listings: [],
    support: [],
    informational: [],  // Technology, features, overview pages
    errors: [],
  };

  let processed = 0;
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');

  for (const htmlFile of htmlFiles) {
    if (options.limit && processed >= options.limit) break;

    // Read metadata to get URL
    const metaFile = htmlFile.replace('.html', '.meta.json');
    const metaPath = path.join(cacheDir, metaFile);

    let url = null;
    let pageType = null;

    try {
      const metaContent = await fs.readFile(metaPath, 'utf-8');
      const meta = JSON.parse(metaContent);
      url = meta.url;
      // Always re-classify URLs to pick up config changes (e.g., review pages)
      pageType = classifyUrl(url);
    } catch {
      console.log(`  [SKIP] No metadata for ${htmlFile}`);
      continue;
    }

    // Apply type filter
    if (options.type && pageType !== options.type) {
      continue;
    }

    // Skip non-extractable types
    if (!pageType || !['product', 'review', 'listing', 'support', 'informational'].includes(pageType)) {
      continue;
    }

    processed++;
    console.log(`[${processed}] [${pageType}] ${url}`);

    try {
      // Read HTML file
      const htmlPath = path.join(cacheDir, htmlFile);
      const html = await fs.readFile(htmlPath, 'utf-8');

      // Parse with Cheerio (fast, no JS execution)
      const $ = cheerio.load(html);

      // Extract based on page type
      if (pageType === 'product') {
        const product = extractProduct($, url);
        const validation = validateProduct(product);

        // Skip products without images - they won't be useful without visuals
        if (!product.images || product.images.length === 0) {
          console.log(`    Skipped: No images found`);
          results.errors.push({ url, pageType, errors: ['No images found - skipping product'] });
          continue;
        }

        if (validation.valid) {
          results.products.push({
            ...toProductRecord(product),
            specs: product.specs,
            images: product.images,
            raw: product,
          });

          if (options.verbose && validation.warnings.length > 0) {
            console.log(`    Warnings: ${validation.warnings.join(', ')}`);
          }
        } else {
          console.log(`    Errors: ${validation.errors.join(', ')}`);
          results.errors.push({ url, pageType, errors: validation.errors });
        }
      } else if (pageType === 'review') {
        const reviewData = extractReviews($, url);
        if (reviewData.reviews.length > 0 || reviewData.aggregateRating) {
          results.reviews.push(reviewData);
          console.log(`    Found ${reviewData.reviews.length} reviews, rating: ${reviewData.aggregateRating?.ratingValue || 'N/A'}/5`);
        } else {
          console.log(`    No reviews found`);
        }
      } else if (pageType === 'listing') {
        const listing = extractListing($, url);
        results.listings.push(listing);
        console.log(`    Found ${listing.totalProducts} products`);
      } else if (pageType === 'support') {
        const support = extractSupport($, url);
        if (support.title) {
          results.support.push(support);
        } else {
          results.errors.push({ url, pageType, errors: ['Missing title'] });
        }
      } else if (pageType === 'informational') {
        const info = extractInformational($, url);
        if (info.title || info.description) {
          results.informational.push(info);
          console.log(`    [${info.pageSubtype}] ${info.title || 'No title'}`);
        } else {
          results.errors.push({ url, pageType, errors: ['Missing title and description'] });
        }
      }

    } catch (error) {
      console.log(`    Error: ${error.message}`);
      results.errors.push({ url, pageType, errors: [error.message] });
    }
  }

  // Merge reviews into their parent products
  if (results.reviews.length > 0) {
    console.log('\n' + '='.repeat(60));
    console.log('Merging reviews into products...');

    // Create a map of parent product URL to reviews
    const reviewsByProductUrl = new Map();
    for (const reviewData of results.reviews) {
      reviewsByProductUrl.set(reviewData.parentProductUrl, reviewData);
    }

    // Merge reviews into products
    let mergedCount = 0;
    for (const product of results.products) {
      const productUrl = product.source_url;
      const reviewData = reviewsByProductUrl.get(productUrl);
      if (reviewData) {
        product.aggregate_rating = reviewData.aggregateRating?.ratingValue || null;
        product.total_reviews = reviewData.aggregateRating?.reviewCount || reviewData.reviews.length;
        product.reviews = JSON.stringify(reviewData.reviews);
        // Also update the raw data for RAG chunk generation
        if (product.raw) {
          product.raw.aggregateRating = reviewData.aggregateRating?.ratingValue;
          product.raw.totalReviews = reviewData.aggregateRating?.reviewCount;
          product.raw.reviews = reviewData.reviews;
        }
        mergedCount++;
        console.log(`  Merged ${reviewData.reviews.length} reviews into ${product.name}`);
      }
    }
    console.log(`Merged reviews into ${mergedCount} products`);
  }

  // Save results
  console.log('\n' + '='.repeat(60));
  console.log('Saving results...');

  if (results.products.length > 0) {
    const productsPath = path.join(extractedDir, `products_${timestamp}.json`);
    await fs.writeFile(productsPath, JSON.stringify(results.products, null, 2));
    console.log(`Saved ${results.products.length} products to ${productsPath}`);

    // Generate RAG chunks
    const allChunks = [];
    for (const product of results.products) {
      const chunks = toRAGChunks(product.raw);
      allChunks.push(...chunks);
    }
    const chunksPath = path.join(extractedDir, `chunks_${timestamp}.json`);
    await fs.writeFile(chunksPath, JSON.stringify(allChunks, null, 2));
    console.log(`Generated ${allChunks.length} RAG chunks to ${chunksPath}`);
  }

  if (results.support.length > 0) {
    const supportPath = path.join(extractedDir, `support_${timestamp}.json`);
    await fs.writeFile(supportPath, JSON.stringify(results.support, null, 2));
    console.log(`Saved ${results.support.length} support articles to ${supportPath}`);

    // Generate support RAG chunks
    const supportChunks = [];
    for (const support of results.support) {
      const chunks = toSupportRAGChunks(support);
      supportChunks.push(...chunks);
    }
    if (supportChunks.length > 0) {
      const supportChunksPath = path.join(extractedDir, `support_chunks_${timestamp}.json`);
      await fs.writeFile(supportChunksPath, JSON.stringify(supportChunks, null, 2));
      console.log(`Generated ${supportChunks.length} support RAG chunks`);
    }
  }

  if (results.listings.length > 0) {
    const listingsPath = path.join(extractedDir, `listings_${timestamp}.json`);
    await fs.writeFile(listingsPath, JSON.stringify(results.listings, null, 2));
    console.log(`Saved ${results.listings.length} listings to ${listingsPath}`);
  }

  if (results.informational.length > 0) {
    const infoPath = path.join(extractedDir, `informational_${timestamp}.json`);
    await fs.writeFile(infoPath, JSON.stringify(results.informational, null, 2));
    console.log(`Saved ${results.informational.length} informational pages to ${infoPath}`);

    // Generate informational RAG chunks
    const infoChunks = [];
    for (const info of results.informational) {
      const chunks = toInformationalRAGChunks(info);
      infoChunks.push(...chunks);
    }
    if (infoChunks.length > 0) {
      const infoChunksPath = path.join(extractedDir, `informational_chunks_${timestamp}.json`);
      await fs.writeFile(infoChunksPath, JSON.stringify(infoChunks, null, 2));
      console.log(`Generated ${infoChunks.length} informational RAG chunks`);
    }
  }

  if (results.errors.length > 0) {
    const errorsPath = path.join(extractedDir, `errors_${timestamp}.json`);
    await fs.writeFile(errorsPath, JSON.stringify(results.errors, null, 2));
    console.log(`Saved ${results.errors.length} errors to ${errorsPath}`);
  }

  // Summary
  console.log('\n' + '='.repeat(60));
  console.log('Extraction Complete!');
  console.log('='.repeat(60));
  console.log(`Processed: ${processed} files`);
  console.log(`Products: ${results.products.length}`);
  console.log(`Informational: ${results.informational.length}`);
  console.log(`Listings: ${results.listings.length}`);
  console.log(`Support: ${results.support.length}`);
  console.log(`Errors: ${results.errors.length}`);
}

main().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});
