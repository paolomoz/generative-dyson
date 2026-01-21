/**
 * Query Classifier for Dyson
 * Classifies user queries using Cerebras AI for intelligent intent detection
 *
 * Product categories:
 * - Vacuums (cordless, robot, upright)
 * - Air Treatment (purifiers, heaters, fans, humidifiers)
 * - Hair Care (dryers, stylers, straighteners)
 * - Lighting (task lights)
 * - Accessories (filters, attachments, batteries)
 */

import { ModelFactory, type Message, type ModelFactoryEnv } from '../ai-clients/model-factory';

export type QueryType = 'product' | 'comparison' | 'support' | 'accessory' | 'guide' | 'commercial' | 'general';
export type ProductCategory = 'vacuum' | 'air' | 'hair' | 'lighting' | 'accessory' | 'general';

export interface ClassificationResult {
  type: QueryType;
  category: ProductCategory;
  confidence: number;
  keywords: string[];
  needsProductImages: boolean;
  ragFilters: RagFilters;
  // Additional context flags
  isAccessibilityQuery: boolean;
  isAllergyQuery: boolean;
  isPetQuery: boolean;
  budget?: number;
  // Detected use-cases for FAQ filtering/boosting
  detectedUseCases: string[];
  // Model info for debugging
  modelInfo?: {
    provider: string;
    model: string;
  };
}

export interface RagFilters {
  collections: string[];
  minScore: number;
  topK: number;
  diversityPenalty: number;
}

// Vacuum-specific patterns
const VACUUM_PATTERNS = [
  /\b(vacuum|hoover|cordless|stick\s*vac)/i,
  /\b(suction|cyclone|motorbar|fluffy)/i,
  /\b(dustbin|bin\s*capacity|empty)/i,
  /\b(v\d+|gen5|outsize|omni)/i,
  /\b(carpet|hardwood|hard\s*floor|rug)/i,
  /\b(runtime|battery\s*life|charge)/i,
  /\b(robot\s*vacuum|360)/i,
];

// Air treatment patterns
const AIR_PATTERNS = [
  /\b(purifier|air\s*quality|pollution)/i,
  /\b(hepa|filter|filtration)/i,
  /\b(pm2\.?5|voc|formaldehyde)/i,
  /\b(fan|cooling|heating|hot\+?cool)/i,
  /\b(humidifier|humidity|dry\s*air)/i,
  /\b(big\+?quiet|purifier\s*cool)/i,
  /\b(air\s*multiplier)/i,
];

// Hair care patterns
const HAIR_PATTERNS = [
  /\b(hair\s*care|hair\s*products?)/i,
  /\b(hair\s*dryer|blow\s*dry|supersonic)/i,
  /\b(airwrap|curl|wave|styling)/i,
  /\b(straighten|corrale|airstrait)/i,
  /\b(frizz|heat\s*damage|shine)/i,
  /\b(diffuser|concentrator|attachment)/i,
  /\b(flyaway|smooth)/i,
];

// Lighting patterns
const LIGHTING_PATTERNS = [
  /\b(light|lamp|lighting|lightcycle)/i,
  /\b(task\s*light|desk\s*lamp)/i,
  /\b(solarcycle|morph)/i,
  /\b(lux|brightness|color\s*temp)/i,
];

// Accessibility patterns - boost product classification
const ACCESSIBILITY_PATTERNS = [
  /\b(arthritis|arthritic)/i,
  /\b(grip|grasp|hold)\s*(strength|issue|problem|difficult)/i,
  /\b(limited|reduce[d]?)\s*(mobility|dexterity|strength)/i,
  /\b(elderly|senior|older|aging)/i,
  /\b(lightweight|easy\s*to\s*use|ergonomic)/i,
  /\b(heavy|weight)/i,
  /\b(maneuver|manoeuvre)/i,
];

// Allergy/asthma patterns - boost air purifier recommendations
const ALLERGY_PATTERNS = [
  /\b(allerg(y|ies|ic|en))/i,
  /\b(asthma|asthmatic|breathing)/i,
  /\b(dust\s*mite|pollen|dander)/i,
  /\b(hay\s*fever|rhinitis)/i,
  /\b(sensitive|sensitivity)/i,
];

