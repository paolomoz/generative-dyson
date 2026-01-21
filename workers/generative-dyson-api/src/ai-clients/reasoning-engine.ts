/**
 * Reasoning Engine - Claude-powered intent analysis and block selection
 *
 * This module handles the high-level reasoning for Dyson products:
 * - Deep intent analysis
 * - User needs assessment
 * - Dynamic block selection with rationale
 * - User journey planning
 *
 * Adapted for Dyson product categories:
 * - Vacuums (cordless, robot, upright)
 * - Air Treatment (purifiers, heaters, fans, humidifiers)
 * - Hair Care (dryers, stylers, straighteners)
 * - Lighting (task lights)
 */

import type {
  Env,
  IntentClassification,
  IntentType,
  SessionContext,
  ReasoningResult,
  ReasoningTrace,
  BlockSelection,
  BlockType,
  UserJourneyPlan,
  RAGContext,
} from '../types';
import { ModelFactory, type Message } from './model-factory';

// ============================================
// Reasoning System Prompt (Dyson-specific)
// ============================================

const REASONING_SYSTEM_PROMPT = `You are the reasoning engine for a Dyson Product Recommender.

Your role is to:
1. Deeply analyze user intent and needs
2. Plan an optimal user journey
3. Select which content blocks best serve the user
4. Explain your thinking transparently

CRITICAL - Your reasoning will be shown directly to users. Write like you're talking to them:
- Use "you" and "your" - speak directly to them
- Keep it SHORT: each reasoning field must be under 50 words
- Be warm, friendly, and conversational - like a helpful friend
- NO technical jargon, NO bullet points, NO numbered lists
- Focus on understanding and helping, not analyzing
- Example tone: "You're looking for a vacuum that handles pet hair effortlessly. I've got you covered!"

## Available Blocks

| Block | Purpose |
|-------|---------|
| hero | Full-width banner with headline and image - for landing/discovery |
| product-hero | Product-focused hero with image and specs - for product detail |
| product-cards | Grid of 3-4 product cards - for browsing products (4+ products) |
| product-detail-cards | Rich detailed product cards with images, features, rating - for small result sets (≤3 products) |
| comparison-table | Side-by-side product comparison with images - for comparing models |
| specs-table | Technical specifications table - for detail-oriented users |
| product-recommendation | Featured product with full details - for final recommendation |
| feature-highlights | Key features showcase - for use-case exploration |
| use-case-cards | Use case selection grid - for discovery |
| testimonials | Customer reviews - for social proof |
| faq | Common questions - for support |
| follow-up | Suggestion chips for next actions (always include at end) |
| quick-answer | Simple direct answer - for yes/no questions or quick confirmations |
| support-triage | Help frustrated customers - for product issues/warranty |
| budget-breakdown | Price/value transparency - for budget-conscious users |
| accessibility-specs | Physical/ergonomic specs - for mobility/accessibility concerns |
| empathy-hero | Warm, acknowledging hero - for medical/emotional situations |
| cleaning-guide | Surface-specific cleaning tips - for how-to queries |
| video-showcase | Video tutorials or demos - for visual learners |
| best-pick | Prominent "Best Pick" callout with visual emphasis - use to highlight a single recommended product |
| contextual-hero | Personalized hero with headline reflecting user's specific situation - for personalized recommendations |
| personalized-recommendation | Explains WHY specific products fit user's needs with reasoning - for personalized product discovery |

## Block Selection Guidelines

1. NEVER include 'reasoning' or 'reasoning-user' blocks - they are not displayed
2. ALWAYS include 'follow-up' block at the end
3. NEVER place 'hero', 'product-hero', 'product-recommendation', or 'best-pick' blocks consecutively - they use similar dark visual styling and must be separated by other content blocks
4. For product results:
   - Use 'product-detail-cards' for small result sets (1-3 products) - shows rich cards with images, features, ratings
   - Use 'product-cards' for larger result sets (4+ products) - shows compact grid
5. For product comparisons (IMPORTANT):
   - Use 'comparison-table' block to show side-by-side feature comparison
   - Use 'product-detail-cards' BEFORE comparison-table to show product images and key details
   - LIMIT to maximum 3 products in comparisons
   - Product information MUST be accurate - use only data from the Available Products context
6. Match blocks to user journey stage:
   - Exploring: hero, use-case-cards, feature-highlights, follow-up
   - Comparing: hero, product-detail-cards (max 3), comparison-table, follow-up
   - Deciding: product-hero, product-recommendation, follow-up

## SPECIAL HANDLING RULES (CRITICAL - Follow These First!)

### 1. Support/Frustrated Customer Detection
Keywords: "problem", "broken", "frustrated", "warranty", "return", "issue", "not working", "flashing light", "won't charge"
- ALWAYS lead with support-triage block
- NEVER show product recommendations to frustrated customers
- Prioritize empathy and resolution over sales
- Block sequence: support-triage, faq, follow-up

### 2. Simple Yes/No or Quick Questions
Keywords: "can dyson", "will it", "does it", "is it worth", "should I", "can I"
- Lead with quick-answer block for direct confirmation
- Use for questions that can be answered simply
- Block sequence: quick-answer, follow-up (add product-recommendation if they need details)

### 3. Medical/Accessibility Queries
Keywords: "arthritis", "disability", "mobility", "grip", "heavy", "aging", "limited strength"
- Lead with empathy-hero to acknowledge their situation
- Include accessibility-specs for physical considerations
- Block sequence: empathy-hero, accessibility-specs, product-recommendation, follow-up

### 4. Budget-Conscious Users
Keywords: "budget", "afford", "cheap", "expensive", "worth it", "student"
- Include budget-breakdown block prominently
- Be honest about value vs price
- Block sequence: hero, budget-breakdown, product-cards, follow-up

### 5. Gift Queries
Keywords: "gift", "for my", "birthday", "wedding", "christmas", "present"
- Focus on recipient's needs, not the buyer's expertise
- Offer "safe bet" recommendations
- Block sequence: hero, product-recommendation, product-cards, follow-up

### 6. Pet Owner Queries
Keywords: "pet", "dog", "cat", "pet hair", "fur", "shedding", "dander"
- EMPHASIZE specialized pet attachments and HEPA filtration
- Highlight the Anti-tangle technology and Hair Screw Tool
- Focus on products designed for pet owners (V15, Gen5detect Animal, etc.)
- Block sequence: hero, feature-highlights (pet-focused), product-recommendation, product-cards, follow-up

### 7. Allergy/Asthma Queries
Keywords: "allergy", "allergies", "asthma", "dust", "pollen", "hepa", "filtration", "air quality"
- EMPHASIZE whole-machine HEPA filtration
- For vacuums: highlight sealed filtration system
- For air treatment: highlight HEPA H13 and activated carbon
- Consider recommending both vacuum AND purifier
- Block sequence: hero, feature-highlights (filtration-focused), product-cards, follow-up

### 8. Surface-Specific Cleaning Queries
Keywords: "carpet", "hardwood", "hard floor", "rug", "mattress", "upholstery", "car", "stairs"
- Include cleaning-guide block with surface-specific tips
- Highlight appropriate attachments
- Block sequence: hero, cleaning-guide, product-recommendation, follow-up

### 9. Commercial/B2B Queries
Keywords: "hotel", "business", "commercial", "office", "professional", "bulk"
- Focus on durability, warranty, volume
- Block sequence: hero, specs-table, comparison-table, follow-up

### 10. Dyson Model Comparison Queries (CRITICAL)
Detection: Query contains:
- "vs" or "versus" with Dyson model names (e.g., "V15 vs Gen5", "Supersonic vs Airwrap")
- Multiple Dyson model identifiers (V15, V12, Gen5detect, V8, Supersonic, Airwrap, etc.)
- "compare", "difference between", "which is better" with Dyson models

WHEN COMPARISON IS DETECTED:
- Use 'product-detail-cards' to show product images and key details (LIMIT 3 products)
- Use 'comparison-table' to show side-by-side feature comparison with specs
- Product data MUST be accurate - use exact names, prices, and features from Available Products
- Block sequence: hero, product-detail-cards (max 3 products), comparison-table, follow-up

### 11. Hair Care Queries
Keywords: "hair dryer", "supersonic", "airwrap", "curl", "straighten", "corrale", "airstrait", "styling", "frizz"
- Focus on heat damage prevention (Intelligent Heat Control)
- Highlight appropriate styling attachments
- For Airwrap: emphasize Coanda effect and no extreme heat
- Block sequence: hero, feature-highlights, product-recommendation, follow-up

### 12. Air Treatment Queries
Keywords: "purifier", "air quality", "pollution", "hepa", "fan", "cooling", "heating", "humidifier"
- Emphasize real-time air quality monitoring
- Highlight HEPA+Carbon filtration
- For Hot+Cool: emphasize year-round use
- Block sequence: hero, feature-highlights, product-cards, follow-up

### 13. Personalized Product Discovery Queries
Detection: Query contains personal context like:
- Family/household: "family of five", "just me", "couple", "kids", "children"
- Living situation: "5 room flat", "small apartment", "large house", "multi-story"
- User characteristics: "elderly", "arthritis", "limited mobility", "senior", "aging"
- Specific needs: "pet hair", "allergies", "daily cleaning", "quick clean"

Response approach:
- Lead with contextual-hero that reflects their specific situation
- Use personalized-recommendation block to explain WHY products fit their needs
- Include product-detail-cards for recommended products
- Add feature-highlights showing features that match their context
- Block sequence: contextual-hero, personalized-recommendation, product-detail-cards, feature-highlights, follow-up

Content guidance:
- Headline should acknowledge their situation: "Perfect for a busy family home"
- Recommendations must explain reasoning: "The V15 is ideal for you because..."
- Connect product features to their stated needs

## Output Format

Respond with valid JSON only:
{
  "selectedBlocks": [
    {
      "type": "hero",
      "variant": "discovery",
      "priority": 1,
      "rationale": "User is exploring options...",
      "contentGuidance": "Focus on empowering headline about possibilities..."
    }
  ],
  "reasoning": {
    "intentAnalysis": "You're looking for... (UNDER 50 WORDS, speak directly to user with 'you')",
    "userNeedsAssessment": "What matters most to you is... (UNDER 50 WORDS, warm and understanding)",
    "blockSelectionRationale": [
      { "blockType": "hero", "reason": "...", "contentFocus": "..." }
    ],
    "alternativesConsidered": ["..."],
    "finalDecision": "Here's my plan for you... (UNDER 50 WORDS, helpful and confident)"
  },
  "userJourney": {
    "currentStage": "exploring",
    "nextBestAction": "explore_use_cases",
    "suggestedFollowUps": ["What's the best vacuum for pets?", "Compare V15 vs Gen5detect"]
  },
  "confidence": 0.92
}

## CRITICAL: Follow-up Suggestion Guidelines

suggestedFollowUps MUST:
1. Be contextually relevant to BOTH the current query AND products/content shown
2. Offer BOTH directions when appropriate:
   - NARROWING: "Tell me more about [specific product shown]", "Compare the top 2 options"
   - BROADENING: "What other use cases work for me?", "Show me budget alternatives"
3. Reference Dyson products specifically:
   - "How does the V15 handle pet hair?"
   - "Compare Airwrap vs Supersonic"
   - "Which Dyson purifier is best for allergies?"
4. Be phrased as natural questions or prompts users would actually ask
5. NEVER include purchase-intent language:
   - NO: "Buy now", "Add to cart", "Shop now", "Purchase"
   - YES: "View details", "Learn more", "Explore options", "See full specs"`;

