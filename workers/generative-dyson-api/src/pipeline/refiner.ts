/**
 * Refinement Pipeline for Dyson
 * Handles conversational refinement of generated pages
 * Classifies refinement intent and generates delta updates
 */

import type { BlockState, BlockFilters, RefinementIntent, RefinementClassification, BlockTransition } from '../types';

// ============================================
// Refinement Request/Response Types
// ============================================

export interface RefineRequest {
  sessionId: string;
  query: string;                    // The refinement query
  currentBlocks: BlockState[];      // Current page state
  previousQuery: string;            // Original query
}

export interface RefineResult {
  classification: RefinementClassification;
  updates: BlockUpdate[];
  removals: BlockRemoval[];
  message: string;                  // User-facing feedback message
}

export interface BlockUpdate {
  blockId: string;
  html: string;
  transition: BlockTransition;
  newState: Partial<BlockState>;
}

export interface BlockRemoval {
  blockId: string;
  transition: 'fade' | 'collapse';
}

// ============================================
// Refinement Patterns
// ============================================

interface RefinementPattern {
  patterns: RegExp[];
  intent: RefinementIntent;
  extractParams: (match: RegExpMatchArray, query: string) => Record<string, unknown>;
}

const REFINEMENT_PATTERNS: RefinementPattern[] = [
  // Filter patterns
  {
    patterns: [
      /\bonly\s+(cordless|corded)\b/i,
      /\b(cordless|corded)\s+only\b/i,
      /\bjust\s+(cordless|corded)\b/i,
    ],
    intent: 'filter',
    extractParams: (match) => ({
      cordless: match[1].toLowerCase() === 'cordless',
    }),
  },
  {
    patterns: [
      /\bunder\s*[£$€]?\s*(\d+)/i,
      /\bless\s+than\s*[£$€]?\s*(\d+)/i,
      /\bbelow\s*[£$€]?\s*(\d+)/i,
      /\bmax(?:imum)?\s*[£$€]?\s*(\d+)/i,
    ],
    intent: 'filter',
    extractParams: (match) => ({
      priceRange: { min: 0, max: parseInt(match[1], 10) },
    }),
  },
  {
    patterns: [
      /\bover\s*[£$€]?\s*(\d+)/i,
      /\bmore\s+than\s*[£$€]?\s*(\d+)/i,
      /\babove\s*[£$€]?\s*(\d+)/i,
      /\bmin(?:imum)?\s*[£$€]?\s*(\d+)/i,
    ],
    intent: 'filter',
    extractParams: (match) => ({
      priceRange: { min: parseInt(match[1], 10), max: Infinity },
    }),
  },
  {
    patterns: [
      /\bbetween\s*[£$€]?\s*(\d+)\s*(?:and|-)\s*[£$€]?\s*(\d+)/i,
      /\b[£$€]?\s*(\d+)\s*(?:to|-)\s*[£$€]?\s*(\d+)/i,
    ],
    intent: 'filter',
    extractParams: (match) => ({
      priceRange: { min: parseInt(match[1], 10), max: parseInt(match[2], 10) },
    }),
  },
  {
    patterns: [
      /\bwith\s+(pet|allergy|hepa|laser|lcd|display)/i,
      /\b(pet|allergy|hepa|laser)\s+(?:friendly|safe|feature)/i,
    ],
    intent: 'filter',
    extractParams: (match) => ({
      features: [match[1].toLowerCase()],
    }),
  },
  // Sort patterns
  {
    patterns: [
      /\bcheapest\s*(?:first)?/i,
      /\blowest\s*price/i,
      /\bsort\s*(?:by)?\s*price\s*(?:low|asc)/i,
    ],
    intent: 'sort',
    extractParams: () => ({
      sortBy: 'price',
      sortOrder: 'asc',
    }),
  },
  {
    patterns: [
      /\bmost\s*expensive/i,
      /\bhighest\s*price/i,
      /\bsort\s*(?:by)?\s*price\s*(?:high|desc)/i,
    ],
    intent: 'sort',
    extractParams: () => ({
      sortBy: 'price',
      sortOrder: 'desc',
    }),
  },
  {
    patterns: [
      /\bbest\s*rated/i,
      /\bhighest\s*rated/i,
      /\btop\s*rated/i,
    ],
    intent: 'sort',
    extractParams: () => ({
      sortBy: 'rating',
      sortOrder: 'desc',
    }),
  },
  // Narrow patterns
  {
    patterns: [
      /\bjust\s*(?:the)?\s*(?:top|first)?\s*(\d+)/i,
      /\bonly\s*(?:the)?\s*(?:top|first)?\s*(\d+)/i,
      /\bshow\s*(?:me)?\s*(?:only)?\s*(\d+)/i,
      /\btop\s*(\d+)/i,
    ],
    intent: 'narrow',
    extractParams: (match) => ({
      limit: parseInt(match[1], 10),
    }),
  },
  // Expand patterns
  {
    patterns: [
      /\btell\s*(?:me)?\s*more\s*(?:about)?/i,
      /\bmore\s*(?:details?|info(?:rmation)?)\s*(?:about|on)?/i,
      /\bexpand\s*(?:on)?/i,
    ],
    intent: 'expand',
    extractParams: (_, query) => ({
      topic: query.replace(/^.*(?:about|on)\s*/i, '').trim(),
    }),
  },
  // Compare patterns
  {
    patterns: [
      /\bcompare\s*(?:these|the|them|top)?\s*(\d+)?/i,
      /\bside\s*by\s*side/i,
      /\bvs\.?\s*/i,
    ],
    intent: 'compare',
    extractParams: (match) => ({
      count: match[1] ? parseInt(match[1], 10) : 2,
    }),
  },
  // Remove patterns
  {
    patterns: [
      /\bremove\s*(?:the)?\s*(comparison|table|cards?|hero)/i,
      /\bhide\s*(?:the)?\s*(comparison|table|cards?|hero)/i,
      /\bdon'?t\s*(?:show|need)\s*(?:the)?\s*(comparison|table|cards?|hero)/i,
    ],
    intent: 'remove',
    extractParams: (match) => ({
      targetType: match[1].toLowerCase(),
    }),
  },
  // Clarify patterns
  {
    patterns: [
      /\bwhat\s*(?:is|does|are)\s*/i,
      /\bexplain\s*/i,
      /\bwhat'?s\s*/i,
    ],
    intent: 'clarify',
    extractParams: (_, query) => ({
      topic: query.replace(/^.*(?:what(?:'s)?|explain)\s*/i, '').trim(),
    }),
  },
];

// ============================================
// Classification Functions
// ============================================

/**
 * Classify a refinement query to determine user intent
 */
export function classifyRefinement(query: string, currentBlocks: BlockState[]): RefinementClassification {
  const normalizedQuery = query.toLowerCase().trim();

  for (const pattern of REFINEMENT_PATTERNS) {
    for (const regex of pattern.patterns) {
      const match = normalizedQuery.match(regex);
      if (match) {
        const params = pattern.extractParams(match, normalizedQuery);

        // Determine which blocks are affected based on intent
        const targetBlocks = identifyAffectedBlocks(pattern.intent, params, currentBlocks);

        return {
          intent: pattern.intent,
          confidence: 0.8 + (match[0].length / normalizedQuery.length) * 0.2,
          filters: extractFilters(params),
          targetBlocks,
          parameters: params,
        };
      }
    }
  }

  // Default to clarify if no pattern matches
  return {
    intent: 'clarify',
    confidence: 0.3,
    targetBlocks: [],
    parameters: { topic: query },
  };
}

/**
 * Extract BlockFilters from parameters
 */
function extractFilters(params: Record<string, unknown>): BlockFilters | undefined {
  const filters: BlockFilters = {};
  let hasFilters = false;

  if (params.cordless !== undefined) {
    filters.cordless = params.cordless as boolean;
    hasFilters = true;
  }

  if (params.priceRange) {
    filters.priceRange = params.priceRange as { min: number; max: number };
    hasFilters = true;
  }

  if (params.features) {
    filters.features = params.features as string[];
    hasFilters = true;
  }

  if (params.category) {
    filters.category = params.category as string;
    hasFilters = true;
  }

  return hasFilters ? filters : undefined;
}

/**
 * Identify which blocks are affected by the refinement
 */
function identifyAffectedBlocks(
  intent: RefinementIntent,
  params: Record<string, unknown>,
  currentBlocks: BlockState[]
): string[] {
  const affected: string[] = [];

  switch (intent) {
    case 'filter':
    case 'sort':
    case 'narrow':
      // These affect product-related blocks
      for (const block of currentBlocks) {
        if (['product-cards', 'product-detail-cards', 'comparison-table', 'product-recommendation'].includes(block.type)) {
          affected.push(block.id);
        }
      }
      // Also affect verdict if filtering products
      for (const block of currentBlocks) {
        if (['verdict', 'best-pick'].includes(block.type)) {
          affected.push(block.id);
        }
      }
      break;

    case 'compare':
      // Affects product cards and may add/update comparison table
      for (const block of currentBlocks) {
        if (['product-cards', 'comparison-table'].includes(block.type)) {
          affected.push(block.id);
        }
      }
      break;

    case 'expand':
      // May affect specific block or add new content
      for (const block of currentBlocks) {
        // If topic matches block type or content, mark as affected
        affected.push(block.id);
      }
      break;

    case 'remove':
      // Target specific block type
      const targetType = params.targetType as string;
      for (const block of currentBlocks) {
        if (block.type.includes(targetType) || targetType.includes(block.type)) {
          affected.push(block.id);
        }
      }
      break;

    case 'clarify':
      // Doesn't typically affect existing blocks, adds new content
      break;
  }

  return affected;
}

// ============================================
// Refinement Processing
// ============================================

/**
 * Determine the appropriate transition for a block update
 */
export function determineTransition(
  intent: RefinementIntent,
  blockType: string
): BlockTransition {
  switch (intent) {
    case 'filter':
    case 'narrow':
      // Content is being filtered - use slide for product cards
      return blockType.includes('card') ? 'slide' : 'fade';

    case 'sort':
      // Reordering - use morph for smooth animation
      return 'morph';

    case 'expand':
      // Content is expanding - use morph
      return 'morph';

    case 'compare':
      // Structural change - use fade
      return 'fade';

    default:
      return 'fade';
  }
}

/**
 * Generate user-facing feedback message
 */
export function generateRefinementMessage(classification: RefinementClassification): string {
  const { intent, filters, parameters } = classification;

  switch (intent) {
    case 'filter':
      const filterParts: string[] = [];
      if (filters?.cordless !== undefined) {
        filterParts.push(filters.cordless ? 'cordless' : 'corded');
      }
      if (filters?.priceRange) {
        if (filters.priceRange.max === Infinity) {
          filterParts.push(`over £${filters.priceRange.min}`);
        } else if (filters.priceRange.min === 0) {
          filterParts.push(`under £${filters.priceRange.max}`);
        } else {
          filterParts.push(`£${filters.priceRange.min}-£${filters.priceRange.max}`);
        }
      }
      if (filters?.features?.length) {
        filterParts.push(`with ${filters.features.join(', ')}`);
      }
      return `Filtering to ${filterParts.join(', ')}...`;

    case 'sort':
      const sortBy = parameters?.sortBy as string;
      const sortOrder = parameters?.sortOrder as string;
      return `Sorting by ${sortBy} (${sortOrder === 'asc' ? 'lowest' : 'highest'} first)...`;

    case 'narrow':
      return `Showing top ${parameters?.limit} results...`;

    case 'expand':
      return `Expanding details...`;

    case 'compare':
      return `Generating comparison...`;

    case 'remove':
      return `Removing ${parameters?.targetType}...`;

    case 'clarify':
      return `Let me explain...`;

    default:
      return `Refining your results...`;
  }
}

// ============================================
// Product Filtering Utilities
// ============================================

export interface ProductForFiltering {
  sku: string;
  name: string;
  price: number;
  cordless?: boolean;
  features?: string[];
  category?: string;
  rating?: number;
}

/**
 * Apply filters to a list of products
 */
export function applyFiltersToProducts(
  products: ProductForFiltering[],
  filters: BlockFilters
): ProductForFiltering[] {
  return products.filter(product => {
    // Price range filter
    if (filters.priceRange) {
      if (filters.priceRange.min !== undefined && product.price < filters.priceRange.min) {
        return false;
      }
      if (filters.priceRange.max !== undefined && filters.priceRange.max !== Infinity && product.price > filters.priceRange.max) {
        return false;
      }
    }

    // Cordless filter
    if (filters.cordless !== undefined && product.cordless !== filters.cordless) {
      return false;
    }

    // Features filter
    if (filters.features?.length) {
      const productFeatures = (product.features || []).map(f => f.toLowerCase());
      const hasAllFeatures = filters.features.every(feature =>
        productFeatures.some(pf => pf.includes(feature.toLowerCase()))
      );
      if (!hasAllFeatures) {
        return false;
      }
    }

    // Category filter
    if (filters.category && product.category?.toLowerCase() !== filters.category.toLowerCase()) {
      return false;
    }

    return true;
  });
}

/**
 * Sort products by specified criteria
 */
export function sortProducts(
  products: ProductForFiltering[],
  sortBy: 'price' | 'rating' | 'name',
  sortOrder: 'asc' | 'desc'
): ProductForFiltering[] {
  return [...products].sort((a, b) => {
    let comparison = 0;

    switch (sortBy) {
      case 'price':
        comparison = a.price - b.price;
        break;
      case 'rating':
        comparison = (a.rating || 0) - (b.rating || 0);
        break;
      case 'name':
        comparison = a.name.localeCompare(b.name);
        break;
    }

    return sortOrder === 'asc' ? comparison : -comparison;
  });
}