// Pet owner patterns - boost specific product features
const PET_PATTERNS = [
  /\b(pet|dog|cat|animal)/i,
  /\b(pet\s*hair|fur|shed)/i,
  /\b(dander|smell|odor|odour)/i,
];

// Budget patterns
const BUDGET_PATTERNS = [
  /\$\s*(\d+)/,
  /(\d+)\s*(dollar|pound|quid)/i,
  /£\s*(\d+)/,
  /\b(budget|afford|cheap|expensive)/i,
  /\b(entry.?level|starter)/i,
];

// Strong indicators get 2.0 weight
const QUERY_PATTERNS: Record<QueryType, { strong: RegExp[]; patterns: RegExp[]; weight: number }> = {
  product: {
    strong: [
      /\b(dyson)\s*(v\d+|gen5|supersonic|airwrap|purifier)/i,
      /\bwhich\s+(dyson|vacuum|purifier|hair\s*dryer)\b/i,
      /\b(best|recommend).*(vacuum|purifier|hair)/i,
      // Accessibility and pet queries are product queries
      /\b(arthritis|lightweight|pet\s*hair|allergy)/i,
      // Budget queries about products
      /\b(budget|afford).*(dyson|vacuum|purifier)/i,
      // Product discovery queries
      /\b(do\s+you\s+have|show\s+me|looking\s+for).*(product|vacuum|purifier|hair|dryer|air)/i,
      /\b(hair\s*care|vacuum|purifier|air\s*treatment)\s*products?/i,
    ],
    patterns: [
      /\b(price|cost|warranty|features?|specs?)/i,
      /\b(buy|purchase|order|shop)/i,
      /\b(recommend|suggestion|best\s+for)/i,
      /\bwhat\s+(should|to)\s+(i\s+)?(buy|get|choose)/i,
      /\b(do\s+you\s+have|show\s+me|looking\s+for)\b/i,
    ],
    weight: 1.0,
  },
  comparison: {
    strong: [
      /\b(compare|comparison|vs|versus)\b/i,
      /\b(difference|different)\s*(between|from)/i,
      /\bv\d+\s*(vs|or|versus)\s*v\d+/i,
    ],
    patterns: [
      /\b(better|worse|same)\s*(than|as)/i,
      /\b(which\s+one|either)/i,
      /\b(upgrade|downgrade)/i,
    ],
    weight: 1.2,
  },
  support: {
    strong: [
      /\b(troubleshoot|problem|issue|error|broken|not\s+working)/i,
      /\b(fix|repair|replace|return|warranty\s+claim)/i,
      /\bwhy\s+(does|is|won't|doesn't)\s+my\b/i,
      /\b(flashing|pulsing|blinking)\s*(light|led)/i,
    ],
    patterns: [
      /\b(help|support|contact|service)/i,
      /\b(clean|cleaning|maintenance|wash)/i,
      /\b(take\s+care|caring\s+for|care\s+for)\b/i, // More specific "care" patterns for maintenance
      /\b(overheat|leak|noise|loud|smoke|smell)/i,
      /\b(manual|instructions|setup|register)/i,
      /\b(not\s+charging|won't\s+charge|battery)/i,
      /\b(blockage|clog|stuck)/i,
    ],
    weight: 1.0,
  },
  accessory: {
    strong: [
      /\b(attachment|accessory|accessories)/i,
      /\b(replacement|spare|part)/i,
      /\bwhat\s+(attachment|tool|head)/i,
    ],
    patterns: [
      /\b(filter|battery|stand|dock)/i,
      /\b(compatible|compatibility|fit)/i,
      /\b(extra|additional)/i,
    ],
    weight: 0.9,
  },
  guide: {
    strong: [
      /\bhow\s+to\s+(clean|use|maintain|set\s*up)/i,
      /\b(tips?|tricks?)\s+(for|on|about)\b/i,
      /\b(guide|tutorial)\s+(to|for|on)\b/i,
    ],
    patterns: [
      /\b(best\s+way|method)\s+to\b/i,
      /\b(learn|discover|understand)\b/i,
      /\b(mattress|upholstery|car|sofa|curtain)/i,
    ],
    weight: 0.8,
  },
  commercial: {
    strong: [
      /\b(commercial|professional|business|hotel)/i,
      /\b(restaurant|office|workplace)/i,
      /\b(bulk|wholesale|fleet)/i,
    ],
    patterns: [
      /\b(high.?volume|heavy\s*duty)/i,
      /\b(contract|lease|rental)/i,
    ],
    weight: 0.9,
  },
  general: {
    strong: [],
    patterns: [
      /\bwhat\s+is\b/i,
      /\btell\s+me\s+about\b/i,
      /\b(hello|hi|hey|help)\b/i,
      /\b(worth\s*it|value)/i,
    ],
    weight: 0.6,
  },
};

// Stop words for keyword extraction
const STOP_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for',
  'of', 'with', 'by', 'from', 'as', 'is', 'was', 'are', 'were', 'been',
  'be', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could',
  'should', 'may', 'might', 'must', 'can', 'this', 'that', 'these', 'those',
  'i', 'you', 'he', 'she', 'it', 'we', 'they', 'what', 'which', 'who',
  'when', 'where', 'why', 'how', 'all', 'each', 'every', 'both', 'few',
  'more', 'most', 'other', 'some', 'such', 'no', 'nor', 'not', 'only',
  'own', 'same', 'so', 'than', 'too', 'very', 'just', 'also', 'now',
  'about', 'after', 'again', 'any', 'because', 'before', 'between',
  'into', 'through', 'during', 'above', 'below', 'up', 'down', 'out',
  'off', 'over', 'under', 'further', 'then', 'once', 'here', 'there',
  'me', 'my', 'myself', 'your', 'yourself', 'his', 'her', 'its', 'our',
  'their', 'tell', 'show', 'give', 'want', 'need', 'like', 'please',
]);