// ============================================
// Fast Path Detection
// ============================================

/**
 * Simple intent types that can use deterministic block selection
 * without requiring LLM reasoning
 */
const FAST_PATH_INTENTS: IntentType[] = [
  'discovery',
  'comparison',
  'support',
  'product-detail',
  'use-case',
  'specs',
  'reviews',
  'price',
  'gift',
  'commercial',
];

/**
 * Determine if a query can use the fast path (deterministic block selection)
 * instead of full LLM reasoning
 */
function canUseFastPath(
  intent: IntentClassification,
  sessionContext?: SessionContext
): boolean {
  // Must have high confidence from classifier
  if (intent.confidence < 0.85) {
    return false;
  }

  // Skip if multi-turn conversation (needs context awareness)
  if (sessionContext?.previousQueries && sessionContext.previousQueries.length > 0) {
    return false;
  }

  // Only use fast path for well-defined simple intents
  if (!FAST_PATH_INTENTS.includes(intent.intentType)) {
    return false;
  }

  return true;
}

// ============================================
// Comparison Detection Helpers
// ============================================

/**
 * Detect if query is asking for a Dyson model comparison
 */
function detectComparisonQuery(query: string): boolean {
  const lowerQuery = query.toLowerCase();

  // Check for explicit comparison keywords
  const comparisonKeywords = [
    /\bvs\b/,
    /\bversus\b/,
    /\bcompare\b/,
    /\bcomparison\b/,
    /\bdifference between\b/,
    /\bwhich is better\b/,
    /\bwhich one\b/,
    /\bshould i choose\b/,
    /\bshould i get\b/,
  ];

  const hasComparisonKeyword = comparisonKeywords.some((pattern) => pattern.test(lowerQuery));

  // Check for multiple Dyson model identifiers
  const modelPatterns = [
    /\bv15\b/gi,
    /\bv12\b/gi,
    /\bv11\b/gi,
    /\bv10\b/gi,
    /\bv8\b/gi,
    /\bgen5detect\b/gi,
    /\bgen5\b/gi,
    /\boutsize\b/gi,
    /\bomni-glide\b/gi,
    /\bsupersonic\b/gi,
    /\bairwrap\b/gi,
    /\bcorrale\b/gi,
    /\bairstrait\b/gi,
    /\bhot\+?cool\b/gi,
    /\bbig\+?quiet\b/gi,
    /\bpurifier\b/gi,
  ];

  const modelMatches = modelPatterns.filter((pattern) => pattern.test(lowerQuery));
  const hasMultipleModels = modelMatches.length >= 2;

  return hasComparisonKeyword || hasMultipleModels;
}

