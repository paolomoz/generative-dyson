/**
 * Generative Dyson Analytics Worker
 * Handles event tracking and multi-agent analysis for self-improvement
 */

import { trackEvent, type TrackingEvent } from './handlers/track';
import { getAnalyticsSummary, type AnalyticsSummary } from './handlers/summary';
import { analyzePages, analyzeSinglePage, type AnalysisResult } from './handlers/analyze';

export interface Env {
  ANALYTICS: KVNamespace;
  CACHE: KVNamespace;
  DB: D1Database;
  AI: Ai;
  ANTHROPIC_API_KEY: string;
  GOOGLE_AI_API_KEY: string;
  OPENAI_API_KEY: string;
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
      // Route: POST /api/track - Event tracking
      if (path === '/api/track' && request.method === 'POST') {
        return handleTrack(request, env, ctx);
      }

      // Route: GET /api/analytics/summary - 30-day summary
      if (path === '/api/analytics/summary' && request.method === 'GET') {
        return handleSummary(request, env);
      }

      // Route: POST /api/analytics/analyze - Batch analysis
      if (path === '/api/analytics/analyze' && request.method === 'POST') {
        return handleBatchAnalyze(request, env);
      }

      // Route: POST /api/analytics/analyze-page - Single page analysis
      if (path === '/api/analytics/analyze-page' && request.method === 'POST') {
        return handleSingleAnalyze(request, env);
      }

      // Route: GET /api/analytics/prompts - Get improvement prompts
      if (path === '/api/analytics/prompts' && request.method === 'GET') {
        return handleGetPrompts(request, env);
      }

      // Health check
      if (path === '/health') {
        return new Response(JSON.stringify({
          status: 'ok',
          worker: 'generative-dyson-analytics',
        }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      return new Response('Not Found', { status: 404, headers: corsHeaders });
    } catch (error) {
      console.error('Analytics worker error:', error);
      return new Response(JSON.stringify({ error: 'Internal Server Error' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
  },

  // Scheduled handler for daily analysis
  async scheduled(event: ScheduledEvent, env: Env, ctx: ExecutionContext): Promise<void> {
    console.log('Running scheduled analytics analysis...');
    // Run batch analysis on recent pages
    try {
      // Get pages from the last 24 hours
      const result = await analyzePages(env, { limit: 50, hours: 24 });
      console.log(`Analyzed ${result.pagesAnalyzed} pages`);
    } catch (error) {
      console.error('Scheduled analysis error:', error);
    }
  },
};

/**
 * Handle event tracking
 */
async function handleTrack(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const corsHeaders = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
  };

  try {
    const event = await request.json() as TrackingEvent;

    // Fire and forget tracking (don't block response)
    ctx.waitUntil(trackEvent(event, env));

    return new Response(JSON.stringify({ success: true }), { headers: corsHeaders });
  } catch (error) {
    return new Response(JSON.stringify({ error: 'Invalid event data' }), {
      status: 400,
      headers: corsHeaders,
    });
  }
}

/**
 * Handle analytics summary request
 */
async function handleSummary(request: Request, env: Env): Promise<Response> {
  const corsHeaders = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
  };

  const url = new URL(request.url);
  const days = parseInt(url.searchParams.get('days') || '30');

  const summary = await getAnalyticsSummary(env, days);

  return new Response(JSON.stringify(summary), { headers: corsHeaders });
}

/**
 * Handle batch analysis request
 */
async function handleBatchAnalyze(request: Request, env: Env): Promise<Response> {
  const corsHeaders = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
  };

  const body = await request.json() as { limit?: number; hours?: number };
  const result = await analyzePages(env, {
    limit: body.limit || 10,
    hours: body.hours || 24,
  });

  return new Response(JSON.stringify(result), { headers: corsHeaders });
}

/**
 * Handle single page analysis request
 */
async function handleSingleAnalyze(request: Request, env: Env): Promise<Response> {
  const corsHeaders = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
  };

  const body = await request.json() as { slug: string; pageHtml?: string };

  if (!body.slug) {
    return new Response(JSON.stringify({ error: 'slug is required' }), {
      status: 400,
      headers: corsHeaders,
    });
  }

  const result = await analyzeSinglePage(body.slug, env, body.pageHtml);

  return new Response(JSON.stringify(result), { headers: corsHeaders });
}

/**
 * Handle get improvement prompts request
 */
async function handleGetPrompts(request: Request, env: Env): Promise<Response> {
  const corsHeaders = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
  };

  const url = new URL(request.url);
  const limit = parseInt(url.searchParams.get('limit') || '10');

  // Get prompts from KV
  const promptsKey = 'improvement_prompts';
  const prompts = await env.ANALYTICS.get(promptsKey, 'json') as Array<{
    slug: string;
    prompt: string;
    priority: number;
    createdAt: string;
  }> | null;

  if (!prompts) {
    return new Response(JSON.stringify({ prompts: [] }), { headers: corsHeaders });
  }

  // Sort by priority and limit
  const sortedPrompts = prompts
    .sort((a, b) => b.priority - a.priority)
    .slice(0, limit);

  return new Response(JSON.stringify({ prompts: sortedPrompts }), { headers: corsHeaders });
}
