/**
 * Dyson Content Extractor
 *
 * Processes cached HTML files and extracts structured data using JSDOM.
 * Usage:
 *   node scripts/scrape/extract.js
 *   node scripts/scrape/extract.js --type=product
 *   node scripts/scrape/extract.js --limit=10
 */

import { JSDOM } from 'jsdom';
import fs from 'fs/promises';
import path from 'path';
import { config, classifyUrl } from './config.js';
import {
  extractProduct,
  validateProduct,
  toProductRecord,
  toSpecsRecord,
  toSupportLinksRecords,
  toRAGChunks as productToRAGChunks,
} from './extractors/product-extractor.js';
import {
  extractSupport,
  validateSupport,
  toSupportRecord,
  toRAGChunks as supportToRAGChunks,
  toFAQPairs,
} from './extractors/support-extractor.js';

// Parse command line arguments
function parseArgs() {
  const args = {
    type: null, // Filter by page type (product, support, guide, etc.)
    limit: 0,   // Limit number of pages to process (0 = all)
    verbose: false,
  };

  for (const arg of process.argv.slice(2)) {
    if (arg.startsWith('--type=')) {
      args.type = arg.split('=')[1];
    } else if (arg.startsWith('--limit=')) {
      args.limit = parseInt(arg.split('=')[1], 10);
    } else if (arg === '--verbose' || arg === '-v') {
      args.verbose = true;
    }
  }

  return args;
}

/**
 * Create a mock Playwright page object from HTML using JSDOM
 */
function createMockPage(html, url) {
  const dom = new JSDOM(html, { url });
  const document = dom.window.document;

  return {
    evaluate: async (fn, args) => {
      // The extractors use page.evaluate() - we need to run the function
      // with document as the context
      const { selectors, commonSelectors, url: pageUrl } = args;

      // Create a sandboxed function that has access to document
      const sandboxedFn = new Function(
        'document',
        'selectors',
        'commonSelectors',
        'url',
        `
        const getText = (selector) => {
          const el = document.querySelector(selector);
          return el?.textContent?.trim() || null;
        };

        const getAllText = (selector) => {
          return Array.from(document.querySelectorAll(selector))
            .map(el => el.textContent?.trim())
            .filter(Boolean);
        };

        const getAttr = (selector, attr) => {
          const el = document.querySelector(selector);
          return el?.getAttribute(attr) || null;
        };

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

        ${fn.toString().replace(/^\([^)]*\)\s*=>\s*\{/, '').replace(/\}$/, '')}
        `
      );

      try {
        return sandboxedFn(document, selectors, commonSelectors, pageUrl);
      } catch (error) {
        console.error('Evaluation error:', error.message);
        return null;
      }
    },
  };
}

/**
 * Simplified extractor that works directly with JSDOM
 */
function extractFromDOM(dom, url, pageType) {
  const document = dom.window.document;

  const getText = (selector) => {
    const el = document.querySelector(selector);
    return el?.textContent?.trim() || null;
  };

  const getAllText = (selector) => {
    return Array.from(document.querySelectorAll(selector))
      .map(el => el.textContent?.trim())
      .filter(Boolean);
  };

  const getAttr = (selector, attr) => {
    const el = document.querySelector(selector);
    return el?.getAttribute(attr) || null;
  };

  const getLinks = (pattern) => {
    const links = [];
    document.querySelectorAll('a[href]').forEach(a => {
      const href = a.href || a.getAttribute('href');
      if (href && pattern.test(href)) {
        links.push({ url: href, text: a.textContent?.trim() || '' });
      }
    });
    return links;
  };

  if (pageType === 'product') {
    return extractProductFromDOM(document, url, getText, getAllText, getAttr, getLinks);
  } else if (pageType === 'support') {
    return extractSupportFromDOM(document, url, getText, getAllText, getAttr, getLinks);
  }

  return null;
}

/**
 * Extract product data from DOM
 */
