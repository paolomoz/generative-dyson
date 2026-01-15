/**
 * Multi-Agent Analysis Handler
 * Uses Claude, Gemini, and GPT-4o for comprehensive page analysis
 */

import { getPageMetrics, getPagesNeedingAnalysis } from './summary';
import { getPageEvents, type TrackingEvent } from './track';

interface Env {
  ANALYTICS: KVNamespace;
  CACHE: KVNamespace;
  DB: D1Database;
  AI: Ai;
  ANTHROPIC_API_KEY: string;
  GOOGLE_AI_API_KEY: string;
  OPENAI_API_KEY: string;
}

interface PageMetrics {
  slug: string;
  pageviews: number;
  uniqueSessions: number;
  clicks: number;
  engagements: number;
  conversions: number;
  avgTimeOnPage: number;
  avgScrollDepth: number;
  lastUpdated: string;
}

interface AgentAnalysis {
  agent: 'claude' | 'gemini' | 'gpt4o';
  focus: 'content' | 'layout' | 'synthesis';
  score: number;
  findings: string[];
  recommendations: string[];
  confidence: number;
}

export interface AnalysisResult {
  slug: string;
  analyzedAt: string;
  metrics: PageMetrics | null;
  analyses: AgentAnalysis[];
  synthesis: {
    overallScore: number;
    primaryIssues: string[];
    actionItems: string[];
    improvementPrompt: string;
    priority: number;
  };
}

interface BatchAnalysisResult {
  pagesAnalyzed: number;
  results: AnalysisResult[];
  promptsGenerated: number;
}

/**
 * Analyze multiple pages that need improvement
 */
export async function analyzePages(
  env: Env,
  options: { limit?: number; hours?: number } = {}
): Promise<BatchAnalysisResult> {
  const { limit = 10, hours = 24 } = options;

  // Get pages needing analysis
  const pages = await getPagesNeedingAnalysis(env, { limit, minPageviews: 3 });

  const results: AnalysisResult[] = [];
  const prompts: Array<{ slug: string; prompt: string; priority: number; createdAt: string }> = [];

  for (const page of pages) {
    try {
      const result = await analyzeSinglePage(page.slug, env);
      results.push(result);

      // Generate improvement prompt if score is below threshold
      if (result.synthesis.overallScore < 70) {
        prompts.push({
          slug: result.slug,
          prompt: result.synthesis.improvementPrompt,
          priority: result.synthesis.priority,
          createdAt: new Date().toISOString(),
        });
      }
    } catch (error) {
      console.error(`Failed to analyze page ${page.slug}:`, error);
    }
  }

  // Store improvement prompts
  if (prompts.length > 0) {
    await storeImprovementPrompts(prompts, env);
  }

  return {
    pagesAnalyzed: results.length,
    results,
    promptsGenerated: prompts.length,
  };
}

/**
 * Analyze a single page with all three agents
 */
export async function analyzeSinglePage(
  slug: string,
  env: Env,
  pageHtml?: string
): Promise<AnalysisResult> {
  // Get page metrics
  const metrics = await getPageMetrics(slug, env);

  // Get recent events for context
  const events = await getPageEvents(slug, env, 50);

  // Get page content if not provided
  const html = pageHtml || await fetchPageHtml(slug, env);

  // Run all three analyses in parallel
  const [claudeAnalysis, geminiAnalysis, gpt4oSynthesis] = await Promise.all([
    analyzeWithClaude(slug, html, metrics, events, env),
    analyzeWithGemini(slug, html, metrics, events, env),
    // GPT-4o runs after initial analyses for synthesis
    Promise.resolve(null as AgentAnalysis | null),
  ]);

  // Run GPT-4o synthesis with results from other agents
  const synthesis = await synthesizeWithGPT4o(
    slug,
    html,
    metrics,
    events,
    [claudeAnalysis, geminiAnalysis],
    env
  );

  const result: AnalysisResult = {
    slug,
    analyzedAt: new Date().toISOString(),
    metrics,
    analyses: [claudeAnalysis, geminiAnalysis, synthesis.analysis],
    synthesis: {
      overallScore: synthesis.overallScore,
      primaryIssues: synthesis.primaryIssues,
      actionItems: synthesis.actionItems,
      improvementPrompt: synthesis.improvementPrompt,
      priority: synthesis.priority,
    },
  };

  // Cache the analysis result
  await env.CACHE.put(`analysis:${slug}`, JSON.stringify(result), {
    expirationTtl: 24 * 60 * 60, // 24 hours
  });

  return result;
}

/**
 * Analyze content quality with Claude
 */