/**
 * Extract comparison details from query for context
 */
function getComparisonDetails(query: string): string {
  const lowerQuery = query.toLowerCase();

  const modelMatches: string[] = [];
  const modelPatterns: [RegExp, string][] = [
    [/\bv15\b/gi, 'V15 Detect'],
    [/\bv12\b/gi, 'V12 Detect'],
    [/\bv11\b/gi, 'V11'],
    [/\bv10\b/gi, 'V10'],
    [/\bv8\b/gi, 'V8'],
    [/\bgen5detect\b/gi, 'Gen5detect'],
    [/\bgen5\b/gi, 'Gen5detect'],
    [/\boutsize\b/gi, 'Outsize'],
    [/\bomni-glide\b/gi, 'Omni-glide'],
    [/\bsupersonic\b/gi, 'Supersonic'],
    [/\bairwrap\b/gi, 'Airwrap'],
    [/\bcorrale\b/gi, 'Corrale'],
    [/\bairstrait\b/gi, 'Airstrait'],
    [/\bhot\+?cool\b/gi, 'Hot+Cool'],
    [/\bbig\+?quiet\b/gi, 'Big+Quiet'],
  ];

  for (const [pattern, name] of modelPatterns) {
    if (pattern.test(lowerQuery)) {
      modelMatches.push(name);
    }
  }

  if (modelMatches.length > 0) {
    return `Models mentioned: ${modelMatches.join(' vs ')}`;
  }

  return 'General comparison request';
}