function extractProductFromDOM(document, url, getText, getAllText, getAttr, getLinks) {
  // Product name
  const name = getText('.product-hero__line1') ||
               getText('.product-hero__title') ||
               getText('[data-testid="product-title"]') ||
               getText('h1');

  const subtitle = getText('.product-hero__line2') ||
                  getText('.product-hero__subtitle');

  // SKU
  let sku = getAttr('[data-sku]', 'data-sku') ||
            getAttr('[data-product-id]', 'data-product-id');

  // Always extract URL slug for image matching (listing pages use URL-based format)
  let urlSlug = null;
  const urlSlugMatch = url.match(/\/([^\/]+)\/?$/);
  if (urlSlugMatch) {
    urlSlug = urlSlugMatch[1].toUpperCase().replace(/-/g, '_');
  }

  // Fall back to URL slug for SKU if no data attribute found
  if (!sku) {
    sku = urlSlug;
  }

  // Price
  let price = null;
  let originalPrice = null;
  const priceSelectors = ['span.price', '.price__value', '.product-price', '[data-testid="price"]'];
  for (const sel of priceSelectors) {
    const priceEl = document.querySelector(sel);
    if (priceEl) {
      const priceMatch = priceEl.textContent?.match(/£([\d,]+(?:\.\d{2})?)/);
      if (priceMatch) {
        price = parseFloat(priceMatch[1].replace(',', ''));
        break;
      }
    }
  }

  // Category from URL
  let category = 'general';
  if (url.includes('vacuum') || url.includes('floor-care')) category = 'vacuum';
  else if (url.includes('air-treatment') || url.includes('purifier')) category = 'air';
  else if (url.includes('hair-care') || url.includes('hair')) category = 'hair';
  else if (url.includes('lighting')) category = 'lighting';

  // Description
  const description = getText('.product-description') ||
                     getText('[data-testid="product-description"]') ||
                     getAttr('meta[name="description"]', 'content');

  // Features
  const features = [];
  document.querySelectorAll('.feature-item, [data-testid="feature"], .product-features li').forEach(el => {
    const text = el.textContent?.trim();
    if (text && text.length > 5 && text.length < 500) {
      features.push(text);
    }
  });

  // Specs
  const specs = {};
  document.querySelectorAll('.spec-table tr, .specifications tr').forEach(row => {
    const cells = row.querySelectorAll('td, th');
    if (cells.length >= 2) {
      const key = cells[0].textContent?.trim();
      const value = cells[1].textContent?.trim();
      if (key && value) {
        specs[key.toLowerCase().replace(/\s+/g, '_')] = value;
      }
    }
  });

  // Images
  const images = [];
  document.querySelectorAll('.gallery img, .product-gallery img, picture img').forEach(img => {
    const src = img.src || img.getAttribute('data-src');
    if (src && !images.includes(src) && !src.includes('data:image')) {
      images.push(src);
    }
  });

  // Series detection
  let series = null;
  const seriesPatterns = [/V(\d+)/i, /Gen(\d+)/i, /Supersonic/i, /Airwrap/i, /Corrale/i, /Purifier/i, /Detect/i, /Outsize/i];
  for (const pattern of seriesPatterns) {
    const match = (name || url).match(pattern);
    if (match) {
      series = match[0].toUpperCase();
      break;
    }
  }

  // Support/Guide links
  const supportLinks = getLinks(/\/support\//i).slice(0, 10);
  const guideLinks = getLinks(/\/(guide|manual|journey\/guides)\//i).slice(0, 10);

  // Classification
  const content = ((name || '') + ' ' + (subtitle || '') + ' ' + (description || '') + ' ' + features.join(' ')).toLowerCase();

  const featureTags = [];
  if (content.includes('pet') || content.includes('animal')) featureTags.push('pet-hair');
  if (content.includes('allergy') || content.includes('hepa')) featureTags.push('allergy-friendly');
  if (content.includes('cordless')) featureTags.push('cordless');
  if (content.includes('laser') || content.includes('detect')) featureTags.push('laser-detect');
  if (content.includes('smart') || content.includes('app')) featureTags.push('smart-connected');
  if (content.includes('powerful') || content.includes('suction')) featureTags.push('powerful');
  if (content.includes('lightweight')) featureTags.push('lightweight');

  const useCases = [];
  if (content.includes('pet')) useCases.push('homes-with-pets');
  if (content.includes('allergy') || content.includes('hepa')) useCases.push('allergy-sufferers');
  if (content.includes('large') || content.includes('whole home')) useCases.push('large-homes');
  if (content.includes('compact') || content.includes('small')) useCases.push('small-spaces');
  if (content.includes('stairs') || content.includes('car')) useCases.push('stairs-and-car');

  let priceTier = null;
  if (price) {
    if (price < 300) priceTier = 'budget';
    else if (price < 500) priceTier = 'mid-range';
    else if (price < 700) priceTier = 'premium';
    else priceTier = 'flagship';
  }

  return {
    sku,
    urlSlug, // URL-based slug for matching with listing page images
    name,
    subtitle,
    category,
    series,
    price,
    originalPrice,
    priceTier,
    description,
    features,
    specs,
    images,
    featureTags: [...new Set(featureTags)],
    useCases: [...new Set(useCases)],
    supportLinks,
    guideLinks,
    sourceUrl: url,
    extractedAt: new Date().toISOString(),
  };
}

/**
 * Extract support data from DOM
 */
function extractSupportFromDOM(document, url, getText, getAllText, getAttr, getLinks) {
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
    const el = document.querySelector(sel);
    if (el) {
      const paragraphs = el.querySelectorAll('p, li, h2, h3');
      solution = Array.from(paragraphs)
        .map(p => {
          const tag = p.tagName.toLowerCase();
          const text = p.textContent?.trim();
          if (!text || text.length < 5) return null;
          if (tag.startsWith('h')) return `\n## ${text}\n`;
          if (tag === 'li') return `• ${text}`;
          return text;
        })
        .filter(Boolean)
        .join('\n\n');
      if (solution.length > 100) break;
    }
  }

  // Steps
  const steps = [];
  document.querySelectorAll('.step-by-step li, .instruction-step, [data-testid="step"], .numbered-steps li').forEach((el, i) => {
    const text = el.textContent?.trim();
    if (text && text.length > 5) {
      steps.push({ number: i + 1, text });
    }
  });

  // Extract URL slug for image matching (listing pages use this format)
  let urlSlug = null;
  const urlSlugMatch = url.match(/\/([^\/]+)\/?$/);
  if (urlSlugMatch) {
    urlSlug = urlSlugMatch[1].toUpperCase().replace(/-/g, '_');
  }

  // Infer product from URL
  let inferredProductLine = null;
  const productPatterns = /V\d+|Gen\d+|Supersonic|Airwrap|Corrale|Purifier|Detect|Outsize/gi;
  const urlMatch = url.match(productPatterns);
  if (urlMatch) {
    inferredProductLine = urlMatch[0].toUpperCase();
  }

  // Symptoms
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
 * Generate RAG chunks from extracted data
 */
function generateRAGChunks(data, pageType) {
  const chunks = [];

  if (pageType === 'product' && data.name) {
    const baseMetadata = {
      sku: data.sku,
      name: data.name,
      category: data.category,
      series: data.series,
      priceTier: data.priceTier,
      featureTags: data.featureTags,
      useCases: data.useCases,
      sourceUrl: data.sourceUrl,
    };

    // Overview chunk
    if (data.description) {
      chunks.push({
        content: `${data.name}${data.subtitle ? ' - ' + data.subtitle : ''}\n\n${data.description}`,
        chunkType: 'product-overview',
        metadata: { ...baseMetadata, price: data.price },
      });
    }

    // Features chunk
    if (data.features && data.features.length > 0) {
      chunks.push({
        content: `${data.name} Features:\n${data.features.map(f => '• ' + f).join('\n')}`,
        chunkType: 'product-features',
        metadata: baseMetadata,
      });
    }

    // Use case chunk
    if (data.useCases && data.useCases.length > 0) {
      const useCaseDescriptions = {
        'homes-with-pets': 'excellent for homes with pets',
        'allergy-sufferers': 'ideal for allergy sufferers',
        'large-homes': 'suitable for large homes',
        'small-spaces': 'perfect for small apartments',
        'stairs-and-car': 'great for stairs and car cleaning',
      };
      const useCaseText = data.useCases.map(uc => useCaseDescriptions[uc] || uc).join(', ');
      chunks.push({
        content: `${data.name} is ${useCaseText}.${data.price ? ` Price: £${data.price}` : ''}`,
        chunkType: 'product-recommendation',
        metadata: baseMetadata,
      });
    }
  }

  if (pageType === 'support' && data.title) {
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
      content: data.subtitle ? `${data.title}\n${data.subtitle}` : data.title,
      chunkType: 'support-problem',
      metadata: baseMetadata,
    });

    // Solution chunk
    if (data.solution && data.solution.length > 100) {
      chunks.push({
        content: `${data.title}\n\n${data.solution.substring(0, 1500)}`,
        chunkType: 'support-solution',
        metadata: baseMetadata,
      });
    }

    // Steps chunk
    if (data.steps && data.steps.length > 0) {
      const stepsText = data.steps.map(s => `${s.number}. ${s.text}`).join('\n');
      chunks.push({
        content: `${data.title} - Step-by-step guide:\n\n${stepsText}`,
        chunkType: 'support-steps',
        metadata: { ...baseMetadata, stepCount: data.steps.length },
      });
    }

    // Symptoms chunk
    if (data.symptoms && data.symptoms.length > 0) {
      chunks.push({
        content: `If your ${data.inferredProductLine || 'Dyson'} has these symptoms: ${data.symptoms.join(', ')}. This article about "${data.title}" may help.`,
        chunkType: 'support-symptoms',
        metadata: baseMetadata,
      });
    }
  }

  return chunks;
}

