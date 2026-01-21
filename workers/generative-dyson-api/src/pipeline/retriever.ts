/**
 * RAG Retriever for Dyson
 * Retrieves relevant content from D1 database and Vectorize index
 */

import type { ClassificationResult, ProductCategory } from './classifier';

export interface RetrievalEnv {
  DB: D1Database;
  VECTORIZE: VectorizeIndex;
  AI: Ai;
}

export interface RetrievalOptions {
  userProfile?: UserProfile;
}

export interface UserProfile {
  preferredCategory?: ProductCategory;
  priceRange?: { min: number; max: number };
  previousProducts?: string[];
}

export interface Product {
  sku: string;
  name: string;
  category: string;
  subcategory?: string;
  series?: string;
  price: number;
  description: string;
  features: string[];
  featureTags: string;
  specs: Record<string, unknown>;
  images: ProductImage[];
  url?: string;
}

export interface ProductImage {
  url: string;
  type: 'hero' | 'gallery' | 'lifestyle' | 'detail' | 'card';
  altText?: string;
}

export interface CleaningGuide {
  id: number;
  title: string;
  surfaceType: string;
  difficulty: string;
  timeMinutes: number;
  productsRecommended: string[];
  steps: GuideStep[];
  tips: string;
}

export interface GuideStep {
  step: number;
  instruction: string;
  tip?: string;
}

export interface FAQ {
  id: number;
  question: string;
  answer: string;
  category: string;
  topicTags: string;
  productsRelated: string[];
  useCases?: string[];  // Use-case tags for personalized matching
}

export interface Video {
  id: string;
  title: string;
  description: string;
  thumbnailUrl: string;
  durationSeconds: number;
  categories: string[];
  productsMentioned: string[];
}

export interface Accessory {
  sku: string;
  name: string;
  category: string;
  price: number;
  compatibleProducts: string[];
  replacementCycleMonths?: number;
  imageUrl?: string;
}

export interface RetrievalContext {
  products: Product[];
  guides: CleaningGuide[];
  faqs: FAQ[];
  videos: Video[];
  accessories: Accessory[];
}

/**
 * Retrieve relevant content based on query classification
 */
export async function retrieveContext(
  query: string,
  classification: ClassificationResult,
  env: RetrievalEnv,
  options: RetrievalOptions = {}
): Promise<RetrievalContext> {
  const context: RetrievalContext = {
    products: [],
    guides: [],
    faqs: [],
    videos: [],
    accessories: [],
  };

  // Run retrievals in parallel based on RAG filters
  const { collections } = classification.ragFilters;
  const promises: Promise<void>[] = [];

  if (collections.includes('products')) {
    promises.push(
      retrieveProducts(query, classification, env, options).then(
        products => { context.products = products; }
      )
    );
  }

  if (collections.includes('guides')) {
    promises.push(
      retrieveGuides(query, classification, env).then(
        guides => { context.guides = guides; }
      )
    );
  }

  if (collections.includes('faqs')) {
    promises.push(
      retrieveFAQs(query, classification, env).then(
        faqs => { context.faqs = faqs; }
      )
    );
  }

  if (collections.includes('videos')) {
    promises.push(
      retrieveVideos(query, classification, env).then(
        videos => { context.videos = videos; }
      )
    );
  }

  if (collections.includes('accessories')) {
    promises.push(
      retrieveAccessories(query, classification, env).then(
        accessories => { context.accessories = accessories; }
      )
    );
  }

  await Promise.all(promises);

  return context;
}

/**
 * Extract product series from query keywords
 * Matches: V15, V12, V11, V10, V8, Gen5, Supersonic, Airwrap, etc.
 */