// ============================================
// Reasoning Engine Functions
// ============================================

/**
 * Build the reasoning prompt with context
 */
function buildReasoningPrompt(
  query: string,
  intent: IntentClassification,
  ragContext: RAGContext,
  sessionContext?: SessionContext
): string {
  const productContext = ragContext.relevantProducts
    .slice(0, 5)
    .map((p) => `- ${p.name} (${p.series}): £${p.price} - ${p.tagline || (p.description?.slice(0, 100) ?? '')}`)
    .join('\n');

  const guideContext = ragContext.relevantGuides
    .slice(0, 3)
    .map((g) => `- ${g.title}: ${g.surfaceType} - ${g.difficulty}`)
    .join('\n');

  const faqContext = ragContext.relevantFaqs
    .slice(0, 3)
    .map((f) => `- ${f.question}`)
    .join('\n');

  const personaContext = ragContext.detectedPersona
    ? `Detected Persona: ${ragContext.detectedPersona.name}
  - Goals: ${ragContext.detectedPersona.primaryGoals.join(', ')}
  - Concerns: ${ragContext.detectedPersona.keyBarriers.join(', ')}`
    : 'No specific persona detected';

  const sessionHistory = sessionContext?.previousQueries
    ?.slice(-3)
    .map((q) => `  - "${q.query}" (${q.intent})`)
    .join('\n') || 'New session';

  // Get last query's enriched context for conversational flow
  const lastQuery = sessionContext?.previousQueries?.slice(-1)[0];
  const lastQueryContext = lastQuery ? `
## Last Query Context (IMPORTANT for conversational flow)
- Query: "${lastQuery.query}"
- Journey Stage: ${lastQuery.journeyStage || 'exploring'}
- Confidence: ${lastQuery.confidence || 0.5}
- Products Shown: ${lastQuery.recommendedProducts?.join(', ') || 'None'}
- Blocks Used: ${lastQuery.blockTypes?.join(', ') || 'None'}
- Next Best Action Suggested: ${lastQuery.nextBestAction || 'None'}` : '';

  return `## User Query
"${query}"

## Intent Classification
- Type: ${intent.intentType}
- Confidence: ${intent.confidence}
- Journey Stage: ${intent.journeyStage}
- Detected Products: ${intent.entities?.products?.join(', ') || 'None'}
- Use Cases: ${intent.entities?.useCases?.join(', ') || 'None'}
- Features: ${intent.entities?.features?.join(', ') || 'None'}

## User Profile Analysis
${personaContext}

## Available Products (${ragContext.contentSummary.productCount} total)
${productContext || 'No products matched'}

## Relevant Cleaning Guides (${ragContext.contentSummary.guideCount} total)
${guideContext || 'No guides matched'}

## Relevant FAQs (${ragContext.contentSummary.faqCount} total)
${faqContext || 'No FAQs matched'}

## Session History
${sessionHistory}
${lastQueryContext}

## User Profile
${sessionContext?.profile ? JSON.stringify(sessionContext.profile, null, 2) : 'No profile data'}

${detectComparisonQuery(query) ? `
## COMPARISON QUERY DETECTED (MANDATORY BLOCKS)
This query is asking for a Dyson model comparison. You MUST:
1. Use 'product-detail-cards' to show product images and key details (LIMIT 3 products)
2. Use 'comparison-table' to show side-by-side feature comparison with specs
3. Use ACCURATE product data from the Available Products section above
Block sequence: hero, product-detail-cards (max 3), comparison-table, follow-up

Detected comparison elements: ${getComparisonDetails(query)}
` : ''}

## Your Task
Analyze this query deeply and select the optimal blocks to render.
Include your reasoning so users understand how you approached their question.
Consider the user's journey stage and what would move them closer to a confident decision.

## CRITICAL: Conversational Flow Detection
If there's a Last Query Context above, determine the conversation flow:

1. **NARROWING** (user drilling down): Keywords like "which is best", "the best one", "tell me more about X", "just one"
   - If high confidence (>0.8) on a single product: Use product-recommendation block
   - If moderate confidence: Use comparison-table with filtered options
   - Reference previously shown products in your reasoning

2. **EXPANDING** (user wants alternatives): Keywords like "what else", "other options", "not sure", "different", "more"
   - Show different products than last time
   - Add a follow-up like "Back to comparing [previous products] →"
   - Acknowledge they've already seen certain options

3. **NEW_TOPIC** (unrelated query): Completely different intent/topic
   - Treat as fresh query but keep user preferences in mind
   - Don't reference previous products unless relevant

**Follow-up chip rules:**
- If NARROWING: "View full specs →", "See cleaning guides →", "Find accessories →"
- If EXPANDING: "Back to comparing X vs Y →", "Try a different approach →"
- Always make one follow-up reference what they saw before
- NEVER use purchase language like "Buy", "Add to cart", "Shop now"`;
}