/**
 * Main extraction process
 */
async function runExtraction() {
  const args = parseArgs();
  const cacheDir = config.output.cacheDir;
  const outputDir = config.output.extractedDir || path.join(path.dirname(cacheDir), 'extracted');

  console.log('Starting extraction from cached HTML files...\n');

  // Ensure output directory exists
  await fs.mkdir(outputDir, { recursive: true });

  // Get all meta.json files
  const files = await fs.readdir(cacheDir);
  const metaFiles = files.filter(f => f.endsWith('.meta.json'));

  console.log(`Found ${metaFiles.length} cached pages\n`);

  const results = {
    products: [],
    support: [],
    other: [],
    errors: [],
    chunks: [],
  };

  let processed = 0;
  let skipped = 0;

  for (const metaFile of metaFiles) {
    if (args.limit > 0 && processed >= args.limit) break;

    try {
      // Read metadata
      const metaPath = path.join(cacheDir, metaFile);
      const metaContent = await fs.readFile(metaPath, 'utf-8');
      const meta = JSON.parse(metaContent);

      // Classify URL - classifyUrl returns the type string directly
      const pageType = classifyUrl(meta.url);

      // Filter by type if specified
      if (args.type && pageType !== args.type) {
        skipped++;
        continue;
      }

      // Skip non-product/support for now
      if (pageType !== 'product' && pageType !== 'support') {
        skipped++;
        continue;
      }

      // Read HTML
      const htmlFile = metaFile.replace('.meta.json', '.html');
      const htmlPath = path.join(cacheDir, htmlFile);
      const html = await fs.readFile(htmlPath, 'utf-8');

      // Parse with JSDOM
      const dom = new JSDOM(html, { url: meta.url });

      // Extract data
      const data = extractFromDOM(dom, meta.url, pageType);

      if (data) {
        // Generate RAG chunks
        const chunks = generateRAGChunks(data, pageType);
        results.chunks.push(...chunks);

        if (pageType === 'product') {
          results.products.push(data);
        } else if (pageType === 'support') {
          results.support.push(data);
        }

        processed++;

        if (args.verbose || processed % 50 === 0) {
          console.log(`[${processed}] ${pageType}: ${data.name || data.title || meta.url}`);
        }
      }

      // Cleanup DOM
      dom.window.close();

    } catch (error) {
      results.errors.push({
        file: metaFile,
        error: error.message,
      });
      if (args.verbose) {
        console.error(`Error processing ${metaFile}:`, error.message);
      }
    }
  }

  // Save results
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');

  await fs.writeFile(
    path.join(outputDir, `products_${timestamp}.json`),
    JSON.stringify(results.products, null, 2)
  );

  await fs.writeFile(
    path.join(outputDir, `support_${timestamp}.json`),
    JSON.stringify(results.support, null, 2)
  );

  await fs.writeFile(
    path.join(outputDir, `chunks_${timestamp}.json`),
    JSON.stringify(results.chunks, null, 2)
  );

  if (results.errors.length > 0) {
    await fs.writeFile(
      path.join(outputDir, `errors_${timestamp}.json`),
      JSON.stringify(results.errors, null, 2)
    );
  }

  // Summary
  console.log('\n' + '='.repeat(50));
  console.log('EXTRACTION COMPLETE');
  console.log('='.repeat(50));
  console.log(`Products extracted: ${results.products.length}`);
  console.log(`Support articles:   ${results.support.length}`);
  console.log(`RAG chunks:         ${results.chunks.length}`);
  console.log(`Errors:             ${results.errors.length}`);
  console.log(`Skipped:            ${skipped}`);
  console.log(`\nOutput saved to: ${outputDir}`);

  // Show sample
  if (results.products.length > 0) {
    console.log('\nSample product:');
    const sample = results.products[0];
    console.log(`  Name: ${sample.name}`);
    console.log(`  Price: £${sample.price || 'N/A'}`);
    console.log(`  Category: ${sample.category}`);
    console.log(`  Features: ${sample.featureTags?.join(', ') || 'none'}`);
    console.log(`  Use cases: ${sample.useCases?.join(', ') || 'none'}`);
  }

  if (results.support.length > 0) {
    console.log('\nSample support article:');
    const sample = results.support[0];
    console.log(`  Title: ${sample.title}`);
    console.log(`  Category: ${sample.category}`);
    console.log(`  Symptoms: ${sample.symptoms?.join(', ') || 'none'}`);
    console.log(`  Difficulty: ${sample.difficulty}`);
  }

  return results;
}

// Run
runExtraction().catch(console.error);
