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
  | 'quick-answer'
  | 'support-triage'
  | 'budget-breakdown'
  | 'accessibility-specs'
  | 'empathy-hero'
  | 'best-pick'
  | 'cleaning-guide'
  | 'video-showcase';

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

export type ModelProvider = 'anthropic' | 'cerebras' | 'google';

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
  | { event: 'generation-start'; data: { query: string; estimatedBlocks: number } }
  | { event: 'classification'; data: IntentClassification }
  | { event: 'retrieval'; data: { products: number; guides: number; faqs: number; videos: number } }
  | { event: 'reasoning-start'; data: { model: string; preset?: string } }
  | { event: 'reasoning-step'; data: { stage: string; title: string; content: string } }
  | { event: 'reasoning-complete'; data: { confidence: number; duration: number } }
  | { event: 'block-start'; data: { blockType: BlockType; index: number } }
  | { event: 'block-content'; data: { html: string; sectionStyle?: string } }
  | { event: 'image-ready'; data: { imageId: string; url: string } }
  | { event: 'images-complete'; data: { generated: number } }
  | { event: 'generation-complete'; data: GenerationCompleteData }
  | { event: 'error'; data: { message: string; code?: string } };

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
  GOOGLE_AI_API_KEY: string;
  GOOGLE_SERVICE_ACCOUNT_JSON?: string;
  OPENAI_API_KEY?: string;
  VERTEX_PROJECT_ID?: string;
  VERTEX_LOCATION?: string;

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
