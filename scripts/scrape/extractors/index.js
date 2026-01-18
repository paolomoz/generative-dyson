/**
 * Content Extractors Index
 *
 * Exports all page-type-specific extractors for the Dyson scraper.
 */

export { extractProduct, validateProduct, toProductRecord, toSpecsRecord } from './product-extractor.js';
export { extractSupport, validateSupport, toSupportRecord } from './support-extractor.js';
export { extractFaqs, validateFaqs, toFaqRecord } from './faq-extractor.js';
export { extractGuide, validateGuide, toGuideRecord } from './guide-extractor.js';

/**
 * Get the appropriate extractor for a page type
 * @param {string} pageType - The page type
 * @returns {Object} - Extractor functions
 */
export function getExtractor(pageType) {
  const extractors = {
    product: {
      extract: (await import('./product-extractor.js')).extractProduct,
      validate: (await import('./product-extractor.js')).validateProduct,
      toRecord: (await import('./product-extractor.js')).toProductRecord,
    },
    support: {
      extract: (await import('./support-extractor.js')).extractSupport,
      validate: (await import('./support-extractor.js')).validateSupport,
      toRecord: (await import('./support-extractor.js')).toSupportRecord,
    },
    faq: {
      extract: (await import('./faq-extractor.js')).extractFaqs,
      validate: (await import('./faq-extractor.js')).validateFaqs,
      toRecord: (await import('./faq-extractor.js')).toFaqRecord,
    },
    guide: {
      extract: (await import('./guide-extractor.js')).extractGuide,
      validate: (await import('./guide-extractor.js')).validateGuide,
      toRecord: (await import('./guide-extractor.js')).toGuideRecord,
    },
  };

  return extractors[pageType] || null;
}
