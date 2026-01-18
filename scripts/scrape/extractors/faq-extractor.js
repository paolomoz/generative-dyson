/**
 * FAQ Page Extractor
 *
 * Extracts FAQ content from Dyson FAQ and troubleshooting pages.
 * Handles Q&A pairs with categorization and product association.
 */

import { config } from '../config.js';

/**
 * Extract FAQ data from a page
 * @param {import('playwright').Page} page - Playwright page instance
 * @param {string} url - The page URL
 * @returns {Promise<Object>} - Extracted FAQ data
 */
export async function extractFaqs(page, url) {
  const selectors = config.selectors.faq;
  const commonSelectors = config.selectors.common;

  const faqs = await page.evaluate(({ selectors, commonSelectors, url }) => {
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

    const extractedFaqs = [];

    // Strategy 1: Look for accordion/expandable FAQ sections
    const accordionItems = document.querySelectorAll('.accordion-item, .faq-item, [data-accordion], details');
    for (const item of accordionItems) {
      const question = item.querySelector('h2, h3, h4, summary, .question, button')?.textContent?.trim();
      const answer = item.querySelector('.answer, .content, p, [aria-hidden]')?.textContent?.trim();
      if (question && answer && question.length > 10 && answer.length > 20) {
        extractedFaqs.push({ question, answer });
      }
    }

    // Strategy 2: Look for definition lists (dt/dd pairs)
    const dts = document.querySelectorAll('dt');
    const dds = document.querySelectorAll('dd');
    for (let i = 0; i < Math.min(dts.length, dds.length); i++) {
      const question = dts[i].textContent?.trim();
      const answer = dds[i].textContent?.trim();
      if (question && answer && !extractedFaqs.find(f => f.question === question)) {
        extractedFaqs.push({ question, answer });
      }
    }

    // Strategy 3: Look for heading + paragraph patterns
    if (extractedFaqs.length === 0) {
      const headings = document.querySelectorAll('h2, h3');
      for (const heading of headings) {
        const text = heading.textContent?.trim();
        // Look for question-like headings
        if (text && (text.includes('?') || text.toLowerCase().startsWith('how') ||
            text.toLowerCase().startsWith('what') || text.toLowerCase().startsWith('why') ||
            text.toLowerCase().startsWith('can') || text.toLowerCase().startsWith('do'))) {
          // Get following paragraphs as answer
          let answer = '';
          let sibling = heading.nextElementSibling;
          while (sibling && !['H1', 'H2', 'H3', 'H4'].includes(sibling.tagName)) {
            if (sibling.tagName === 'P' || sibling.tagName === 'UL' || sibling.tagName === 'OL') {
              answer += sibling.textContent?.trim() + ' ';
            }
            sibling = sibling.nextElementSibling;
          }
          answer = answer.trim();
          if (answer.length > 20) {
            extractedFaqs.push({ question: text, answer });
          }
        }
      }
    }

    // Determine page-level category from URL or content
    let pageCategory = 'general';
    const urlLower = url.toLowerCase();
    if (urlLower.includes('troubleshoot')) pageCategory = 'troubleshooting';
    else if (urlLower.includes('purchase') || urlLower.includes('buy')) pageCategory = 'purchase';
    else if (urlLower.includes('warranty')) pageCategory = 'warranty';
    else if (urlLower.includes('delivery') || urlLower.includes('shipping')) pageCategory = 'delivery';
    else if (urlLower.includes('return')) pageCategory = 'returns';
    else if (urlLower.includes('setup') || urlLower.includes('start')) pageCategory = 'setup';

    // Try to infer related product
    let relatedProduct = null;
    const breadcrumbs = getAllText(commonSelectors.breadcrumb + ' a');
    for (const crumb of breadcrumbs) {
      if (crumb.match(/V\d+|Gen\d+|Supersonic|Airwrap|Purifier/i)) {
        relatedProduct = crumb;
        break;
      }
    }

    // Add metadata to each FAQ
    for (const faq of extractedFaqs) {
      faq.category = pageCategory;
      faq.relatedProduct = relatedProduct;
      faq.sourceUrl = url;

      // Generate topic tags from content
      const content = (faq.question + ' ' + faq.answer).toLowerCase();
      const topicTags = [];
      const keywords = [
        'battery', 'charging', 'filter', 'cleaning', 'warranty', 'repair',
        'delivery', 'returns', 'price', 'discount', 'setup', 'app',
        'noise', 'suction', 'brush', 'motor', 'parts', 'replacement',
      ];
      for (const keyword of keywords) {
        if (content.includes(keyword)) {
          topicTags.push(keyword);
        }
      }
      faq.topicTags = topicTags.join(',');
    }

    return {
      faqs: extractedFaqs,
      pageCategory,
      relatedProduct,
      sourceUrl: url,
    };
  }, { selectors, commonSelectors, url });

  return faqs;
}

/**
 * Validate extracted FAQ data
 * @param {Object} data - Extracted FAQ data
 * @returns {Object} - Validation result
 */
export function validateFaqs(data) {
  const errors = [];
  const warnings = [];

  if (data.faqs.length === 0) {
    warnings.push('No FAQs extracted from page');
  }

  for (const faq of data.faqs) {
    if (faq.answer.length < 30) {
      warnings.push(`Short answer for: ${faq.question.substring(0, 50)}...`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    count: data.faqs.length,
  };
}

/**
 * Convert FAQ to database record format
 * @param {Object} faq - Single FAQ item
 * @returns {Object} - Database-ready record
 */
export function toFaqRecord(faq) {
  return {
    question: faq.question,
    answer: faq.answer,
    category: faq.category || 'general',
    topic_tags: faq.topicTags || '',
    related_products: faq.relatedProduct || '',
    source_url: faq.sourceUrl,
  };
}

export default {
  extractFaqs,
  validateFaqs,
  toFaqRecord,
};