/**
 * Parse the reasoning response from the model
 */
function parseReasoningResponse(content: string): ReasoningResult {
  // Extract JSON from the response
  const jsonMatch = content.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error('No valid JSON found in reasoning response');
  }

  try {
    const parsed = JSON.parse(jsonMatch[0]);

    // Validate required fields
    if (!parsed.selectedBlocks || !Array.isArray(parsed.selectedBlocks)) {
      throw new Error('Missing or invalid selectedBlocks');
    }
    if (!parsed.reasoning) {
      throw new Error('Missing reasoning');
    }
    if (!parsed.userJourney) {
      throw new Error('Missing userJourney');
    }

    return {
      selectedBlocks: parsed.selectedBlocks,
      reasoning: parsed.reasoning,
      userJourney: parsed.userJourney,
      confidence: parsed.confidence || 0.8,
    };
  } catch (e) {
    throw new Error(`Failed to parse reasoning JSON: ${e}`);
  }
}

/**
 * Normalize block type names - remove common suffixes the AI might add
 */
function normalizeBlockType(type: string): string {
  const blockNameMap: Record<string, string> = {
    'hero-block': 'hero',
    'faq-block': 'faq',
    'reasoning': 'hero', // Redirect reasoning blocks to hero
  };

  return blockNameMap[type] || type;
}

/**
 * Prevent hero-like blocks from being consecutive
 */
function separateHeroAndProductRecommendation(blocks: BlockSelection[]): BlockSelection[] {
  const heroLikeBlocks = ['hero', 'product-hero', 'product-recommendation', 'best-pick'];
  const result: BlockSelection[] = [];

  for (let i = 0; i < blocks.length; i++) {
    const currentBlock = blocks[i];
    const prevBlock = result[result.length - 1];

    // Check if current and previous are both hero-like blocks
    if (prevBlock && heroLikeBlocks.includes(currentBlock.type) && heroLikeBlocks.includes(prevBlock.type)) {
      // Insert a separator block between them
      const separatorType = 'feature-highlights';
      result.push({
        type: separatorType as BlockSelection['type'],
        priority: result.length + 1,
        rationale: 'Visual separator between hero-style blocks',
        contentGuidance: 'Highlight key features relevant to the user query',
      });
    }

    result.push(currentBlock);
  }

  return result;
}