// RAG configuration per query type
const RAG_CONFIGS: Record<QueryType, RagFilters> = {
  product: {
    collections: ['products', 'faqs', 'videos'],
    minScore: 0.7,
    topK: 8,
    diversityPenalty: 0.1,
  },
  comparison: {
    collections: ['products', 'faqs'],
    minScore: 0.7,
    topK: 6,
    diversityPenalty: 0.05,
  },
  support: {
    collections: ['faqs', 'guides', 'videos'],
    minScore: 0.7,
    topK: 8,
    diversityPenalty: 0.1,
  },
  accessory: {
    collections: ['accessories', 'products', 'faqs'],
    minScore: 0.65,
    topK: 10,
    diversityPenalty: 0.15,
  },
  guide: {
    collections: ['guides', 'faqs', 'videos'],
    minScore: 0.6,
    topK: 8,
    diversityPenalty: 0.2,
  },
  commercial: {
    collections: ['products', 'faqs'],
    minScore: 0.7,
    topK: 6,
    diversityPenalty: 0.1,
  },
  general: {
    collections: ['faqs', 'products', 'guides', 'videos'],
    minScore: 0.55,
    topK: 10,
    diversityPenalty: 0.2,
  },
};

// ============================================
// AI Classification Prompt
// ============================================

const CLASSIFICATION_SYSTEM_PROMPT = `You are a Dyson product query classifier. Analyze user queries and classify them into the appropriate type and category.

QUERY TYPES:
- product: User wants to find, buy, or learn about specific products
- comparison: User wants to compare products (vs, versus, difference, compare)
- support: User has a problem, needs troubleshooting, or technical help
- accessory: User wants attachments, replacement parts, or accessories
- guide: User wants how-to information, tips, or usage guidance
- commercial: User is asking about business/commercial solutions
- general: Generic questions, greetings, or unclear intent

PRODUCT CATEGORIES:
- vacuum: Cordless vacuums, robot vacuums, uprights (V series, Gen5, Outsize, 360)
- air: Purifiers, fans, heaters, humidifiers (Pure Cool, Hot+Cool, Big+Quiet)
- hair: Hair dryers, stylers, straighteners (Supersonic, Airwrap, Corrale, Airstrait)
- lighting: Task lights, desk lamps (Lightcycle, Solarcycle Morph)
- accessory: Filters, batteries, attachments, stands, docks
- general: Unknown or multiple categories

SPECIAL FLAGS:
- isAccessibilityQuery: User mentions arthritis, limited mobility, lightweight needs, elderly
- isAllergyQuery: User mentions allergies, asthma, dust mites, HEPA, air quality concerns
- isPetQuery: User mentions pets, pet hair, animal dander, fur

BUDGET DETECTION:
- Extract numeric budget if mentioned (e.g., "$500", "£300", "500 dollars")

Respond ONLY with a JSON object in this exact format:
{
  "type": "product|comparison|support|accessory|guide|commercial|general",
  "category": "vacuum|air|hair|lighting|accessory|general",
  "confidence": 0.0-1.0,
  "keywords": ["keyword1", "keyword2"],
  "isAccessibilityQuery": true|false,
  "isAllergyQuery": true|false,
  "isPetQuery": true|false,
  "budget": null|number
}`;

