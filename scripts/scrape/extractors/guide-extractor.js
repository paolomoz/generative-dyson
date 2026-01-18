/**
 * Guide Page Extractor
 *
 * Extracts how-to guides and cleaning guides from Dyson pages.
 * Handles step-by-step instructions, recommended products, and difficulty levels.
 */

import { config } from '../config.js';

/**
 * Extract guide data from a page
 * @param {import('playwright').Page} page - Playwright page instance
 * @param {string} url - The page URL
 * @returns {Promise<Object>} - Extracted guide data
 */
export async function extractGuide(page, url) {
  const commonSelectors = config.selectors.common;

  const guide = await page.evaluate(({ commonSelectors, url }) => {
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

    // Extract title
    const title = getText('h1') || getText(commonSelectors.title);

    // Extract description
    const description = getText('meta[name="description"]') ||
                       getText('.intro, .description, .summary, [data-testid="description"]');

    // Extract steps from ordered lists or step containers
    const steps = [];

    // Try ordered lists first
    const olSteps = document.querySelectorAll('ol > li, .step, [data-step]');
    for (const step of olSteps) {
      const text = step.textContent?.trim();
      if (text && text.length > 10 && text.length < 1000) {
        // Try to get step number
        const stepNum = step.getAttribute('data-step') ||
                       step.querySelector('.step-number')?.textContent ||
                       (steps.length + 1).toString();

        // Try to get step image
        const stepImage = step.querySelector('img')?.src || null;

        steps.push({
          number: parseInt(stepNum) || steps.length + 1,
          instruction: text,
          image: stepImage,
        });
      }
    }

    // If no steps found, try numbered headings pattern
    if (steps.length === 0) {
      const headings = document.querySelectorAll('h2, h3, h4');
      for (const heading of headings) {
        const text = heading.textContent?.trim();
        // Look for numbered steps like "Step 1:", "1.", etc.
        const stepMatch = text?.match(/^(?:step\s*)?(\d+)[.:]/i);
        if (stepMatch) {
          // Get content after heading
          let content = '';
          let sibling = heading.nextElementSibling;
          while (sibling && !['H1', 'H2', 'H3', 'H4'].includes(sibling.tagName)) {
            if (sibling.tagName === 'P') {
              content += sibling.textContent?.trim() + ' ';
            }
            sibling = sibling.nextElementSibling;
          }

          steps.push({
            number: parseInt(stepMatch[1]),
            instruction: (text + ': ' + content).trim(),
            image: null,
          });
        }
      }
    }

    // Determine surface type for cleaning guides
    let surfaceType = null;
    const content = (title + ' ' + description + ' ' + url).toLowerCase();
    const surfaces = ['carpet', 'hardwood', 'tile', 'mattress', 'upholstery', 'car', 'stairs', 'pet'];
    for (const surface of surfaces) {
      if (content.includes(surface)) {
        surfaceType = surface;
        break;
      }
    }

    // Estimate difficulty
    let difficulty = 'easy';
    if (steps.length > 10 || content.includes('advanced') || content.includes('deep clean')) {
      difficulty = 'hard';
    } else if (steps.length > 5 || content.includes('thorough')) {
      difficulty = 'medium';
    }

    // Estimate time
    let timeMinutes = 15; // default
    const timeMatch = content.match(/(\d+)\s*(?:minute|min)/i);
    if (timeMatch) {
      timeMinutes = parseInt(timeMatch[1]);
    } else if (difficulty === 'hard') {
      timeMinutes = 45;
    } else if (difficulty === 'medium') {
      timeMinutes = 30;
    }

    // Extract recommended products
    const recommendedProducts = [];
    const productLinks = document.querySelectorAll('.recommended-product, [data-product], .product-card a');
    for (const link of productLinks) {
      const name = link.textContent?.trim() || link.getAttribute('title');
      if (name && !recommendedProducts.includes(name)) {
        recommendedProducts.push(name);
      }
    }

    // Infer products from content
    const productPatterns = [
      /V\d+\s*(?:Detect|Absolute)?/gi,
      /Gen\d+\s*(?:Detect|Absolute)?/gi,
      /Dyson\s+(?:Ball|Animal|Cinetic)/gi,
    ];
    for (const pattern of productPatterns) {
      const matches = content.match(pattern);
      if (matches) {
        for (const match of matches) {
          if (!recommendedProducts.includes(match)) {
            recommendedProducts.push(match);
          }
        }
      }
    }

    // Extract tips if present
    const tips = getAllText('.tip, .pro-tip, [data-testid="tip"], .hint');

    // Extract required tools/accessories
    const tools = getAllText('.tools li, .you-will-need li, .accessories li');

    return {
      title,
      description,
      surfaceType,
      difficulty,
      timeMinutes,
      steps,
      tips,
      tools,
      recommendedProducts,
      sourceUrl: url,
    };
  }, { commonSelectors, url });

  return guide;
}

/**
 * Validate extracted guide data
 * @param {Object} guide - Extracted guide
 * @returns {Object} - Validation result
 */
export function validateGuide(guide) {
  const errors = [];
  const warnings = [];

  if (!guide.title) errors.push('Missing guide title');
  if (guide.steps.length === 0) warnings.push('No steps extracted');
  if (guide.steps.length < 3) warnings.push('Very few steps extracted');
  if (!guide.description) warnings.push('Missing description');

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    stepCount: guide.steps.length,
  };
}

/**
 * Convert guide to database record format
 * @param {Object} guide - Extracted guide
 * @returns {Object} - Database-ready record
 */
export function toGuideRecord(guide) {
  return {
    title: guide.title || 'Cleaning Guide',
    surface_type: guide.surfaceType || 'general',
    difficulty: guide.difficulty,
    time_minutes: guide.timeMinutes,
    intro: guide.description,
    steps_json: JSON.stringify(guide.steps),
    tips_json: guide.tips.length > 0 ? JSON.stringify(guide.tips) : null,
    tools_needed: guide.tools.join(','),
    products_recommended: guide.recommendedProducts.join(','),
    source_url: guide.sourceUrl,
  };
}

export default {
  extractGuide,
  validateGuide,
  toGuideRecord,
};