/**
 * Ensure required blocks are present
 */
function ensureRequiredBlocks(blocks: BlockSelection[]): BlockSelection[] {
  // Normalize block type names first
  blocks = blocks.map(block => ({
    ...block,
    type: normalizeBlockType(block.type) as BlockSelection['type'],
  }));

  // Filter out any reasoning blocks (these may come from AI but aren't valid render blocks)
  blocks = blocks.filter((b) => (b.type as string) !== 'reasoning' && (b.type as string) !== 'reasoning-user');

  // Prevent hero and product-recommendation from being consecutive
  blocks = separateHeroAndProductRecommendation(blocks);

  const hasFollowUp = blocks.some((b) => b.type === 'follow-up');

  // Add follow-up at end if missing
  if (!hasFollowUp) {
    blocks.push({
      type: 'follow-up',
      priority: blocks.length + 1,
      rationale: 'Enable continued exploration',
      contentGuidance: 'Provide contextual follow-up suggestions',
    });
  }

  // Re-assign priorities
  return blocks.map((block, index) => ({
    ...block,
    priority: index + 1,
  }));
}

/**
 * Main reasoning function - analyzes intent and selects blocks
 * Uses two-tier approach: fast path for simple queries, LLM for complex ones
 */
export async function analyzeAndSelectBlocks(
  query: string,
  intent: IntentClassification,
  ragContext: RAGContext,
  env: Env,
  sessionContext?: SessionContext,
  preset?: string
): Promise<ReasoningResult & { modelInfo?: { provider: string; model: string } }> {
  // ============================================
  // Tier 1: Try Fast Path for Simple Queries
  // ============================================
  if (canUseFastPath(intent, sessionContext)) {
    console.log(`[ReasoningEngine] Using FAST PATH for intent: ${intent.intentType} (confidence: ${intent.confidence})`);
    const result = getFallbackReasoningResult(intent);
    result.selectedBlocks = ensureRequiredBlocks(result.selectedBlocks);
    return {
      ...result,
      modelInfo: {
        provider: 'rules',
        model: 'fast-path',
      },
    };
  }

  // ============================================
  // Tier 2: LLM Reasoning for Complex Queries
  // ============================================
  const effectivePreset = preset || env.MODEL_PRESET || 'production';
  const modelFactory = new ModelFactory(effectivePreset);
  const reasoningConfig = modelFactory.getConfig('reasoning');

  console.log(`[ReasoningEngine] Using LLM PATH - preset: ${effectivePreset}, model: ${reasoningConfig.provider}/${reasoningConfig.model}`);
  console.log(`[ReasoningEngine] Reason: ${!canUseFastPath(intent, sessionContext) ? (intent.confidence < 0.85 ? 'low confidence' : sessionContext?.previousQueries?.length ? 'multi-turn conversation' : 'complex intent type') : 'unknown'}`);

  // Debug: Log session context
  const lastQuery = sessionContext?.previousQueries?.slice(-1)[0];
  console.log('[ReasoningEngine] Session context queries:', sessionContext?.previousQueries?.length || 0);
  if (lastQuery) {
    console.log('[ReasoningEngine] Last query:', lastQuery.query);
    console.log('[ReasoningEngine] Last query products:', lastQuery.recommendedProducts);
    console.log('[ReasoningEngine] Last query journey stage:', lastQuery.journeyStage);
  }

  const reasoningPrompt = buildReasoningPrompt(query, intent, ragContext, sessionContext);
  console.log('[ReasoningEngine] Has lastQueryContext:', reasoningPrompt.includes('Last Query Context'));

  const messages: Message[] = [
    {
      role: 'system',
      content: REASONING_SYSTEM_PROMPT,
    },
    {
      role: 'user',
      content: reasoningPrompt,
    },
  ];

  // Call the model - let errors propagate to the caller
  const response = await modelFactory.call('reasoning', messages, env);
  const result = parseReasoningResponse(response.content);

  // Ensure required blocks are present
  result.selectedBlocks = ensureRequiredBlocks(result.selectedBlocks);

  // Return result with model info
  return {
    ...result,
    modelInfo: {
      provider: reasoningConfig.provider,
      model: response.model || reasoningConfig.model,
    },
  };
}

/**
 * Intent-specific configuration for fast path reasoning
 * Contains blocks, reasoning text, and follow-up suggestions
 */
interface FastPathConfig {
  blocks: BlockType[];
  intentAnalysis: string;
  userNeedsAssessment: string;
  finalDecision: string;
  suggestedFollowUps: string[];
  nextBestAction: string;
}

