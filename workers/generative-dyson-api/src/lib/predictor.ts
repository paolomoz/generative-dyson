/**
 * Query Predictor for Dyson
 * Predicts likely next queries based on user behavior and page context
 * Enables predictive pre-loading for instant page loads
 */

import type { Session, PageState, BlockStateItem } from './session';

// ============================================
// Types
// ============================================

export interface Prediction {
  query: string;
  confidence: number;
  trigger: PredictionTrigger;
  reason: string;
}

export type PredictionTrigger =
  | 'product-view'          // User viewing single product → comparison likely
  | 'category-interest'     // User interested in category → related products
  | 'comparison-likely'     // User viewed 3+ products → comparison page
  | 'support-follow-up'     // User in support context → related support
  | 'refinement-pattern'    // User has been refining → follow-up refinement
  | 'price-sensitivity'     // User filtered by price → similar price range
  | 'cordless-interest';    // User interested in cordless → cordless products

// ============================================
// Prediction Logic
// ============================================

/**
 * Predict likely next queries based on session and current page
 */
export function predictNextQueries(
  session: Session,
  currentPage?: PageState
): Prediction[] {
  const predictions: Prediction[] = [];

  // Analyze current page state
  if (currentPage) {
    predictions.push(...predictFromCurrentPage(currentPage, session));
  }

  // Analyze session history
  predictions.push(...predictFromSessionHistory(session));

  // Analyze refinement patterns
  if (session.refinementHistory?.length) {
    predictions.push(...predictFromRefinements(session));
  }

  // Sort by confidence and deduplicate
  return deduplicateAndSort(predictions);
}

/**
 * Predict based on current page state
 */
function predictFromCurrentPage(page: PageState, session: Session): Prediction[] {
  const predictions: Prediction[] = [];
  const productBlocks = page.blocks.filter(b =>
    ['product-cards', 'product-detail-cards', 'product-recommendation'].includes(b.type)
  );
  const allProductSkus = productBlocks.flatMap(b => b.productSkus || []);

  // Single product view → predict comparison
  if (allProductSkus.length === 1) {
    const productSku = allProductSkus[0];
    predictions.push({
      query: `compare ${productSku} alternatives`,
      confidence: 0.7,
      trigger: 'product-view',
      reason: 'User viewing single product, likely wants alternatives',
    });

    predictions.push({
      query: `${productSku} accessories`,
      confidence: 0.5,
      trigger: 'product-view',
      reason: 'User may want to see compatible accessories',
    });
  }

  // Multiple products viewed → predict comparison
  if (allProductSkus.length >= 3) {
    const topProducts = allProductSkus.slice(0, 3).join(' vs ');
    predictions.push({
      query: `compare ${topProducts}`,
      confidence: 0.8,
      trigger: 'comparison-likely',
      reason: 'User viewed 3+ products, comparison likely',
    });
  }

  // Check for comparison table → predict decision help
  const hasComparison = page.blocks.some(b => b.type === 'comparison-table');
  if (hasComparison) {
    predictions.push({
      query: 'which one should I buy',
      confidence: 0.6,
      trigger: 'comparison-likely',
      reason: 'User comparing products, may want recommendation',
    });
  }

  // Check for support content → predict follow-up
  const hasSupport = page.blocks.some(b =>
    ['faq', 'troubleshooting', 'support-triage'].includes(b.type)
  );
  if (hasSupport) {
    predictions.push({
      query: 'still having issues',
      confidence: 0.5,
      trigger: 'support-follow-up',
      reason: 'User in support context, may need more help',
    });
  }

  return predictions;
}

/**
 * Predict based on session history
 */
function predictFromSessionHistory(session: Session): Prediction[] {
  const predictions: Prediction[] = [];

  // Check for price sensitivity from profile
  if (session.profile.priceRange) {
    const { min, max } = session.profile.priceRange;
    if (max && max < 500) {
      predictions.push({
        query: 'best budget vacuum',
        confidence: 0.5,
        trigger: 'price-sensitivity',
        reason: 'User has shown price sensitivity',
      });
    }
  }

  // Check for category preference
  if (session.profile.preferredCategory) {
    const category = session.profile.preferredCategory;
    predictions.push({
      query: `best ${category} products`,
      confidence: 0.4,
      trigger: 'category-interest',
      reason: `User interested in ${category} category`,
    });
  }

  // Check for product interests
  const viewedProducts = session.profile.previousProducts || [];
  if (viewedProducts.length >= 2) {
    const recent = viewedProducts.slice(-2).join(' vs ');
    predictions.push({
      query: `compare ${recent}`,
      confidence: 0.65,
      trigger: 'comparison-likely',
      reason: 'User has viewed multiple specific products',
    });
  }

  return predictions;
}