async function analyzeWithClaude(
  slug: string,
  html: string,
  metrics: PageMetrics | null,
  events: TrackingEvent[],
  env: Env
): Promise<AgentAnalysis> {
  const prompt = `You are an expert content analyst for Dyson product pages. Analyze this generated page for content quality.

Page slug: ${slug}
Page HTML (excerpt): ${html.slice(0, 8000)}

Engagement Metrics:
- Pageviews: ${metrics?.pageviews || 0}
- Avg time on page: ${metrics?.avgTimeOnPage?.toFixed(1) || 0}s
- Avg scroll depth: ${metrics?.avgScrollDepth?.toFixed(1) || 0}%
- Click rate: ${metrics && metrics.pageviews > 0 ? ((metrics.clicks / metrics.pageviews) * 100).toFixed(1) : 0}%
- Conversion rate: ${metrics && metrics.pageviews > 0 ? ((metrics.conversions / metrics.pageviews) * 100).toFixed(1) : 0}%

Recent user interactions: ${events.length} events

Analyze the following aspects:
1. Content accuracy and relevance to Dyson products
2. Information completeness (are key specs, features, use cases covered?)
3. Tone and voice consistency with Dyson brand
4. Call-to-action effectiveness
5. Content structure and readability

Respond in JSON format:
{
  "score": <0-100>,
  "findings": ["finding1", "finding2", ...],
  "recommendations": ["recommendation1", "recommendation2", ...],
  "confidence": <0-1>
}`;

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-3-5-sonnet-20241022',
        max_tokens: 1024,
        messages: [{ role: 'user', content: prompt }],
      }),
    });

    const data = await response.json() as {
      content: Array<{ type: string; text: string }>;
    };

    const text = data.content[0]?.text || '{}';
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    const result = JSON.parse(jsonMatch?.[0] || '{}');

    return {
      agent: 'claude',
      focus: 'content',
      score: result.score || 50,
      findings: result.findings || [],
      recommendations: result.recommendations || [],
      confidence: result.confidence || 0.5,
    };
  } catch (error) {
    console.error('Claude analysis error:', error);
    return {
      agent: 'claude',
      focus: 'content',
      score: 50,
      findings: ['Analysis failed'],
      recommendations: ['Retry analysis'],
      confidence: 0,
    };
  }
}

/**
 * Analyze layout and UX with Gemini
 */
async function analyzeWithGemini(
  slug: string,
  html: string,
  metrics: PageMetrics | null,
  events: TrackingEvent[],
  env: Env
): Promise<AgentAnalysis> {
  const prompt = `You are an expert UX and layout analyst for Dyson product pages. Analyze this generated page for layout effectiveness.

Page slug: ${slug}
Page HTML (excerpt): ${html.slice(0, 8000)}

Engagement Metrics:
- Avg scroll depth: ${metrics?.avgScrollDepth?.toFixed(1) || 0}%
- Avg time on page: ${metrics?.avgTimeOnPage?.toFixed(1) || 0}s
- Click interactions: ${metrics?.clicks || 0}

Analyze the following aspects:
1. Visual hierarchy and information architecture
2. Block ordering and content flow
3. Mobile responsiveness indicators
4. Interactive element placement
5. White space and visual balance

Respond in JSON format:
{
  "score": <0-100>,
  "findings": ["finding1", "finding2", ...],
  "recommendations": ["recommendation1", "recommendation2", ...],
  "confidence": <0-1>
}`;

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${env.GOOGLE_AI_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.3,
            maxOutputTokens: 1024,
          },
        }),
      }
    );

    const data = await response.json() as {
      candidates: Array<{ content: { parts: Array<{ text: string }> } }>;
    };

    const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    const result = JSON.parse(jsonMatch?.[0] || '{}');

    return {
      agent: 'gemini',
      focus: 'layout',
      score: result.score || 50,
      findings: result.findings || [],
      recommendations: result.recommendations || [],
      confidence: result.confidence || 0.5,
    };
  } catch (error) {
    console.error('Gemini analysis error:', error);
    return {
      agent: 'gemini',
      focus: 'layout',
      score: 50,
      findings: ['Analysis failed'],
      recommendations: ['Retry analysis'],
      confidence: 0,
    };
  }
}

/**
 * Synthesize analyses and generate improvement prompt with GPT-4o
 */