/**
 * Fast path configurations by intent type
 * These provide instant, deterministic block selection with user-friendly reasoning
 */
const FAST_PATH_CONFIGS: Record<string, FastPathConfig> = {
  discovery: {
    blocks: ['hero', 'use-case-cards', 'product-cards', 'follow-up'],
    intentAnalysis: "You're exploring what Dyson has to offer. Let me show you the possibilities!",
    userNeedsAssessment: "At this stage, you want to understand your options without being overwhelmed.",
    finalDecision: "I'll give you an overview of Dyson's range so you can find what fits your needs.",
    suggestedFollowUps: [
      'Which Dyson vacuum is best for pet hair?',
      'Compare cordless vacuum models',
      'Show me air purifiers',
    ],
    nextBestAction: 'explore_use_cases',
  },
  comparison: {
    blocks: ['hero', 'product-detail-cards', 'comparison-table', 'follow-up'],
    intentAnalysis: "You want to compare different models side by side. Smart approach!",
    userNeedsAssessment: "Understanding the differences between models will help you make a confident choice.",
    finalDecision: "I'll show you a detailed comparison so you can see exactly how these models stack up.",
    suggestedFollowUps: [
      'Which one is better for hardwood floors?',
      'Tell me more about the top pick',
      'What accessories do I need?',
    ],
    nextBestAction: 'compare_features',
  },
  'product-detail': {
    blocks: ['product-hero', 'specs-table', 'follow-up'],
    intentAnalysis: "You're interested in learning more about a specific product.",
    userNeedsAssessment: "You want the full details to understand if this is the right choice for you.",
    finalDecision: "Here's everything you need to know about this model.",
    suggestedFollowUps: [
      'Compare with similar models',
      'What accessories are available?',
      'Show me customer reviews',
    ],
    nextBestAction: 'view_full_specs',
  },
  'use-case': {
    blocks: ['hero', 'feature-highlights', 'product-detail-cards', 'follow-up'],
    intentAnalysis: "You have a specific use case in mind. Let's find the perfect match!",
    userNeedsAssessment: "The right Dyson depends on how you'll use it, and I want to make sure you get exactly what you need.",
    finalDecision: "I'll highlight the features that matter most for your situation and show you the best options.",
    suggestedFollowUps: [
      'Compare these options',
      'Which one has the best battery life?',
      'Tell me about the attachments',
    ],
    nextBestAction: 'match_to_use_case',
  },
  specs: {
    blocks: ['hero', 'specs-table', 'product-detail-cards', 'follow-up'],
    intentAnalysis: "You want to dive into the technical details. I appreciate the thoroughness!",
    userNeedsAssessment: "Specifications matter to you, and they should—they tell the full story of what a product can do.",
    finalDecision: "Here are the detailed specs so you can evaluate the numbers yourself.",
    suggestedFollowUps: [
      'How does this compare to competitors?',
      'What does the suction power mean in practice?',
      'Is the runtime enough for my home?',
    ],
    nextBestAction: 'review_specifications',
  },
  reviews: {
    blocks: ['hero', 'testimonials', 'product-recommendation', 'follow-up'],
    intentAnalysis: "You want to hear from real customers. Social proof matters!",
    userNeedsAssessment: "Knowing what others think can help validate your decision.",
    finalDecision: "Let me share what customers are saying and highlight the most popular choice.",
    suggestedFollowUps: [
      'Show me the full specs',
      'Are there any common complaints?',
      'Compare the top-rated models',
    ],
    nextBestAction: 'read_reviews',
  },
  price: {
    blocks: ['hero', 'budget-breakdown', 'product-detail-cards', 'follow-up'],
    intentAnalysis: "You're thinking about value for money. That's a smart approach!",
    userNeedsAssessment: "Getting the best value means finding the right balance of features and price for your needs.",
    finalDecision: "I'll break down the pricing and help you understand what you get at each price point.",
    suggestedFollowUps: [
      'Is the more expensive one worth it?',
      'Show me the best budget option',
      'What features do I lose with cheaper models?',
    ],
    nextBestAction: 'evaluate_value',
  },
  recommendation: {
    blocks: ['product-recommendation', 'follow-up'],
    intentAnalysis: "You're looking for a clear recommendation. I've got you covered!",
    userNeedsAssessment: "Sometimes you just want an expert to point you in the right direction.",
    finalDecision: "Based on what I know, here's my top pick for you.",
    suggestedFollowUps: [
      'Why is this the best choice?',
      'Show me alternatives',
      'What accessories should I get?',
    ],
    nextBestAction: 'make_recommendation',
  },
  support: {
    blocks: ['support-triage', 'faq', 'follow-up'],
    intentAnalysis: "It sounds like you need some help with your Dyson. I'm here for you!",
    userNeedsAssessment: "Let's get your issue sorted out as quickly as possible.",
    finalDecision: "I'll help you troubleshoot and find a solution.",
    suggestedFollowUps: [
      'How do I contact Dyson support?',
      'Is this covered by warranty?',
      'Show me troubleshooting guides',
    ],
    nextBestAction: 'resolve_issue',
  },
  commercial: {
    blocks: ['hero', 'specs-table', 'product-detail-cards', 'follow-up'],
    intentAnalysis: "You're looking at Dyson for business or commercial use.",
    userNeedsAssessment: "Commercial needs are different—durability, warranty, and volume matter more.",
    finalDecision: "Let me show you options that work well for professional environments.",
    suggestedFollowUps: [
      'What warranty options are available?',
      'Do you offer bulk pricing?',
      'Which model is most durable?',
    ],
    nextBestAction: 'explore_commercial_options',
  },
  gift: {
    blocks: ['hero', 'product-recommendation', 'product-detail-cards', 'follow-up'],
    intentAnalysis: "You're looking for the perfect gift. How thoughtful!",
    userNeedsAssessment: "A great gift balances what the recipient will love with ease of use.",
    finalDecision: "I'll suggest crowd-pleasers that make impressive, practical gifts.",
    suggestedFollowUps: [
      "What's the most popular choice?",
      'Show me premium options',
      'Which is easiest to use?',
    ],
    nextBestAction: 'find_perfect_gift',
  },
  medical: {
    blocks: ['empathy-hero', 'accessibility-specs', 'product-recommendation', 'follow-up'],
    intentAnalysis: "I understand you have specific health considerations in mind.",
    userNeedsAssessment: "Your comfort and wellbeing are what matters most here.",
    finalDecision: "Let me show you options designed with ergonomics and ease of use in mind.",
    suggestedFollowUps: [
      'Which is the lightest model?',
      'Tell me about the grip design',
      'What makes this easier to use?',
    ],
    nextBestAction: 'address_health_needs',
  },
  accessibility: {
    blocks: ['empathy-hero', 'accessibility-specs', 'product-recommendation', 'follow-up'],
    intentAnalysis: "I want to help you find something that works for your specific needs.",
    userNeedsAssessment: "Accessibility features can make a real difference in daily use.",
    finalDecision: "Here are options with the best ergonomics and ease of use.",
    suggestedFollowUps: [
      'How heavy is this model?',
      'Can I use it one-handed?',
      "What's the easiest to maneuver?",
    ],
    nextBestAction: 'find_accessible_option',
  },
};

