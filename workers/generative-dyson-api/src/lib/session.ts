/**
 * Session Management for Dyson
 * Handles user sessions for personalization
 */

import type { ProductCategory } from '../pipeline/classifier';

export interface Session {
  id: string;
  createdAt: string;
  lastActiveAt: string;
  metadata: SessionMetadata;
  profile: UserProfile;
  journeyStage: JourneyStage;
  // Page state for refinement
  currentPage?: PageState;
  refinementHistory?: RefinementHistoryItem[];
}

export interface PageState {
  query: string;
  blocks: BlockStateItem[];
  generatedAt: string;
}

export interface BlockStateItem {
  id: string;
  type: string;
  index: number;
  productSkus?: string[];
  filters?: Record<string, unknown>;
}

export interface RefinementHistoryItem {
  originalQuery: string;
  refinement: string;
  affectedBlocks: string[];
  timestamp: string;
}

export interface SessionMetadata {
  userAgent?: string;
  referrer?: string;
  totalQueries: number;
  lastQuery?: string;
}

export interface UserProfile {
  preferredCategory?: ProductCategory;
  priceRange?: { min: number; max: number };
  previousProducts?: string[];
  interests?: string[];
}

export type JourneyStage = 'exploring' | 'comparing' | 'deciding' | 'purchasing' | 'supporting';

interface SessionOptions {
  userAgent?: string;
  referrer?: string;
}

/**
 * Get or create a session
 */
export async function getOrCreateSession(
  sessionId: string | null,
  cache: KVNamespace,
  options: SessionOptions = {}
): Promise<Session> {
  if (sessionId) {
    // Try to get existing session
    const existing = await cache.get(`session:${sessionId}`, 'json') as Session | null;
    if (existing) {
      // Update last active
      existing.lastActiveAt = new Date().toISOString();
      await cache.put(`session:${sessionId}`, JSON.stringify(existing), {
        expirationTtl: 86400 * 7, // 7 days
      });
      return existing;
    }
  }

  // Create new session
  const newSession: Session = {
    id: generateSessionId(),
    createdAt: new Date().toISOString(),
    lastActiveAt: new Date().toISOString(),
    metadata: {
      userAgent: options.userAgent,
      referrer: options.referrer,
      totalQueries: 0,
    },
    profile: {},
    journeyStage: 'exploring',
  };

  await cache.put(`session:${newSession.id}`, JSON.stringify(newSession), {
    expirationTtl: 86400 * 7,
  });

  return newSession;
}

/**
 * Update session with query information
 */
export async function addQueryToSession(
  session: Session,
  query: string,
  classification: { type: string; category: ProductCategory },
  cache: KVNamespace
): Promise<Session> {
  session.metadata.totalQueries++;
  session.metadata.lastQuery = query;
  session.lastActiveAt = new Date().toISOString();

  // Update profile based on query
  if (classification.category !== 'general') {
    session.profile.preferredCategory = classification.category;
  }

  // Update journey stage based on query type
  switch (classification.type) {
    case 'comparison':
      session.journeyStage = 'comparing';
      break;
    case 'product':
      if (session.journeyStage === 'comparing') {
        session.journeyStage = 'deciding';
      }
      break;
    case 'support':
      session.journeyStage = 'supporting';
      break;
  }

  await cache.put(`session:${session.id}`, JSON.stringify(session), {
    expirationTtl: 86400 * 7,
  });

  return session;
}

/**
 * Build context string from session for personalization
 */
export function buildSessionContext(session: Session): string {
  const parts: string[] = [];

  if (session.metadata.totalQueries > 0) {
    parts.push(`This user has made ${session.metadata.totalQueries} previous queries.`);
  }

  if (session.profile.preferredCategory) {
    parts.push(`They seem interested in ${session.profile.preferredCategory} products.`);
  }

  if (session.journeyStage !== 'exploring') {
    const stageDescriptions: Record<JourneyStage, string> = {
      exploring: 'exploring options',
      comparing: 'comparing specific products',
      deciding: 'ready to make a decision',
      purchasing: 'in the purchasing process',
      supporting: 'looking for support',
    };
    parts.push(`They appear to be ${stageDescriptions[session.journeyStage]}.`);
  }

  if (session.profile.priceRange) {
    parts.push(`Their budget range is £${session.profile.priceRange.min}-£${session.profile.priceRange.max}.`);
  }

  return parts.length > 0 ? `USER CONTEXT:\n${parts.join('\n')}` : '';
}

/**
 * Generate a unique session ID
 */
function generateSessionId(): string {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).substring(2, 10);
  return `${timestamp}-${random}`;
}

/**
 * Update session with current page state (for refinement)
 */
export async function updatePageState(
  session: Session,
  query: string,
  blocks: BlockStateItem[],
  cache: KVNamespace
): Promise<Session> {
  session.currentPage = {
    query,
    blocks,
    generatedAt: new Date().toISOString(),
  };
  session.lastActiveAt = new Date().toISOString();

  await cache.put(`session:${session.id}`, JSON.stringify(session), {
    expirationTtl: 86400 * 7,
  });

  return session;
}

/**
 * Add a refinement to session history
 */
export async function addRefinementToHistory(
  session: Session,
  originalQuery: string,
  refinement: string,
  affectedBlocks: string[],
  cache: KVNamespace
): Promise<Session> {
  if (!session.refinementHistory) {
    session.refinementHistory = [];
  }

  session.refinementHistory.push({
    originalQuery,
    refinement,
    affectedBlocks,
    timestamp: new Date().toISOString(),
  });

  // Keep only last 10 refinements
  if (session.refinementHistory.length > 10) {
    session.refinementHistory = session.refinementHistory.slice(-10);
  }

  session.lastActiveAt = new Date().toISOString();

  await cache.put(`session:${session.id}`, JSON.stringify(session), {
    expirationTtl: 86400 * 7,
  });

  return session;
}

/**
 * Generate a unique block ID
 */
export function generateBlockId(type: string, index: number): string {
  const timestamp = Date.now().toString(36).slice(-4);
  const random = Math.random().toString(36).substring(2, 6);
  return `block-${type}-${index}-${timestamp}${random}`;
}