/**
 * Predict based on refinement patterns
 */
function predictFromRefinements(session: Session): Prediction[] {
  const predictions: Prediction[] = [];
  const history = session.refinementHistory || [];

  // Check for cordless interest
  const cordlessRefinements = history.filter(r =>
    r.refinement.toLowerCase().includes('cordless')
  );
  if (cordlessRefinements.length > 0) {
    predictions.push({
      query: 'best cordless vacuum',
      confidence: 0.7,
      trigger: 'cordless-interest',
      reason: 'User has filtered for cordless options',
    });
  }

  // Check for price refinements
  const priceRefinements = history.filter(r =>
    r.refinement.match(/under|over|£|\$/i)
  );
  if (priceRefinements.length > 0) {
    predictions.push({
      query: 'compare prices',
      confidence: 0.5,
      trigger: 'price-sensitivity',
      reason: 'User has filtered by price multiple times',
    });
  }

  // Check for comparison intent
  const compareRefinements = history.filter(r =>
    r.refinement.toLowerCase().includes('compare')
  );
  if (compareRefinements.length > 0) {
    predictions.push({
      query: 'detailed comparison',
      confidence: 0.6,
      trigger: 'comparison-likely',
      reason: 'User has requested comparisons',
    });
  }

  // If many refinements → user may be struggling
  if (history.length >= 3) {
    predictions.push({
      query: 'help me choose',
      confidence: 0.4,
      trigger: 'refinement-pattern',
      reason: 'User has made multiple refinements, may need help',
    });
  }

  return predictions;
}

/**
 * Deduplicate and sort predictions by confidence
 */
function deduplicateAndSort(predictions: Prediction[]): Prediction[] {
  const seen = new Map<string, Prediction>();

  for (const pred of predictions) {
    const existing = seen.get(pred.query);
    if (!existing || pred.confidence > existing.confidence) {
      seen.set(pred.query, pred);
    }
  }

  return Array.from(seen.values())
    .sort((a, b) => b.confidence - a.confidence)
    .slice(0, 5); // Return top 5 predictions
}

// ============================================
// Pre-load Management
// ============================================

export interface PreloadedPage {
  query: string;
  blocks: unknown[];
  generatedAt: string;
  expiresAt: string;
}

/**
 * Create a preload request for a prediction
 */
export function createPreloadRequest(prediction: Prediction): {
  query: string;
  priority: 'high' | 'medium' | 'low';
} {
  let priority: 'high' | 'medium' | 'low' = 'low';

  if (prediction.confidence > 0.7) {
    priority = 'high';
  } else if (prediction.confidence > 0.5) {
    priority = 'medium';
  }

  return {
    query: prediction.query,
    priority,
  };
}

/**
 * Check if a query matches a prediction (for cache hits)
 */
export function matchesPrediction(
  query: string,
  predictions: Prediction[]
): Prediction | null {
  const normalizedQuery = query.toLowerCase().trim();

  for (const pred of predictions) {
    const normalizedPred = pred.query.toLowerCase().trim();

    // Exact match
    if (normalizedQuery === normalizedPred) {
      return pred;
    }

    // Contains match (user query contains prediction)
    if (normalizedQuery.includes(normalizedPred)) {
      return { ...pred, confidence: pred.confidence * 0.8 };
    }

    // Contains match (prediction contains user query)
    if (normalizedPred.includes(normalizedQuery)) {
      return { ...pred, confidence: pred.confidence * 0.7 };
    }
  }

  return null;
}

// ============================================
// Analytics Integration
// ============================================

export interface PredictionAnalytics {
  prediction: Prediction;
  wasAccurate: boolean;
  actualQuery?: string;
  latencyMs?: number;
}

/**
 * Track prediction accuracy for model improvement
 */
export function analyzePredictionAccuracy(
  predictions: Prediction[],
  actualQuery: string
): PredictionAnalytics[] {
  return predictions.map(pred => ({
    prediction: pred,
    wasAccurate: matchesPrediction(actualQuery, [pred]) !== null,
    actualQuery,
  }));
}