/**
 * Classify query using Cerebras AI
 */
export async function classifyQueryWithAI(
  query: string,
  env: ModelFactoryEnv,
  preset?: string
): Promise<ClassificationResult> {
  const modelFactory = new ModelFactory(preset || env.MODEL_PRESET || 'production');
  const config = modelFactory.getConfig('classification');

  const messages: Message[] = [
    { role: 'system', content: CLASSIFICATION_SYSTEM_PROMPT },
    { role: 'user', content: `Classify this query: "${query}"` },
  ];

  try {
    const response = await modelFactory.call('classification', messages, env);
    const text = response.content.trim();

    // Parse JSON response
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);

      // Validate and map to ClassificationResult
      const type = validateQueryType(parsed.type);
      const category = validateCategory(parsed.category);

      // Detect use-cases from query for FAQ filtering/boosting
      const detectedUseCases = detectUseCases(query);

      return {
        type,
        category,
        confidence: Math.min(Math.max(parsed.confidence || 0.8, 0), 1),
        keywords: Array.isArray(parsed.keywords) ? parsed.keywords.slice(0, 10) : extractKeywords(query),
        needsProductImages: ['product', 'comparison', 'accessory', 'commercial'].includes(type),
        ragFilters: RAG_CONFIGS[type],
        isAccessibilityQuery: !!parsed.isAccessibilityQuery,
        isAllergyQuery: !!parsed.isAllergyQuery,
        isPetQuery: !!parsed.isPetQuery,
        budget: typeof parsed.budget === 'number' ? parsed.budget : undefined,
        detectedUseCases,
        modelInfo: {
          provider: config.provider,
          model: response.model || config.model,
        },
      };
    }

    // Fallback to regex if AI response parsing failed, but still include model info
    console.warn('[Classifier] AI response parsing failed, using regex fallback');
    const regexResult = classifyQueryRegex(query);
    regexResult.modelInfo = {
      provider: config.provider,
      model: response.model || config.model,
    };
    return regexResult;
  } catch (error) {
    console.error('[Classifier] AI classification error:', error);
    // Fallback to regex classification
    const regexResult = classifyQueryRegex(query);
    regexResult.modelInfo = {
      provider: 'regex',
      model: 'fallback',
    };
    return regexResult;
  }
}

function validateQueryType(type: string): QueryType {
  const validTypes: QueryType[] = ['product', 'comparison', 'support', 'accessory', 'guide', 'commercial', 'general'];
  return validTypes.includes(type as QueryType) ? (type as QueryType) : 'general';
}

function validateCategory(category: string): ProductCategory {
  const validCategories: ProductCategory[] = ['vacuum', 'air', 'hair', 'lighting', 'accessory', 'general'];
  return validCategories.includes(category as ProductCategory) ? (category as ProductCategory) : 'general';
}

/**
 * Detect product category from query (regex-based)
 */
