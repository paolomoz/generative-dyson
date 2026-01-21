/**
 * Generative Dyson Types
 * Core type definitions for the AI-driven content generation system
 */

// ============================================
// Product Types (Dyson-specific)
// ============================================

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: ProductCategory;
  series: string;
  price: number;
  originalPrice?: number | null;
  availability?: 'in-stock' | 'out-of-stock' | 'limited';
  description?: string;
  tagline?: string;
  features?: string[];
  featureTags?: string[];
  specs?: ProductSpecs;
  images?: ProductImages;
  url?: string;
}

export type ProductCategory = 'vacuum' | 'air' | 'hair' | 'lighting' | 'accessory' | 'general';

export interface ProductSpecs {
  runtime?: string;
  suction?: string;
  binCapacity?: string;
  weight?: string;
  dimensions?: string;
  filtration?: string;
  // Air treatment specific
  hepaRating?: string;
  noiseLevel?: string;
  coverage?: string;
  // Hair care specific
  heatSettings?: number;
  attachments?: string[];
}

export interface ProductImages {
  primary: string;
  gallery?: string[];
}

// ============================================
// Guide Types (Dyson-specific)
// ============================================

export interface CleaningGuide {
  id: number;
  title: string;
  surfaceType: string;
  difficulty: string;
  productsRecommended?: string[];
  steps?: string[];
}

// ============================================
// FAQ Types
// ============================================

export interface FAQ {
  id: number;
  question: string;
  answer: string;
  category: string;
  topicTags?: string[];
}

// ============================================
// Video Types
// ============================================

export interface Video {
  id: string;
  title: string;
  description?: string;
  url: string;
  thumbnail?: string;
  category?: string;
}

// ============================================
// Accessory Types
// ============================================

export interface Accessory {
  id: string;
  name: string;
  type: 'attachment' | 'filter' | 'battery' | 'stand' | 'dock' | 'accessory';
  price: number;
  description?: string;
  compatibility?: string[];
  images?: ProductImages;
}

// ============================================
// Intent & Classification Types
// ============================================

export interface IntentClassification {
  intentType: IntentType;
  confidence: number;
  entities: {
    products: string[];
    useCases: string[];
    features: string[];
    priceRange?: string;
  };
  journeyStage: JourneyStage;
}

export type IntentType =
  | 'discovery'
  | 'comparison'
  | 'product-detail'
  | 'use-case'
  | 'specs'
  | 'reviews'
  | 'price'
  | 'recommendation'
  | 'support'
  | 'commercial'
  | 'gift'
  | 'medical'
  | 'accessibility';

export type JourneyStage = 'exploring' | 'comparing' | 'deciding';

// ============================================
// Block Selection Types
// ============================================

export interface BlockSelection {
  type: BlockType;
  variant?: string;
  priority: number;
  rationale: string;
  contentGuidance: string;
}

export type BlockType =
  | 'hero'
  | 'product-hero'
  | 'product-cards'
  | 'product-detail-cards'
  | 'comparison-table'
  | 'specs-table'
  | 'product-recommendation'
  | 'feature-highlights'
  | 'use-case-cards'
  | 'testimonials'
  | 'faq'
  | 'follow-up'
  | 'split-content'
  | 'columns'
  | 'text'
  | 'intro-summary'
  | 'quick-answer'
  | 'support-triage'
  | 'budget-breakdown'
  | 'accessibility-specs'
  | 'empathy-hero'
  | 'best-pick'
  | 'cleaning-guide'
  | 'video-showcase'
  | 'contextual-hero'
  | 'personalized-recommendation';

// ============================================
// Reasoning Types
// ============================================

export interface ReasoningResult {
  selectedBlocks: BlockSelection[];
  reasoning: ReasoningTrace;
  userJourney: UserJourneyPlan;
  confidence: number;
}

export interface ReasoningTrace {
  intentAnalysis: string;
  userNeedsAssessment: string;
  blockSelectionRationale: BlockRationale[];
  alternativesConsidered: string[];
  finalDecision: string;
}

export interface BlockRationale {
  blockType: BlockType;
  reason: string;
  contentFocus: string;
}

export interface UserJourneyPlan {
  currentStage: JourneyStage;
  nextBestAction: string;
  suggestedFollowUps: string[];
}

// ============================================
// Session Context Types
// ============================================

export interface SessionContext {
  previousQueries: QueryHistoryItem[];
  profile?: UserProfile;
}

export interface QueryHistoryItem {
  query: string;
  intent: string;
  entities?: {
    products: string[];
    features: string[];
    goals: string[];
  };
  recommendedProducts?: string[];
  blockTypes?: string[];
  journeyStage?: JourneyStage;
  confidence?: number;
  nextBestAction?: string;
}