function extractProductSeries(keywords: string[]): string[] {
  const seriesPatterns = [
    /^v(\d+)$/i,          // V15, V12, etc.
    /^gen(\d+)$/i,        // Gen5
    /^supersonic$/i,
    /^airwrap$/i,
    /^corrale$/i,
    /^airstrait$/i,
    /^purifier$/i,
    /^hot\+?cool$/i,
    /^lightcycle$/i,
    /^360$/i,
    /^outsize$/i,
    /^omni-glide$/i,
  ];

  const matches: string[] = [];
  for (const keyword of keywords) {
    const normalized = keyword.toLowerCase().replace(/-/g, '');
    for (const pattern of seriesPatterns) {
      if (pattern.test(normalized)) {
        // Normalize series name for DB matching
        if (/^v\d+$/i.test(normalized)) {
          matches.push(normalized.toUpperCase()); // V15, V12
        } else if (/^gen\d+$/i.test(normalized)) {
          matches.push('Gen5'); // Normalize gen5 variants
        } else {
          matches.push(keyword.charAt(0).toUpperCase() + keyword.slice(1).toLowerCase());
        }
        break;
      }
    }
  }
  return matches;
}

/**
 * Check if query is looking for robot vacuums
 */
function isRobotVacuumQuery(query: string, keywords: string[]): boolean {
  const robotTerms = ['robot', 'robotic', 'autonomous', 'self-cleaning', '360', 'vis nav', 'spot', 'scrub'];
  const queryLower = query.toLowerCase();

  // Check if query contains robot-related terms
  for (const term of robotTerms) {
    if (queryLower.includes(term)) {
      return true;
    }
  }

  // Check keywords
  for (const keyword of keywords) {
    const keywordLower = keyword.toLowerCase();
    for (const term of robotTerms) {
      if (keywordLower.includes(term)) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Retrieve products matching query and classification
 */
async function retrieveProducts(
  query: string,
  classification: ClassificationResult,
  env: RetrievalEnv,
  options: RetrievalOptions
): Promise<Product[]> {
  const { category, budget, isPetQuery, isAllergyQuery, isAccessibilityQuery, keywords } = classification;

  // Extract specific product series from keywords
  const seriesMatches = extractProductSeries(keywords);

  // Check if this is a robot vacuum query
  const isRobotQuery = isRobotVacuumQuery(query, keywords);

  // Build SQL query with filters
  // product_image is stored directly on the products table (first carousel image)
  let sql = `
    SELECT p.*
    FROM products p
    WHERE 1=1
  `;
  const params: (string | number)[] = [];

  // If robot vacuum query, prioritize robot products
  if (isRobotQuery) {
    sql += ` AND (p.category LIKE '%robot%' OR p.name LIKE '%robot%' OR p.name LIKE '%360%' OR p.name LIKE '%Spot%')`;
  } else if (seriesMatches.length > 0) {
    // If specific product series mentioned, prioritize those
    const seriesPlaceholders = seriesMatches.map(() => '?').join(',');
    sql += ` AND (p.series IN (${seriesPlaceholders}) OR p.name LIKE ? OR p.name LIKE ?)`;
    params.push(...seriesMatches);
    // Also match in product name (e.g., "Dyson V15 Detect")
    params.push(`%${seriesMatches[0]}%`);
    params.push(`%${seriesMatches.join('%')}%`);
  } else if (category !== 'general') {
    // Filter by category only if no specific series
    sql += ` AND p.category = ?`;
    params.push(category);
  }

  // Filter by budget if specified
  if (budget) {
    sql += ` AND p.price <= ?`;
    params.push(budget);
  }

  // Filter by feature tags for special queries
  if (isPetQuery) {
    sql += ` AND p.feature_tags LIKE '%pet%'`;
  }

  if (isAllergyQuery) {
    sql += ` AND (p.feature_tags LIKE '%hepa%' OR p.feature_tags LIKE '%allergy%')`;
  }

  if (isAccessibilityQuery) {
    sql += ` AND (p.feature_tags LIKE '%lightweight%' OR p.feature_tags LIKE '%ergonomic%')`;
  }

  // Order by relevance: series matches first, then by price
  if (seriesMatches.length > 0) {
    sql += ` ORDER BY CASE WHEN p.series IN (${seriesMatches.map(() => '?').join(',')}) THEN 0 ELSE 1 END, p.price DESC LIMIT 10`;
    params.push(...seriesMatches);
  } else {
    sql += ` ORDER BY p.price DESC LIMIT 10`;
  }

  try {
    const result = await env.DB.prepare(sql).bind(...params).all<Record<string, unknown>>();

    const products = (result.results || []).map(row => ({
      sku: row.sku as string,
      name: row.name as string,
      category: row.category as string,
      subcategory: row.subcategory as string | undefined,
      series: row.series as string | undefined,
      price: row.price as number,
      description: row.description as string,
      features: row.features ? JSON.parse(row.features as string) : [],
      featureTags: row.feature_tags as string || '',
      specs: row.specs ? JSON.parse(row.specs as string) : {},
      images: row.product_image ? [{
        url: row.product_image as string,
        type: 'gallery' as const,
        altText: row.name as string,
      }] : [],
      url: row.url as string | undefined,
    }));

    return products;
  } catch (error) {
    console.error('Product retrieval error:', error);
    return [];
  }
}

/**
 * Retrieve cleaning guides
 */
async function retrieveGuides(
  query: string,
  classification: ClassificationResult,
  env: RetrievalEnv
): Promise<CleaningGuide[]> {
  try {
    // Use vector search for guides
    const queryEmbedding = await env.AI.run('@cf/baai/bge-base-en-v1.5', {
      text: [query],
    }) as { data: number[][] };

    const results = await env.VECTORIZE.query(queryEmbedding.data[0], {
      topK: 5,
      filter: { type: { $eq: 'guide' } },
      returnMetadata: 'all',
    });

    if (!results.matches?.length) return [];

    // Fetch full guide data from D1
    const guideIds = results.matches.map(m => m.metadata?.id).filter(Boolean);
    if (!guideIds.length) return [];

    const placeholders = guideIds.map(() => '?').join(',');
    const guides = await env.DB.prepare(
      `SELECT * FROM cleaning_guides WHERE id IN (${placeholders})`
    ).bind(...guideIds).all<Record<string, unknown>>();

    return (guides.results || []).map(row => ({
      id: row.id as number,
      title: row.title as string,
      surfaceType: row.surface_type as string,
      difficulty: row.difficulty as string,
      timeMinutes: row.time_minutes as number,
      productsRecommended: row.products_recommended ? JSON.parse(row.products_recommended as string) : [],
      steps: row.steps ? JSON.parse(row.steps as string) : [],
      tips: row.tips as string || '',
    }));
  } catch (error) {
    console.error('Guide retrieval error:', error);
    return [];
  }
}

/**
 * Retrieve FAQs with use-case based re-ranking
 * Fetches more candidates than needed, then re-ranks by use-case match
 */
async function retrieveFAQs(
  query: string,
  classification: ClassificationResult,
  env: RetrievalEnv
): Promise<FAQ[]> {
  try {
    const queryEmbedding = await env.AI.run('@cf/baai/bge-base-en-v1.5', {
      text: [query],
    }) as { data: number[][] };

    // Fetch more candidates for re-ranking (15 instead of 5)
    const results = await env.VECTORIZE.query(queryEmbedding.data[0], {
      topK: 15,
      filter: { type: { $eq: 'faq' } },
      returnMetadata: 'all',
    });

    if (!results.matches?.length) return [];

    // Re-rank by use-case match if we have detected use-cases
    const detectedUseCases = classification.detectedUseCases || [];
    let rankedMatches = results.matches;

    if (detectedUseCases.length > 0) {
      // Boost scores based on use-case tag matches
      rankedMatches = results.matches.map(match => {
        // Use-cases are stored as comma-separated string in metadata
        const faqUseCasesRaw = (match.metadata?.useCases as string) || '';
        const faqUseCases = faqUseCasesRaw.split(',').map(s => s.trim()).filter(Boolean);

        // Count matching use-cases
        const matchCount = faqUseCases.filter(uc => detectedUseCases.includes(uc)).length;

        // Boost score by 0.1 per matching use-case
        const boostedScore = match.score + (matchCount * 0.1);

        return {
          ...match,
          score: boostedScore,
          _useCaseMatches: matchCount, // Track for debugging/logging
        };
      }).sort((a, b) => b.score - a.score);

      // Log re-ranking effect for debugging
      const boostedCount = rankedMatches.filter(m => ((m as { _useCaseMatches?: number })._useCaseMatches ?? 0) > 0).length;
      if (boostedCount > 0) {
        console.log(`[Retriever] FAQ re-ranking: ${boostedCount} FAQs boosted for use-cases: ${detectedUseCases.join(', ')}`);
      }
    }

    // Take top 5 after re-ranking
    const topMatches = rankedMatches.slice(0, 5);
    const faqIds = topMatches.map(m => m.metadata?.id).filter(Boolean);
    if (!faqIds.length) return [];

    const placeholders = faqIds.map(() => '?').join(',');
    const faqs = await env.DB.prepare(
      `SELECT * FROM faqs WHERE id IN (${placeholders})`
    ).bind(...faqIds).all<Record<string, unknown>>();

    // Create a map for ordering results by score
    const idToMatch = new Map(topMatches.map(m => [m.metadata?.id, m]));

    // Map and sort by boosted score
    const mappedFaqs = (faqs.results || []).map(row => {
      const useCasesRaw = row.use_cases as string || '';
      return {
        id: row.id as number,
        question: row.question as string,
        answer: row.answer as string,
        category: row.category as string || '',
        topicTags: row.topic_tags as string || '',
        productsRelated: row.products_related ? JSON.parse(row.products_related as string) : [],
        useCases: useCasesRaw.split(',').map(s => s.trim()).filter(Boolean),
      };
    });

    // Sort by the boosted score order
    return mappedFaqs.sort((a, b) => {
      const scoreA = idToMatch.get(a.id)?.score || 0;
      const scoreB = idToMatch.get(b.id)?.score || 0;
      return scoreB - scoreA;
    });
  } catch (error) {
    console.error('FAQ retrieval error:', error);
    return [];
  }
}

/**
 * Retrieve videos
 */
async function retrieveVideos(
  query: string,
  classification: ClassificationResult,
  env: RetrievalEnv
): Promise<Video[]> {
  try {
    const queryEmbedding = await env.AI.run('@cf/baai/bge-base-en-v1.5', {
      text: [query],
    }) as { data: number[][] };

    const results = await env.VECTORIZE.query(queryEmbedding.data[0], {
      topK: 3,
      filter: { type: { $eq: 'video' } },
      returnMetadata: 'all',
    });

    if (!results.matches?.length) return [];

    const videoIds = results.matches.map(m => m.metadata?.id).filter(Boolean);
    if (!videoIds.length) return [];

    const placeholders = videoIds.map(() => '?').join(',');
    const videos = await env.DB.prepare(
      `SELECT * FROM videos WHERE id IN (${placeholders})`
    ).bind(...videoIds).all<Record<string, unknown>>();

    return (videos.results || []).map(row => ({
      id: row.id as string,
      title: row.title as string,
      description: row.description as string || '',
      thumbnailUrl: row.thumbnail_url as string || '',
      durationSeconds: row.duration_seconds as number,
      categories: row.categories ? JSON.parse(row.categories as string) : [],
      productsMentioned: row.products_mentioned ? JSON.parse(row.products_mentioned as string) : [],
    }));
  } catch (error) {
    console.error('Video retrieval error:', error);
    return [];
  }
}

/**
 * Retrieve accessories
 */
async function retrieveAccessories(
  query: string,
  classification: ClassificationResult,
  env: RetrievalEnv
): Promise<Accessory[]> {
  try {
    const result = await env.DB.prepare(`
      SELECT * FROM accessories
      WHERE name LIKE ? OR category LIKE ?
      LIMIT 10
    `).bind(`%${query}%`, `%${query}%`).all<Record<string, unknown>>();

    return (result.results || []).map(row => ({
      sku: row.sku as string,
      name: row.name as string,
      category: row.category as string || '',
      price: row.price as number,
      compatibleProducts: row.compatible_products ? JSON.parse(row.compatible_products as string) : [],
      replacementCycleMonths: row.replacement_cycle_months as number | undefined,
      imageUrl: row.image_url as string | undefined,
    }));
  } catch (error) {
    console.error('Accessory retrieval error:', error);
    return [];
  }
}
