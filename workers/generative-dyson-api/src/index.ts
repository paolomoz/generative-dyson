/**
 * Generative Dyson API Worker
 * Main generation worker for AI-powered page creation
 */

import { runPipeline, createStreamWriter } from './pipeline/orchestrator';
import { classifyQueryWithAI } from './pipeline/classifier';
import { retrieveContext } from './pipeline/retriever';
import { getOrCreateSession, addRefinementToHistory } from './lib/session';
import { trackSessionStart } from './lib/tracking';
import { persistAndPublish, buildDAPageHtml, type DAEnv } from './lib/da-client';
import { classifyRefinement, generateRefinementMessage } from './pipeline/refiner';
import { predictNextQueries } from './lib/predictor';
import type { BlockState } from './types';

export interface Env extends DAEnv {
  IMAGES: R2Bucket;
  CACHE: KVNamespace;
  ANALYTICS: KVNamespace;
  VECTORIZE: VectorizeIndex;
  AI: Ai;
  DB: D1Database;
  ANTHROPIC_API_KEY: string;
  CEREBRAS_API_KEY?: string;
  MODEL_PRESET?: string;
  DEBUG?: string;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    // CORS headers
    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    };

    // Handle CORS preflight
    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders });
    }

    try {
      // Route handling
      if (path === '/api/stream' || path === '/api/stream/') {
        // SSE page generation endpoint
        return handleStream(request, env, ctx);
      }

      if (path === '/api/classify' && request.method === 'GET') {
        // Quick classification endpoint for testing
        return handleClassify(request, env);
      }

      if (path === '/api/retrieval' && request.method === 'GET') {
        // Test endpoint for classification + retrieval only
        return handleRetrieval(request, env);
      }

      if (path === '/api/persist' && request.method === 'POST') {
        // DA persistence endpoint
        return handlePersist(request, env);
      }

      if (path === '/api/refine' && request.method === 'POST') {
        // Refinement endpoint for conversational page updates
        return handleRefine(request, env, ctx);
      }

      if (path === '/api/predict' && request.method === 'GET') {
        // Prediction endpoint for pre-loading
        return handlePredict(request, env);
      }

      if (path === '/api/prerender' && request.method === 'GET') {
        // Pre-render endpoint for background loading
        return handlePrerender(request, env, ctx);
      }

      if (path.startsWith('/images/')) {
        // R2 image serving
        return handleImages(request, env, path);
      }

      if (path === '/api/index' && request.method === 'POST') {
        // Index content into Vectorize
        return handleIndex(request, env);
      }

      if (path === '/api/search' && request.method === 'GET') {
        // Search Vectorize
        return handleSearch(request, env);
      }

      if (path === '/health') {
        return new Response(JSON.stringify({ status: 'ok', worker: 'generative-dyson-api' }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      return new Response('Not Found', { status: 404, headers: corsHeaders });
    } catch (error) {
      console.error('Worker error:', error);
      return new Response(JSON.stringify({ error: 'Internal Server Error' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
  },
};

async function handleStream(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const url = new URL(request.url);
  const query = url.searchParams.get('query') || '';
  const sessionId = url.searchParams.get('sessionId') || null;
  const preset = url.searchParams.get('preset') || env.MODEL_PRESET || 'production';
  const debug = url.searchParams.get('debug') === 'true';

  console.log(`[API] Preset from URL: ${url.searchParams.get('preset')}, from env: ${env.MODEL_PRESET}, effective: ${preset}`);

  if (!query) {
    return new Response(JSON.stringify({ error: 'Query parameter required' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
    });
  }

  // Validate API keys
  if (!env.ANTHROPIC_API_KEY) {
    return new Response(JSON.stringify({ error: 'ANTHROPIC_API_KEY not configured' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
    });
  }

  // Cerebras API key is optional - fallback to Anthropic if not configured
  if (!env.CEREBRAS_API_KEY && env.DEBUG === 'true') {
    console.warn('[API] CEREBRAS_API_KEY not configured, will use Anthropic fallback');
  }

  // Get or create session for personalization
  const session = await getOrCreateSession(sessionId, env.CACHE, {
    userAgent: request.headers.get('user-agent') || undefined,
    referrer: request.headers.get('referer') || undefined,
  });

  // Track session start (fire and forget)
  if (session.metadata.totalQueries === 0) {
    trackSessionStart(session.id, {
      userAgent: request.headers.get('user-agent') || undefined,
      referrer: request.headers.get('referer') || undefined,
    }).catch(() => {});
  }

  // Create SSE stream
  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();
  const encoder = new TextEncoder();

  // Create stream writer wrapper
  const stream = createStreamWriter(writer, encoder);

  // Start generation in background
  ctx.waitUntil((async () => {
    try {
      await runPipeline(query, env, stream, { session, preset, debug });
    } catch (error) {
      console.error('Pipeline error:', error);
      await stream.write({
        event: 'error',
        data: { message: String(error) },
      });
    } finally {
      await stream.close();
    }
  })());

  return new Response(readable, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'Access-Control-Allow-Origin': '*',
      'X-Accel-Buffering': 'no',
    },
  });
}

async function handleClassify(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const query = url.searchParams.get('query') || '';

  if (!query) {
    return new Response(JSON.stringify({ error: 'Query parameter required' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
    });
  }

  const preset = url.searchParams.get('preset') || env.MODEL_PRESET;
  const classification = await classifyQueryWithAI(query, env, preset || undefined);

  return new Response(JSON.stringify(classification, null, 2), {
    headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
  });
}

/**
 * Test endpoint for classification + retrieval only (no reasoning/generation)
 * Returns classification results and all retrieved data from D1/Vectorize
 */
async function handleRetrieval(request: Request, env: Env): Promise<Response> {
  const corsHeaders = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
  };

  const url = new URL(request.url);
  const query = url.searchParams.get('query') || '';

  if (!query) {
    return new Response(JSON.stringify({ error: 'Query parameter required' }), {
      status: 400,
      headers: corsHeaders,
    });
  }

  const preset = url.searchParams.get('preset') || env.MODEL_PRESET;

  try {
    const startTime = Date.now();

    // Step 1: Classification
    const classificationStart = Date.now();
    const classification = await classifyQueryWithAI(query, env, preset || undefined);
    const classificationDuration = Date.now() - classificationStart;

    // Step 2: Retrieval (D1 + Vectorize queries run in parallel)
    const retrievalStart = Date.now();
    const context = await retrieveContext(query, classification, env);
    const retrievalDuration = Date.now() - retrievalStart;

    const totalDuration = Date.now() - startTime;

    // Return combined results
    return new Response(JSON.stringify({
      query,
      classification: {
        type: classification.type,
        category: classification.category,
        confidence: classification.confidence,
        keywords: classification.keywords,
        budget: classification.budget,
        isPetQuery: classification.isPetQuery,
        isAllergyQuery: classification.isAllergyQuery,
        isAccessibilityQuery: classification.isAccessibilityQuery,
        ragFilters: classification.ragFilters,
        modelInfo: classification.modelInfo,
      },
      retrieval: {
        products: context.products,
        guides: context.guides,
        faqs: context.faqs,
        videos: context.videos,
        accessories: context.accessories,
      },
      counts: {
        products: context.products.length,
        guides: context.guides.length,
        faqs: context.faqs.length,
        videos: context.videos.length,
        accessories: context.accessories.length,
      },
      timings: {
        classification: classificationDuration,
        retrieval: retrievalDuration,
        total: totalDuration,
      },
    }, null, 2), { headers: corsHeaders });
  } catch (error) {
    console.error('Retrieval endpoint error:', error);
    return new Response(JSON.stringify({
      error: 'Retrieval failed',
      message: String(error),
    }), { status: 500, headers: corsHeaders });
  }
}

async function handlePersist(request: Request, env: Env): Promise<Response> {
  const corsHeaders = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
  };

  try {
    const body = await request.json() as {
      title: string;
      description: string;
      slug: string;
      blocks: Array<{ html: string; sectionStyle?: string }>;
    };

    // Validate required fields
    if (!body.slug || !body.blocks || !body.title) {
      return new Response(JSON.stringify({
        success: false,
        error: 'Missing required fields: title, slug, blocks',
      }), { status: 400, headers: corsHeaders });
    }

    // Check if DA credentials are configured
    if (!env.DA_ORG || !env.DA_REPO) {
      return new Response(JSON.stringify({
        success: false,
        error: 'DA credentials not configured (DA_ORG, DA_REPO)',
      }), { status: 500, headers: corsHeaders });
    }

    // Build the HTML page
    const html = buildDAPageHtml(body.title, body.description || '', body.blocks);

    // Persist and publish to DA
    const path = `/${body.slug}`;
    const result = await persistAndPublish(path, html, env);

    if (!result.success) {
      return new Response(JSON.stringify({
        success: false,
        error: result.error,
      }), { status: 500, headers: corsHeaders });
    }

    return new Response(JSON.stringify({
      success: true,
      liveUrl: result.urls!.live,
      previewUrl: result.urls!.preview,
    }), { headers: corsHeaders });
  } catch (error) {
    console.error('Persist error:', error);
    return new Response(JSON.stringify({
      success: false,
      error: (error as Error).message,
    }), { status: 500, headers: corsHeaders });
  }
}

/**
 * Handle refinement requests for conversational page updates
 */
async function handleRefine(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const corsHeaders = {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive',
    'Access-Control-Allow-Origin': '*',
    'X-Accel-Buffering': 'no',
  };

  try {
    const body = await request.json() as {
      sessionId: string;
      query: string;
      currentBlocks: BlockState[];
      previousQuery: string;
    };

    // Validate required fields
    if (!body.query || !body.currentBlocks || !body.previousQuery) {
      return new Response(JSON.stringify({
        error: 'Missing required fields: query, currentBlocks, previousQuery',
      }), {
        status: 400,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
      });
    }

    // Get session
    const session = await getOrCreateSession(body.sessionId, env.CACHE);

    // Classify the refinement
    const classification = classifyRefinement(body.query, body.currentBlocks);
    const message = generateRefinementMessage(classification);

    // Add refinement to session history
    await addRefinementToHistory(
      session,
      body.previousQuery,
      body.query,
      classification.targetBlocks || [],
      env.CACHE
    );

    // Create SSE stream for refinement updates
    const { readable, writable } = new TransformStream();
    const writer = writable.getWriter();
    const encoder = new TextEncoder();

    // Helper to write SSE events
    const writeEvent = async (event: string, data: unknown) => {
      await writer.write(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
    };

    // Start streaming refinement updates
    ctx.waitUntil((async () => {
      try {
        // Send refinement-start event
        await writeEvent('refinement-start', {
          affectedBlocks: classification.targetBlocks || [],
          message,
        });

        // For now, return classification info
        // In a full implementation, this would generate delta updates
        await writeEvent('refinement-classification', {
          intent: classification.intent,
          confidence: classification.confidence,
          filters: classification.filters,
          targetBlocks: classification.targetBlocks,
          parameters: classification.parameters,
        });

        // Send complete event
        await writeEvent('refinement-complete', {
          message: 'Refinement processed',
          affectedBlocks: classification.targetBlocks?.length || 0,
        });
      } catch (error) {
        console.error('Refinement error:', error);
        await writeEvent('error', { message: String(error) });
      } finally {
        await writer.close();
      }
    })());

    return new Response(readable, { headers: corsHeaders });
  } catch (error) {
    console.error('Refine error:', error);
    return new Response(JSON.stringify({
      error: 'Refinement failed',
      message: String(error),
    }), {
      status: 500,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
    });
  }
}

async function handleImages(request: Request, env: Env, path: string): Promise<Response> {
  // Extract image path from URL: /images/{slug}/{id}.png
  const imagePath = path.replace('/images/', '');

  const object = await env.IMAGES.get(imagePath);

  if (!object) {
    // Return SVG placeholder for missing images
    return servePlaceholderImage(imagePath);
  }

  return new Response(object.body, {
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=31536000',
      'Access-Control-Allow-Origin': '*',
    },
  });
}

/**
 * Generate and serve SVG placeholder images (Dyson-styled)
 */
function servePlaceholderImage(path: string): Response {
  // Determine image dimensions based on the placeholder type
  let width = 800;
  let height = 600;
  let label = 'Loading...';
  let bgColor = '#f5f5f5'; // Dyson light gray
  let textColor = '#757575';

  if (path.includes('hero') || path.includes('img-0')) {
    width = 2000;
    height = 800;
    label = 'Hero Image';
    bgColor = '#000000'; // Dyson black
    textColor = '#424242';
  } else if (path.includes('lifestyle')) {
    width = 1200;
    height = 800;
    label = 'Lifestyle Image';
  } else if (path.includes('product')) {
    width = 600;
    height = 600;
    label = 'Product Image';
    bgColor = '#fafafa';
  } else if (path.includes('guide') || path.includes('cleaning')) {
    width = 800;
    height = 600;
    label = 'Guide Image';
  }

  // Generate a simple SVG placeholder with shimmer effect
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
  <defs>
    <linearGradient id="shimmer" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" style="stop-color:${bgColor}">
        <animate attributeName="offset" values="-2;1" dur="2s" repeatCount="indefinite"/>
      </stop>
      <stop offset="50%" style="stop-color:#eeeeee">
        <animate attributeName="offset" values="-1;2" dur="2s" repeatCount="indefinite"/>
      </stop>
      <stop offset="100%" style="stop-color:${bgColor}">
        <animate attributeName="offset" values="0;3" dur="2s" repeatCount="indefinite"/>
      </stop>
    </linearGradient>
  </defs>
  <rect fill="${bgColor}" width="${width}" height="${height}"/>
  <rect fill="url(#shimmer)" width="${width}" height="${height}" opacity="0.5"/>
  <text x="50%" y="50%" font-family="Jost, system-ui, sans-serif" font-size="${Math.min(width, height) / 20}" fill="${textColor}" text-anchor="middle" dominant-baseline="middle">${label}</text>
</svg>`;

  return new Response(svg, {
    headers: {
      'Content-Type': 'image/svg+xml',
      'Cache-Control': 'public, max-age=60', // Short cache for placeholders
      'Access-Control-Allow-Origin': '*',
    },
  });
}

interface IndexRecord {
  id: string;
  type: 'product' | 'support' | 'faq' | 'guide' | 'video' | 'tech' | 'chunk';
  text: string;
  metadata: Record<string, string>;
}

async function handleIndex(request: Request, env: Env): Promise<Response> {
  const corsHeaders = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
  };

  try {
    const records: IndexRecord[] = [];

    // Fetch all products from D1
    const products = await env.DB.prepare(
      'SELECT sku, name, category, series, price, description, features, feature_tags FROM products'
    ).all<{ sku: string; name: string; category: string; series: string; price: number; description: string; features: string; feature_tags: string }>();

    for (const p of products.results || []) {
      const text = [
        `Product: ${p.name}`,
        `Category: ${p.category}`,
        `Series: ${p.series}`,
        `Price: ${p.price}`,
        p.description,
        p.features ? `Features: ${JSON.parse(p.features).join(', ')}` : '',
        p.feature_tags ? `Tags: ${p.feature_tags}` : '',
      ].filter(Boolean).join('. ');

      // Vectorize IDs max 64 bytes - use hash for long SKUs
      const shortId = `p:${p.sku.substring(0, 50)}`;

      records.push({
        id: shortId,
        type: 'product',
        text,
        metadata: {
          type: 'product',
          sku: p.sku,
          name: p.name,
          category: p.category || '',
          series: p.series || '',
          price: String(p.price || 0),
        },
      });
    }

    // Fetch all cleaning guides from D1
    const guides = await env.DB.prepare(
      'SELECT id, title, surface_type, difficulty, products_recommended FROM cleaning_guides'
    ).all<{ id: number; title: string; surface_type: string; difficulty: string; products_recommended: string }>();

    for (const g of guides.results || []) {
      const text = [
        `Guide: ${g.title}`,
        `Surface: ${g.surface_type}`,
        `Difficulty: ${g.difficulty}`,
      ].filter(Boolean).join('. ');

      const shortId = `g:${g.id}`;

      records.push({
        id: shortId,
        type: 'guide',
        text,
        metadata: {
          type: 'guide',
          id: String(g.id),
          title: g.title,
          surface_type: g.surface_type || '',
          difficulty: g.difficulty || '',
        },
      });
    }

    // Fetch all FAQs from D1
    const faqs = await env.DB.prepare(
      'SELECT id, question, answer, category, topic_tags FROM faqs'
    ).all<{ id: number; question: string; answer: string; category: string; topic_tags: string }>();

    for (const f of faqs.results || []) {
      const text = [
        `FAQ: ${f.question}`,
        f.answer,
        f.topic_tags ? `Topics: ${f.topic_tags}` : '',
      ].filter(Boolean).join('. ');

      const shortId = `f:${f.id}`;

      records.push({
        id: shortId,
        type: 'faq',
        text,
        metadata: {
          type: 'faq',
          id: String(f.id),
          question: f.question,
          category: f.category || '',
        },
      });
    }

    // Fetch support articles from D1
    const support = await env.DB.prepare(
      'SELECT id, title, category, subcategory, description, solution, symptoms, inferred_product_line, url FROM support_articles'
    ).all<{ id: number; title: string; category: string; subcategory: string; description: string; solution: string; symptoms: string; inferred_product_line: string; url: string }>();

    for (const s of support.results || []) {
      const text = [
        `Support: ${s.title}`,
        s.category ? `Category: ${s.category}` : '',
        s.subcategory ? `Subcategory: ${s.subcategory}` : '',
        s.description,
        s.symptoms ? `Symptoms: ${s.symptoms}` : '',
        s.solution?.substring(0, 500), // Truncate solution for embedding
      ].filter(Boolean).join('. ');

      const shortId = `s:${s.id}`;

      records.push({
        id: shortId,
        type: 'support',
        text,
        metadata: {
          type: 'support',
          id: String(s.id),
          title: s.title || '',
          category: s.category || '',
          subcategory: s.subcategory || '',
          productLine: s.inferred_product_line || '',
          url: s.url || '',
        },
      });
    }

    // Fetch RAG chunks from D1
    const chunks = await env.DB.prepare(
      'SELECT id, content, chunk_type, source_type, source_id, source_url, metadata FROM rag_chunks'
    ).all<{ id: string; content: string; chunk_type: string; source_type: string; source_id: string; source_url: string; metadata: string }>();

    for (const c of chunks.results || []) {
      // Use content directly for embedding - it's already chunked
      const text = c.content?.substring(0, 500) || ''; // Truncate for embedding

      // RAG chunk IDs are UUIDs, shorten for Vectorize
      const shortId = `r:${c.id.substring(0, 50)}`;

      let parsedMetadata: Record<string, string> = {};
      try {
        parsedMetadata = c.metadata ? JSON.parse(c.metadata) : {};
      } catch {
        // Ignore parse errors
      }

      records.push({
        id: shortId,
        type: 'tech' as const, // Use 'tech' for rag chunks
        text,
        metadata: {
          type: 'tech',
          chunkId: c.id,
          chunkType: c.chunk_type || '',
          sourceType: c.source_type || '',
          sourceId: c.source_id || '',
          sourceUrl: c.source_url || '',
          name: parsedMetadata.name || '',
          title: parsedMetadata.title || '',
          category: parsedMetadata.category || '',
        },
      });
    }

    // Generate embeddings in batches (Workers AI limit is 100 per call)
    const BATCH_SIZE = 100;
    let indexed = 0;

    for (let i = 0; i < records.length; i += BATCH_SIZE) {
      const batch = records.slice(i, i + BATCH_SIZE);
      const texts = batch.map(r => r.text);

      // Generate embeddings using Workers AI
      const embeddings = await env.AI.run('@cf/baai/bge-base-en-v1.5', {
        text: texts,
      }) as { data: number[][] };

      // Prepare vectors for Vectorize
      const vectors = batch.map((record, idx) => ({
        id: record.id,
        values: embeddings.data[idx],
        metadata: record.metadata,
      }));

      // Insert into Vectorize
      await env.VECTORIZE.upsert(vectors);
      indexed += batch.length;
    }

    return new Response(JSON.stringify({
      success: true,
      indexed,
      products: products.results?.length || 0,
      guides: guides.results?.length || 0,
      faqs: faqs.results?.length || 0,
      support: support.results?.length || 0,
      chunks: chunks.results?.length || 0,
    }), { headers: corsHeaders });

  } catch (error) {
    console.error('Index error:', error);
    return new Response(JSON.stringify({
      error: 'Indexing failed',
      message: String(error),
    }), { status: 500, headers: corsHeaders });
  }
}

async function handleSearch(request: Request, env: Env): Promise<Response> {
  const corsHeaders = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
  };

  const url = new URL(request.url);
  const query = url.searchParams.get('query') || '';
  const limit = parseInt(url.searchParams.get('limit') || '10');
  const type = url.searchParams.get('type') || ''; // filter by product/guide/faq

  if (!query) {
    return new Response(JSON.stringify({ error: 'Query parameter required' }), {
      status: 400,
      headers: corsHeaders,
    });
  }

  try {
    // Generate embedding for query
    const queryEmbedding = await env.AI.run('@cf/baai/bge-base-en-v1.5', {
      text: [query],
    }) as { data: number[][] };

    // Search Vectorize
    const results = await env.VECTORIZE.query(queryEmbedding.data[0], {
      topK: limit,
      returnMetadata: 'all',
    });

    // Filter by type if specified (p: for product, g: for guide, f: for faq)
    let matches = results.matches || [];
    if (type === 'product') {
      matches = matches.filter(m => m.id.startsWith('p:'));
    } else if (type === 'guide') {
      matches = matches.filter(m => m.id.startsWith('g:'));
    } else if (type === 'faq') {
      matches = matches.filter(m => m.id.startsWith('f:'));
    }

    return new Response(JSON.stringify({
      query,
      results: matches.map(m => ({
        id: m.id,
        score: m.score,
        metadata: m.metadata,
      })),
    }), { headers: corsHeaders });

  } catch (error) {
    console.error('Search error:', error);
    return new Response(JSON.stringify({
      error: 'Search failed',
      message: String(error),
    }), { status: 500, headers: corsHeaders });
  }
}

/**
 * Handle prediction requests for pre-loading
 */
async function handlePredict(request: Request, env: Env): Promise<Response> {
  const corsHeaders = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
  };

  const url = new URL(request.url);
  const sessionId = url.searchParams.get('sessionId');

  if (!sessionId) {
    return new Response(JSON.stringify({
      predictions: [],
      message: 'No session ID provided',
    }), { headers: corsHeaders });
  }

  try {
    // Get session
    const session = await getOrCreateSession(sessionId, env.CACHE);

    // Generate predictions
    const predictions = predictNextQueries(session, session.currentPage);

    return new Response(JSON.stringify({
      predictions: predictions.map(p => ({
        query: p.query,
        confidence: p.confidence,
        trigger: p.trigger,
      })),
      sessionId: session.id,
    }), { headers: corsHeaders });
  } catch (error) {
    console.error('Predict error:', error);
    return new Response(JSON.stringify({
      error: 'Prediction failed',
      message: String(error),
    }), { status: 500, headers: corsHeaders });
  }
}

/**
 * Handle pre-render requests for background loading
 */
async function handlePrerender(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const corsHeaders = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
  };

  const url = new URL(request.url);
  const query = url.searchParams.get('query');
  const sessionId = url.searchParams.get('sessionId');

  if (!query) {
    return new Response(JSON.stringify({
      error: 'Query parameter required',
    }), { status: 400, headers: corsHeaders });
  }

  try {
    // Check cache first
    const cacheKey = `prerender:${query.toLowerCase().trim()}`;
    const cached = await env.CACHE.get(cacheKey, 'json') as { blocks: unknown[]; generatedAt: string } | null;

    if (cached) {
      return new Response(JSON.stringify({
        query,
        blocks: cached.blocks,
        generatedAt: cached.generatedAt,
        fromCache: true,
      }), { headers: corsHeaders });
    }

    // Get session for personalization
    const session = sessionId ? await getOrCreateSession(sessionId, env.CACHE) : null;

    // Quick classification only (no full generation for prerender)
    const preset = env.MODEL_PRESET || 'production';
    const classification = await classifyQueryWithAI(query, env, preset);

    // Return classification info for client-side caching decisions
    return new Response(JSON.stringify({
      query,
      classification: {
        intentType: classification.type,
        category: classification.category,
        keywords: classification.keywords,
      },
      prerendered: false,
      message: 'Classification complete. Full prerendering available on demand.',
    }), { headers: corsHeaders });
  } catch (error) {
    console.error('Prerender error:', error);
    return new Response(JSON.stringify({
      error: 'Prerender failed',
      message: String(error),
    }), { status: 500, headers: corsHeaders });
  }
}