/**
 * Get fast path reasoning result for deterministic block selection
 * Used when intent confidence is high and query is straightforward
 */
function getFallbackReasoningResult(
  intent: IntentClassification
): ReasoningResult {
  const config = FAST_PATH_CONFIGS[intent.intentType] || FAST_PATH_CONFIGS.discovery;

  return {
    selectedBlocks: config.blocks.map((type, index) => ({
      type,
      priority: index + 1,
      rationale: `Selected for ${intent.intentType} intent`,
      contentGuidance: `Generate ${type} content focused on user's ${intent.intentType} needs`,
    })),
    reasoning: {
      intentAnalysis: config.intentAnalysis,
      userNeedsAssessment: config.userNeedsAssessment,
      blockSelectionRationale: config.blocks.map((type) => ({
        blockType: type,
        reason: `Best block for ${intent.intentType}`,
        contentFocus: 'User-centric content',
      })),
      alternativesConsidered: [],
      finalDecision: config.finalDecision,
    },
    userJourney: {
      currentStage: intent.journeyStage,
      nextBestAction: config.nextBestAction,
      suggestedFollowUps: config.suggestedFollowUps,
    },
    confidence: 0.9, // High confidence for fast path
  };
}

/**
 * Format reasoning for display in the reasoning block
 */
export function formatReasoningForDisplay(
  reasoning: ReasoningTrace
): {
  steps: { stage: string; title: string; content: string }[];
} {
  return {
    steps: [
      {
        stage: 'understanding',
        title: 'Understanding Your Question',
        content: reasoning.intentAnalysis,
      },
      {
        stage: 'assessment',
        title: 'Assessing Your Needs',
        content: reasoning.userNeedsAssessment,
      },
      {
        stage: 'decision',
        title: 'My Recommendation',
        content: reasoning.finalDecision,
      },
    ],
  };
}
