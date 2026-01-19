/**
 * Review Page Extractor
 *
 * Extracts customer reviews from Dyson product review pages.
 * Reviews are stored in JSON-LD format by Bazaarvoice.
 * Reviews are then merged into their parent product.
 */

/**
 * Extract reviews from a review page
 * @param {import('playwright').Page} page - Playwright page instance
 * @param {string} url - The page URL (should end in /reviews)
 * @returns {Promise<Object>} - Extracted review data
 */
export async function extractReviews(page, url) {
  const reviews = await page.evaluate(({ url }) => {
    // Extract parent product URL (remove /reviews suffix)
    const parentProductUrl = url.replace(/\/reviews\/?$/, '');

    // Extract product name from the page for context
    const productName = document.querySelector('.review-hero-cards__product-title, h1')?.textContent?.trim() || null;

    // Extract aggregate rating from JSON-LD
    let aggregateRating = null;
    const aggregateScript = document.getElementById('bv-jsonld-aggregate-rating-data');
    if (aggregateScript) {
      try {
        const data = JSON.parse(aggregateScript.textContent);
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
    const extractedReviews = [];
    const reviewsScript = document.getElementById('bv-jsonld-reviews-data');
    if (reviewsScript) {
      try {
        const data = JSON.parse(reviewsScript.textContent);
        if (data.review && Array.isArray(data.review)) {
          for (const review of data.review) {
            extractedReviews.push({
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
      productName,
      aggregateRating,
      reviews: extractedReviews,
      sourceUrl: url,
      extractedAt: new Date().toISOString(),
    };
  }, { url });

  return reviews;
}

/**
 * Validate extracted review data
 * @param {Object} data - Extracted review data
 * @returns {Object} - Validation result
 */
export function validateReviews(data) {
  const errors = [];
  const warnings = [];

  if (!data.parentProductUrl) {
    errors.push('Could not determine parent product URL');
  }

  if (!data.reviews || data.reviews.length === 0) {
    warnings.push('No reviews found on page');
  }

  if (!data.aggregateRating) {
    warnings.push('No aggregate rating found');
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    reviewCount: data.reviews?.length || 0,
  };
}

/**
 * Convert review data to a format for merging with product
 * @param {Object} data - Extracted review data
 * @returns {Object} - Data ready for product merge
 */
export function toReviewRecord(data) {
  return {
    parent_product_url: data.parentProductUrl,
    product_name: data.productName,
    aggregate_rating: data.aggregateRating?.ratingValue || null,
    total_reviews: data.aggregateRating?.reviewCount || data.reviews.length,
    reviews: data.reviews.map(r => ({
      author: r.author,
      rating: r.rating,
      headline: r.headline,
      body: r.body,
      date: r.datePublished || r.dateCreated,
    })),
    source_url: data.sourceUrl,
    extracted_at: data.extractedAt,
  };
}

export default {
  extractReviews,
  validateReviews,
  toReviewRecord,
};
