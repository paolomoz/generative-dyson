/**
 * Support Page Extractor
 *
 * Extracts troubleshooting and support content from Dyson support pages.
 * Handles problem/solution pairs, related products, and step-by-step guides.
 * Adds customer-focused classification for RAG retrieval.
 */

import { config } from '../config.js';

/**
 * Extract support article data from a page
 * @param {import('playwright').Page} page - Playwright page instance
 * @param {string} url - The page URL
 * @returns {Promise<Object>} - Extracted support data
 */
export async function extractSupport(page, url) {
  const selectors = config.selectors.support;
  const commonSelectors = config.selectors.common;

  const support = await page.evaluate(({ selectors, commonSelectors, url }) => {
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

    // Extract title/problem - try multiple selectors
    const title = getText('.support-article__title') ||
                 getText('[data-testid="article-title"]') ||
                 getText(selectors.problemTitle) ||
                 getText('h1');

    // Extract subtitle/summary
    const subtitle = getText('.support-article__subtitle') ||
                    getText('[data-testid="article-summary"]') ||
                    getText('.article-summary');

    // Extract main content/solution with better structure preservation
    let solution = '';
    let solutionHtml = '';
    const solutionSelectors = [
      '.support-article__content',
      '.article-content',
      '[data-testid="article-body"]',
      selectors.solution,
      commonSelectors.mainContent
    ];
    for (const sel of solutionSelectors) {
      const solutionEl = document.querySelector(sel);
      if (solutionEl) {
        solutionHtml = solutionEl.innerHTML;
        // Get text with structure preserved
        const paragraphs = solutionEl.querySelectorAll('p, li, h2, h3, h4');
        solution = Array.from(paragraphs)
          .map(p => {
            const tagName = p.tagName.toLowerCase();
            const text = p.textContent?.trim();
            if (!text || text.length < 5) return null;
            // Prefix headers for structure
            if (tagName.startsWith('h')) return `\n## ${text}\n`;
            if (tagName === 'li') return `• ${text}`;
            return text;
          })
          .filter(Boolean)
          .join('\n\n');
        break;
      }
    }

    // Extract steps if present (numbered instructions)
    const steps = [];
    const stepSelectors = [
      '.step-by-step li',
      '.instruction-step',
      '[data-testid="step"]',
      '.numbered-steps li',
      selectors.steps + ' li',
      '.step',
      '[data-step]'
    ];
    for (const sel of stepSelectors) {
      document.querySelectorAll(sel).forEach((el, index) => {
        const stepText = el.textContent?.trim();
        if (stepText && stepText.length > 5) {
          steps.push({
            number: index + 1,
            text: stepText,
            hasImage: el.querySelector('img') !== null,
          });
        }
      });
      if (steps.length > 0) break;
    }

    // Extract warning/caution messages
    const warnings = [];
    document.querySelectorAll('.warning, .caution, .alert, [data-testid="warning"], .important-note').forEach(el => {
      const text = el.textContent?.trim();
      if (text && text.length > 10) {
        warnings.push(text);
      }
    });

    // Extract video links
    const videoLinks = [];
    document.querySelectorAll('iframe[src*="youtube"], iframe[src*="vimeo"], a[href*="youtube"], a[href*="vimeo"], .video-link').forEach(el => {
      const src = el.src || el.href || el.getAttribute('data-src');
      if (src) {
        videoLinks.push({
          url: src,
          title: el.title || el.getAttribute('aria-label') || 'Video guide',
        });
      }
    });

    // Extract related products with better matching
    const relatedProducts = [];
    const productPatterns = /V\d+|Gen\d+|Supersonic|Airwrap|Corrale|Purifier|Humidify|Lightcycle|Airstrait|Detect|Outsize|Ball|Cinetic/gi;

    // From explicit product links
    const productLinkSelectors = [
      selectors.relatedProducts,
      '.product-link',
      '[data-product]',
      '.related-product',
      'a[href*="/vacuum-cleaners/"]',
      'a[href*="/hair-care/"]',
      'a[href*="/air-treatment/"]'
    ].filter(Boolean);

    for (const sel of productLinkSelectors) {
      document.querySelectorAll(sel).forEach(link => {
        const productName = link.textContent?.trim() || link.getAttribute('title');
        const productUrl = link.href;
        if (productName && !relatedProducts.some(p => p.name === productName)) {
          relatedProducts.push({ name: productName, url: productUrl });
        }
      });
    }

    // Infer product from breadcrumb, URL, or content
    let inferredProduct = null;
    let inferredProductLine = null;
    const breadcrumbs = getAllText(commonSelectors.breadcrumb + ' a, .breadcrumb a, nav[aria-label="breadcrumb"] a');
    for (const crumb of breadcrumbs) {
      const match = crumb.match(productPatterns);
      if (match) {
        inferredProduct = crumb;
        inferredProductLine = match[0].toUpperCase();
        break;
      }
    }
    // Also try URL
    if (!inferredProductLine) {
      const urlMatch = url.match(productPatterns);
      if (urlMatch) {
        inferredProductLine = urlMatch[0].toUpperCase();
      }
    }

    // === ENHANCED SYMPTOM AND ISSUE DETECTION ===
    const content = ((title || '') + ' ' + (subtitle || '') + ' ' + solution).toLowerCase();

    // Symptom keywords grouped by type
    const symptomPatterns = {
      power: ['not working', 'won\'t turn on', 'no power', 'not charging', 'dead', 'won\'t start', 'doesn\'t turn on'],
      battery: ['battery', 'charge', 'runtime', 'run time', 'dies quickly', 'not holding charge'],
      suction: ['suction', 'not picking up', 'weak', 'loss of suction', 'poor suction'],
      noise: ['noise', 'loud', 'grinding', 'rattling', 'squeaking', 'unusual sound'],
      smell: ['smell', 'odor', 'burning', 'hot'],
      blockage: ['blocked', 'clogged', 'obstruction', 'jammed', 'stuck'],
      indicator: ['flashing', 'light', 'led', 'blinking', 'error code', 'display'],
      physical: ['broken', 'cracked', 'damaged', 'loose', 'bent', 'missing'],
      filter: ['filter', 'hepa', 'dirty filter', 'wash filter'],
      brush: ['brush bar', 'brush roll', 'tangled', 'hair wrapped'],
      motor: ['motor', 'overheating', 'cut out', 'stops', 'thermal', 'shuts off'],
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

    // === ARTICLE CLASSIFICATION ===
    let category = 'general';
    let subcategory = null;

    // Primary category
    if (url.includes('troubleshoot') || content.includes('troubleshoot') || symptomTypes.length > 0) {
      category = 'troubleshooting';
      if (symptomTypes.length > 0) subcategory = symptomTypes[0];
    } else if (url.includes('setup') || content.includes('setup') || content.includes('install') || content.includes('getting started')) {
      category = 'setup';
      if (content.includes('first use')) subcategory = 'first-use';
      else if (content.includes('assemble')) subcategory = 'assembly';
      else if (content.includes('register')) subcategory = 'registration';
    } else if (content.includes('clean') || content.includes('maintain') || content.includes('care')) {
      category = 'maintenance';
      if (content.includes('filter')) subcategory = 'filter-care';
      else if (content.includes('wash')) subcategory = 'washing';
      else if (content.includes('brush')) subcategory = 'brush-care';
    } else if (content.includes('warranty') || content.includes('repair') || content.includes('service')) {
      category = 'warranty';
    } else if (content.includes('spare') || content.includes('replacement') || content.includes('parts')) {
      category = 'parts';
    } else if (url.includes('guide') || content.includes('how to') || content.includes('guide')) {
      category = 'how-to';
    }

    // === DIFFICULTY AND URGENCY ASSESSMENT ===
    let difficulty = 'easy';
    let estimatedTime = null;
    let requiresTools = false;
    let requiresContact = false;

    // Check for complexity indicators
    if (steps.length > 5) difficulty = 'moderate';
    if (steps.length > 10) difficulty = 'advanced';
    if (content.includes('technical') || content.includes('professional')) difficulty = 'advanced';
    if (content.includes('screwdriver') || content.includes('tool')) {
      difficulty = 'moderate';
      requiresTools = true;
    }
    if (content.includes('contact') || content.includes('call us') || content.includes('customer service')) {
      requiresContact = true;
    }

    // Estimate time based on steps
    if (steps.length > 0) {
      estimatedTime = steps.length <= 3 ? '5 minutes' :
                     steps.length <= 6 ? '10-15 minutes' :
                     steps.length <= 10 ? '15-30 minutes' : '30+ minutes';
    }

    // === CUSTOMER INTENT TAGS ===
    const intentTags = [];
    if (symptomTypes.length > 0) intentTags.push('fix-problem');
    if (category === 'setup') intentTags.push('get-started');
    if (category === 'maintenance') intentTags.push('maintain-product');
    if (content.includes('improve') || content.includes('better') || content.includes('optimize')) intentTags.push('improve-performance');
    if (content.includes('replace') || content.includes('buy')) intentTags.push('buy-parts');
    if (content.includes('warranty') || content.includes('repair')) intentTags.push('get-service');

    // Extract description/summary
    const description = subtitle ||
                       getText('meta[name="description"]') ||
                       (solution ? solution.substring(0, 300) : null);

    // Get related support/guide links
    const relatedLinks = getLinks(/\/support\//i).slice(0, 5);
    const guideLinks = getLinks(/\/(guide|journey\/guides|how-to)\//i).slice(0, 5);

    return {
      // Core content
      title,
      subtitle,
      description,
      solution,
      steps,
      warnings,

      // Classification
      category,
      subcategory,
      symptoms: [...new Set(symptoms)],
      symptomTypes: [...new Set(symptomTypes)],
      intentTags: [...new Set(intentTags)],

      // Product association
      relatedProducts,
      inferredProduct,
      inferredProductLine,

      // Customer-useful metadata
      difficulty,
      estimatedTime,
      requiresTools,
      requiresContact,

      // Media and links
      videoLinks,
      relatedLinks,
      guideLinks,

      // Metadata
      sourceUrl: url,
      extractedAt: new Date().toISOString(),
    };
  }, { selectors, commonSelectors, url });

  return support;
}

/**
 * Validate extracted support data
 * @param {Object} support - Extracted support article
 * @returns {Object} - Validation result with quality score
 */
export function validateSupport(support) {
  const errors = [];
  const warnings = [];
  let qualityScore = 100;

  // Critical fields
  if (!support.title) {
    errors.push('Missing article title');
    qualityScore -= 30;
  }
  if (!support.solution || support.solution.length < 50) {
    warnings.push('Solution content is short or missing');
    qualityScore -= 20;
  }

  // Customer-useful classification
  if (!support.symptoms || support.symptoms.length === 0) {
    warnings.push('No symptom keywords detected');
    qualityScore -= 5;
  }
  if (!support.category || support.category === 'general') {
    warnings.push('Article category not identified');
    qualityScore -= 5;
  }
  if (!support.inferredProductLine) {
    warnings.push('Could not identify related product line');
    qualityScore -= 5;
  }
  if (support.steps && support.steps.length > 0) {
    qualityScore += 10; // Bonus for having clear steps
  }
  if (support.videoLinks && support.videoLinks.length > 0) {
    qualityScore += 5; // Bonus for video content
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    qualityScore: Math.min(100, Math.max(0, qualityScore)),
  };
}

/**
 * Convert support article to database record format
 * @param {Object} support - Extracted support data
 * @returns {Object} - Database-ready record
 */
export function toSupportRecord(support) {
  return {
    title: support.title || 'Support Article',
    subtitle: support.subtitle,
    category: support.category,
    subcategory: support.subcategory,
    symptoms: Array.isArray(support.symptoms) ? support.symptoms.join(',') : support.symptoms,
    symptom_types: Array.isArray(support.symptomTypes) ? support.symptomTypes.join(',') : support.symptomTypes,
    intent_tags: Array.isArray(support.intentTags) ? support.intentTags.join(',') : support.intentTags,
    solution: support.solution,
    steps_json: support.steps && support.steps.length > 0 ? JSON.stringify(support.steps) : null,
    warnings_json: support.warnings && support.warnings.length > 0 ? JSON.stringify(support.warnings) : null,
    difficulty: support.difficulty,
    estimated_time: support.estimatedTime,
    requires_tools: support.requiresTools || false,
    requires_contact: support.requiresContact || false,
    related_products: support.relatedProducts?.map(p => p.name).join(','),
    inferred_product: support.inferredProduct,
    inferred_product_line: support.inferredProductLine,
    video_links_json: support.videoLinks && support.videoLinks.length > 0 ? JSON.stringify(support.videoLinks) : null,
    source_url: support.sourceUrl,
    extracted_at: support.extractedAt,
  };
}

/**
 * Generate RAG-optimized text chunks from support article
 * @param {Object} support - Extracted support data
 * @returns {Array<Object>} - Chunks ready for embedding
 */
export function toRAGChunks(support) {
  const chunks = [];
  const baseMetadata = {
    title: support.title,
    category: support.category,
    subcategory: support.subcategory,
    productLine: support.inferredProductLine,
    symptoms: support.symptoms,
    symptomTypes: support.symptomTypes,
    intentTags: support.intentTags,
    difficulty: support.difficulty,
    sourceUrl: support.sourceUrl,
  };

  // Problem description chunk (for matching "my vacuum won't..." queries)
  if (support.title) {
    const problemText = support.subtitle
      ? `${support.title}\n${support.subtitle}`
      : support.title;
    chunks.push({
      content: problemText,
      chunkType: 'support-problem',
      metadata: baseMetadata,
    });
  }

  // Solution/main content chunk
  if (support.solution && support.solution.length > 100) {
    // Split long solutions into manageable chunks
    const maxChunkSize = 1500;
    if (support.solution.length > maxChunkSize) {
      const paragraphs = support.solution.split('\n\n');
      let currentChunk = '';
      let chunkIndex = 0;

      for (const para of paragraphs) {
        if (currentChunk.length + para.length > maxChunkSize && currentChunk.length > 0) {
          chunks.push({
            content: `${support.title}\n\n${currentChunk}`,
            chunkType: 'support-solution',
            metadata: { ...baseMetadata, chunkIndex },
          });
          currentChunk = para;
          chunkIndex++;
        } else {
          currentChunk += (currentChunk ? '\n\n' : '') + para;
        }
      }
      if (currentChunk) {
        chunks.push({
          content: `${support.title}\n\n${currentChunk}`,
          chunkType: 'support-solution',
          metadata: { ...baseMetadata, chunkIndex },
        });
      }
    } else {
      chunks.push({
        content: `${support.title}\n\n${support.solution}`,
        chunkType: 'support-solution',
        metadata: baseMetadata,
      });
    }
  }

  // Step-by-step instructions chunk (good for "how do I..." queries)
  if (support.steps && support.steps.length > 0) {
    const stepsText = support.steps
      .map(s => typeof s === 'object' ? `${s.number}. ${s.text}` : s)
      .join('\n');
    chunks.push({
      content: `${support.title} - Step-by-step guide:\n\n${stepsText}`,
      chunkType: 'support-steps',
      metadata: { ...baseMetadata, stepCount: support.steps.length },
    });
  }

  // Warnings chunk (important safety/caution info)
  if (support.warnings && support.warnings.length > 0) {
    chunks.push({
      content: `Important warnings for ${support.title}:\n\n${support.warnings.map(w => '⚠️ ' + w).join('\n\n')}`,
      chunkType: 'support-warnings',
      metadata: baseMetadata,
    });
  }

  // Symptom-based chunk (for matching symptom queries)
  if (support.symptoms && support.symptoms.length > 0) {
    const symptomText = `If your ${support.inferredProductLine || 'Dyson product'} has these symptoms: ${support.symptoms.join(', ')}. ` +
      `This ${support.category} article about "${support.title}" may help. ` +
      `Difficulty: ${support.difficulty}${support.estimatedTime ? `, Time: ${support.estimatedTime}` : ''}.`;
    chunks.push({
      content: symptomText,
      chunkType: 'support-symptoms',
      metadata: baseMetadata,
    });
  }

  // Quick summary chunk (for quick answers)
  if (support.description) {
    chunks.push({
      content: `${support.title}: ${support.description}`,
      chunkType: 'support-summary',
      metadata: {
        ...baseMetadata,
        requiresContact: support.requiresContact,
        requiresTools: support.requiresTools,
      },
    });
  }

  return chunks;
}

/**
 * Generate FAQ-style Q&A pairs from support article
 * @param {Object} support - Extracted support data
 * @returns {Array<Object>} - Q&A pairs for RAG
 */
export function toFAQPairs(support) {
  const pairs = [];
  const productRef = support.inferredProductLine
    ? `${support.inferredProductLine} `
    : '';

  // Generate question variations based on symptoms
  if (support.symptoms && support.symptoms.length > 0) {
    for (const symptom of support.symptoms.slice(0, 3)) {
      pairs.push({
        question: `My ${productRef}is ${symptom}`,
        answer: support.description || support.solution?.substring(0, 500),
        sourceUrl: support.sourceUrl,
        metadata: {
          category: support.category,
          difficulty: support.difficulty,
        },
      });
    }
  }

  // Generate "how to" question
  if (support.category === 'maintenance' || support.category === 'how-to') {
    pairs.push({
      question: `How do I ${support.title.toLowerCase().replace(/^how to /i, '')}?`,
      answer: support.steps && support.steps.length > 0
        ? support.steps.map(s => typeof s === 'object' ? s.text : s).join(' Then, ')
        : support.solution?.substring(0, 500),
      sourceUrl: support.sourceUrl,
      metadata: {
        category: support.category,
        difficulty: support.difficulty,
        hasSteps: support.steps && support.steps.length > 0,
      },
    });
  }

  // Generate troubleshooting question
  if (support.category === 'troubleshooting') {
    pairs.push({
      question: `Why is my ${productRef}${support.symptomTypes?.[0] || 'having issues'}?`,
      answer: support.description || support.solution?.substring(0, 500),
      sourceUrl: support.sourceUrl,
      metadata: {
        category: support.category,
        symptomTypes: support.symptomTypes,
      },
    });
  }

  return pairs;
}

export default {
  extractSupport,
  validateSupport,
  toSupportRecord,
  toRAGChunks,
  toFAQPairs,
};