function detectCategory(query: string): ProductCategory {
  const normalizedQuery = query.toLowerCase();

  const categoryScores: Record<ProductCategory, number> = {
    vacuum: 0,
    air: 0,
    hair: 0,
    lighting: 0,
    accessory: 0,
    general: 0,
  };

  // Score vacuum patterns
  for (const pattern of VACUUM_PATTERNS) {
    if (pattern.test(normalizedQuery)) {
      categoryScores.vacuum += 1;
    }
  }

  // Score air patterns
  for (const pattern of AIR_PATTERNS) {
    if (pattern.test(normalizedQuery)) {
      categoryScores.air += 1;
    }
  }

  // Score hair patterns
  for (const pattern of HAIR_PATTERNS) {
    if (pattern.test(normalizedQuery)) {
      categoryScores.hair += 1;
    }
  }

  // Score lighting patterns
  for (const pattern of LIGHTING_PATTERNS) {
    if (pattern.test(normalizedQuery)) {
      categoryScores.lighting += 1;
    }
  }

  // Find highest scoring category
  let maxScore = 0;
  let detectedCategory: ProductCategory = 'general';

  for (const [category, score] of Object.entries(categoryScores)) {
    if (score > maxScore) {
      maxScore = score;
      detectedCategory = category as ProductCategory;
    }
  }

  return detectedCategory;
}

/**
 * Classify a user query using regex patterns (fallback/sync version)
 */
export function classifyQueryRegex(query: string): ClassificationResult {
  const normalizedQuery = query.toLowerCase().trim();
  const scores: Record<QueryType, number> = {
    product: 0,
    comparison: 0,
    support: 0,
    accessory: 0,
    guide: 0,
    commercial: 0,
    general: 0,
  };

  // Detect special query contexts
  const isAccessibilityQuery = ACCESSIBILITY_PATTERNS.some(p => p.test(normalizedQuery));
  const isAllergyQuery = ALLERGY_PATTERNS.some(p => p.test(normalizedQuery));
  const isPetQuery = PET_PATTERNS.some(p => p.test(normalizedQuery));

  // Extract budget if mentioned
  const budget = extractBudget(query);

  // Boost product score for accessibility, allergy, pet, and budget queries
  if (isAccessibilityQuery) {
    scores.product += 2.0;
  }
  if (isAllergyQuery) {
    scores.product += 1.5;
  }
  if (isPetQuery) {
    scores.product += 1.5;
  }
  if (budget !== undefined) {
    scores.product += 1.5;
  }

  // Score each query type
  for (const [type, config] of Object.entries(QUERY_PATTERNS)) {
    const queryType = type as QueryType;

    // Strong indicators get 2.0 weight
    for (const pattern of config.strong) {
      if (pattern.test(normalizedQuery)) {
        scores[queryType] += 2.0;
      }
    }

    // Regular patterns get weighted score
    for (const pattern of config.patterns) {
      if (pattern.test(normalizedQuery)) {
        scores[queryType] += config.weight;
      }
    }
  }

  // Find highest scoring type
  let maxScore = 0;
  let classifiedType: QueryType = 'general';

  for (const [type, score] of Object.entries(scores)) {
    if (score > maxScore) {
      maxScore = score;
      classifiedType = type as QueryType;
    }
  }

  // Calculate confidence
  const totalScore = Object.values(scores).reduce((a, b) => a + b, 0);
  const confidence = totalScore > 0 ? Math.min(maxScore / Math.max(totalScore, 1), 1) : 0.5;

  // Detect product category
  const category = detectCategory(normalizedQuery);

  // Extract keywords
  const keywords = extractKeywords(normalizedQuery);

  // Determine image needs based on query type
  const needsProductImages = ['product', 'comparison', 'accessory', 'commercial'].includes(classifiedType);

  // Detect use-cases from query for FAQ filtering/boosting
  const detectedUseCases = detectUseCases(query);

  return {
    type: classifiedType,
    category,
    confidence: Math.round(confidence * 100) / 100,
    keywords,
    needsProductImages,
    ragFilters: RAG_CONFIGS[classifiedType],
    isAccessibilityQuery,
    isAllergyQuery,
    isPetQuery,
    budget,
    detectedUseCases,
  };
}