export interface UserProfile {
  useCases?: string[];
  priceRange?: 'budget' | 'mid' | 'premium';
  productsViewed?: string[];
  concerns?: string[];
  journeyStage: JourneyStage;
}

// ============================================
// RAG Context Types
// ============================================

export interface RAGContext {
  relevantProducts: Product[];
  relevantGuides: CleaningGuide[];
  relevantFaqs: FAQ[];
  relevantVideos: Video[];
  relevantAccessories: Accessory[];
  detectedPersona?: UserPersona;
  contentSummary: {
    productCount: number;
    guideCount: number;
    faqCount: number;
    videoCount: number;
  };
}

export interface UserPersona {
  personaId: string;
  name: string;
  primaryGoals: string[];
  keyBarriers: string[];
}

// ============================================
// Model Configuration Types
// ============================================

export type ModelRole = 'reasoning' | 'content' | 'classification' | 'validation';

export type ModelProvider = 'anthropic' | 'cerebras';

export interface ModelConfig {
  provider: ModelProvider;
  model: string;
  maxTokens?: number;
  temperature?: number;
}

export interface ModelPreset {
  reasoning: ModelConfig;
  content: ModelConfig;
  classification: ModelConfig;
  validation: ModelConfig;
}

// ============================================
// SSE Event Types
// ============================================

export type SSEEvent =
  | { event: 'progress'; data: { step: string; message: string; preset?: string } }
  | { event: 'classification'; data: IntentClassification }
  | { event: 'retrieval'; data: { products: number; guides: number; faqs: number; videos: number } }
  | { event: 'reasoning'; data: { selectedBlocks: string[]; rationale: string; confidence: number } }
  | { event: 'block'; data: { index: number; type: string; html: string; sectionStyle?: string; blockId?: string } }
  | { event: 'complete'; data: GenerationCompleteData }
  | { event: 'error'; data: { message: string; code?: string } }
  // Refinement events
  | { event: 'refinement-start'; data: { affectedBlocks: string[]; message: string } }
  | { event: 'block-update'; data: { blockId: string; html: string; transition: BlockTransition } }
  | { event: 'block-remove'; data: { blockId: string; transition: 'fade' | 'collapse' } };

// Block transition types for refinement animations
export type BlockTransition = 'morph' | 'fade' | 'slide';

// ============================================
// Block State Types (for refinement)
// ============================================

export interface BlockState {
  id: string;
  type: BlockType;
  index: number;
  productSkus?: string[];      // For product blocks - tracks which products are shown
  filters?: BlockFilters;      // Applied filters for this block
  density?: BlockDensity;      // Current display density
}

export interface BlockFilters {
  priceRange?: { min: number; max: number };
  features?: string[];
  cordless?: boolean;
  category?: string;
}

export type BlockDensity = 'summary' | 'default' | 'expanded';

// ============================================
// Refinement Types
// ============================================

export type RefinementIntent =
  | 'filter'      // e.g., "only cordless", "under £400"
  | 'sort'        // e.g., "cheapest first", "best rated"
  | 'expand'      // e.g., "tell me more about X"
  | 'narrow'      // e.g., "just the top 2"
  | 'compare'     // e.g., "compare these two"
  | 'remove'      // e.g., "remove the comparison table"
  | 'clarify';    // e.g., "what does laser detection mean?"

export interface RefinementClassification {
  intent: RefinementIntent;
  confidence: number;
  filters?: BlockFilters;
  targetBlocks?: string[];    // Which blocks are affected
  parameters?: Record<string, unknown>;
}

export interface GenerationCompleteData {
  totalBlocks: number;
  duration: number;
  title?: string;
  description?: string;
  slug?: string;
  intent?: IntentClassification;
  reasoning?: {
    journeyStage: JourneyStage;
    confidence: number;
    nextBestAction: string;
    suggestedFollowUps: string[];
  };
}

// ============================================
// Environment Bindings
// ============================================

export interface Env {
  // Cloudflare Bindings
  IMAGES: R2Bucket;
  CACHE: KVNamespace;
  ANALYTICS: KVNamespace;
  VECTORIZE: VectorizeIndex;
  AI: Ai;
  DB: D1Database;

  // AI API Keys
  ANTHROPIC_API_KEY: string;
  CEREBRAS_API_KEY?: string;

  // DA Configuration
  DA_ORG: string;
  DA_REPO: string;
  DA_CLIENT_ID?: string;
  DA_CLIENT_SECRET?: string;
  DA_SERVICE_TOKEN?: string;
  DA_TOKEN?: string;

  // Configuration
  MODEL_PRESET?: string;
  DEBUG?: string;
}