async function synthesizeWithGPT4o(
  slug: string,
  html: string,
  metrics: PageMetrics | null,
  events: TrackingEvent[],
  priorAnalyses: AgentAnalysis[],
  env: Env
): Promise<{
  analysis: AgentAnalysis;
  overallScore: number;
  primaryIssues: string[];
  actionItems: string[];
  improvementPrompt: string;
  priority: number;
}> {
  const claudeAnalysis = priorAnalyses.find(a => a.agent === 'claude');
  const geminiAnalysis = priorAnalyses.find(a => a.agent === 'gemini');

  const prompt = `You are a synthesis expert combining analyses from multiple AI agents to create actionable improvement recommendations for Dyson product pages.

Page slug: ${slug}

Claude's Content Analysis:
- Score: ${claudeAnalysis?.score || 'N/A'}
- Findings: ${JSON.stringify(claudeAnalysis?.findings || [])}
- Recommendations: ${JSON.stringify(claudeAnalysis?.recommendations || [])}

Gemini's Layout Analysis:
- Score: ${geminiAnalysis?.score || 'N/A'}
- Findings: ${JSON.stringify(geminiAnalysis?.findings || [])}
- Recommendations: ${JSON.stringify(geminiAnalysis?.recommendations || [])}

Engagement Data:
- Pageviews: ${metrics?.pageviews || 0}
- Conversion rate: ${metrics && metrics.pageviews > 0 ? ((metrics.conversions / metrics.pageviews) * 100).toFixed(1) : 0}%
- Avg scroll depth: ${metrics?.avgScrollDepth?.toFixed(1) || 0}%

Your tasks:
1. Synthesize both analyses into a unified assessment
2. Identify the PRIMARY issues affecting user engagement
3. Create prioritized action items
4. Generate a specific improvement prompt that could be used to regenerate this page with improvements
5. Assign a priority score (1-10, 10 being most urgent)

Respond in JSON format:
{
  "overallScore": <0-100>,
  "synthesisScore": <0-100>,
  "findings": ["synthesis finding1", ...],
  "recommendations": ["synthesis recommendation1", ...],
  "primaryIssues": ["issue1", "issue2", ...],
  "actionItems": ["action1", "action2", ...],
  "improvementPrompt": "A specific prompt to regenerate this page addressing the issues...",
  "priority": <1-10>,
  "confidence": <0-1>
}`;

  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${env.OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o',
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.3,
        max_tokens: 1500,
      }),
    });

    const data = await response.json() as {
      choices: Array<{ message: { content: string } }>;
    };

    const text = data.choices?.[0]?.message?.content || '{}';
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    const result = JSON.parse(jsonMatch?.[0] || '{}');

    return {
      analysis: {
        agent: 'gpt4o',
        focus: 'synthesis',
        score: result.synthesisScore || 50,
        findings: result.findings || [],
        recommendations: result.recommendations || [],
        confidence: result.confidence || 0.5,
      },
      overallScore: result.overallScore || 50,
      primaryIssues: result.primaryIssues || [],
      actionItems: result.actionItems || [],
      improvementPrompt: result.improvementPrompt || '',
      priority: result.priority || 5,
    };
  } catch (error) {
    console.error('GPT-4o synthesis error:', error);
    return {
      analysis: {
        agent: 'gpt4o',
        focus: 'synthesis',
        score: 50,
        findings: ['Synthesis failed'],
        recommendations: ['Retry synthesis'],
        confidence: 0,
      },
      overallScore: (claudeAnalysis?.score || 50 + (geminiAnalysis?.score || 50)) / 2,
      primaryIssues: ['Analysis synthesis failed'],
      actionItems: ['Retry analysis'],
      improvementPrompt: '',
      priority: 5,
    };
  }
}

/**
 * Fetch page HTML from the live site
 */
async function fetchPageHtml(slug: string, env: Env): Promise<string> {
  // Try to get from cache first
  const cached = await env.CACHE.get(`html:${slug}`);
  if (cached) return cached;

  // Fetch from the live site
  try {
    const baseUrl = 'https://main--generative-dyson--ffroese.aem.live';
    const response = await fetch(`${baseUrl}/generated/${slug}`);
    if (response.ok) {
      const html = await response.text();
      // Cache for 1 hour
      await env.CACHE.put(`html:${slug}`, html, { expirationTtl: 60 * 60 });
      return html;
    }
  } catch (error) {
    console.error(`Failed to fetch page ${slug}:`, error);
  }

  return '';
}

/**
 * Store improvement prompts for later use
 */
async function storeImprovementPrompts(
  prompts: Array<{ slug: string; prompt: string; priority: number; createdAt: string }>,
  env: Env
): Promise<void> {
  const key = 'improvement_prompts';

  // Get existing prompts
  const existing = await env.ANALYTICS.get(key, 'json') as typeof prompts | null;
  const allPrompts = existing || [];

  // Add new prompts (avoid duplicates by slug)
  for (const prompt of prompts) {
    const existingIndex = allPrompts.findIndex(p => p.slug === prompt.slug);
    if (existingIndex >= 0) {
      allPrompts[existingIndex] = prompt;
    } else {
      allPrompts.push(prompt);
    }
  }

  // Keep only the top 100 by priority
  allPrompts.sort((a, b) => b.priority - a.priority);
  const trimmed = allPrompts.slice(0, 100);

  await env.ANALYTICS.put(key, JSON.stringify(trimmed));
}

/**
 * Get cached analysis for a page
 */
export async function getCachedAnalysis(slug: string, env: Env): Promise<AnalysisResult | null> {
  const cached = await env.CACHE.get(`analysis:${slug}`, 'json');
  return cached as AnalysisResult | null;
}