/**
 * Extract budget amount from query
 */
function extractBudget(query: string): number | undefined {
  // Match $XXX or £XXX pattern
  const currencyMatch = query.match(/[$£]\s*(\d+)/);
  if (currencyMatch) {
    return parseInt(currencyMatch[1], 10);
  }

  // Match "XXX dollars/pounds" pattern
  const wordMatch = query.match(/(\d+)\s*(dollar|pound|quid)/i);
  if (wordMatch) {
    return parseInt(wordMatch[1], 10);
  }

  return undefined;
}

/**
 * Detect use-cases from query for FAQ filtering/boosting
 * Returns array of use-case tags that match the user's context
 */
function detectUseCases(query: string): string[] {
  const q = query.toLowerCase();
  const useCases: string[] = [];

  // User demographics/needs
  if (/elderly|senior|aging|arthritis|limited mobility|older/i.test(q)) useCases.push('elderly-friendly');
  if (/family|families|children|kids|busy household/i.test(q)) useCases.push('family-homes');
  if (/pet|dog|cat|fur|dander|animal/i.test(q)) useCases.push('homes-with-pets');
  if (/allergy|allergies|asthma|hepa|filtration|dust|pollen/i.test(q)) useCases.push('allergy-sufferers');

  // Ergonomic/physical considerations
  if (/lightweight|easy|ergonomic|comfortable|grip|maneuver/i.test(q)) useCases.push('ergonomic');

  // Home size/type
  if (/large home|big home|multi-story|multi-room|whole house/i.test(q)) useCases.push('large-homes');
  if (/small|apartment|compact|studio|flat/i.test(q)) useCases.push('small-spaces');

  // Floor types
  if (/carpet|rug|carpeted/i.test(q)) useCases.push('carpet-cleaning');
  if (/hard floor|hardwood|tile|laminate|vinyl/i.test(q)) useCases.push('hard-floors');

  // Cleaning frequency/type
  if (/daily|everyday|regular|frequent/i.test(q)) useCases.push('daily-cleaning');
  if (/deep clean|thorough|intensive/i.test(q)) useCases.push('deep-cleaning');

  // Portability needs
  if (/cordless|portable|car|stairs|handheld/i.test(q)) useCases.push('portability');

  return useCases;
}

/**
 * Extract meaningful keywords from query
 */
export function extractKeywords(query: string): string[] {
  const tokens = query
    .toLowerCase()
    .replace(/[^\w\s-]/g, ' ')
    .split(/\s+/)
    .filter(token => token.length > 2);

  const keywords = [...new Set(tokens.filter(token => !STOP_WORDS.has(token)))];

  // Extract multi-word phrases
  const bigrams: string[] = [];
  for (let i = 0; i < tokens.length - 1; i++) {
    const bigram = `${tokens[i]} ${tokens[i + 1]}`;
    if (
      /dyson|v\d+|gen5|supersonic|airwrap|purifier/.test(bigram) ||
      /pet hair|hard floor|allergy|asthma/.test(bigram) ||
      /hot cool|air quality|hair dryer/.test(bigram.replace(/-/g, ' '))
    ) {
      bigrams.push(bigram.replace(/\s+/g, '-'));
    }
  }

  return [...keywords, ...bigrams].slice(0, 10);
}

/**
 * Augment query with related terms for better RAG retrieval
 */
export function augmentQuery(query: string, classification: ClassificationResult): string[] {
  const augmented = [query];

  switch (classification.type) {
    case 'product':
      if (/which|best|compare/i.test(query)) {
        augmented.push(query + ' comparison features specs');
      }
      if (classification.isPetQuery) {
        augmented.push(query + ' pet hair animal dander');
      }
      if (classification.isAllergyQuery) {
        augmented.push(query + ' HEPA filtration allergen');
      }
      break;

    case 'support':
      augmented.push(query + ' troubleshooting fix solution');
      break;

    case 'guide':
      augmented.push(query + ' how to tips cleaning maintenance');
      break;
  }

  return augmented;
}
