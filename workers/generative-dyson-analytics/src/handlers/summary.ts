/**
 * Analytics Summary Handler
 * Provides aggregated analytics data for dashboard and analysis
 */

interface Env {
  ANALYTICS: KVNamespace;
  DB: D1Database;
}

interface DailyMetrics {
  date: string;
  pageviews: number;
  uniqueSessions: number;
  clicks: number;
  engagements: number;
  conversions: number;
  feedbackCount: number;
  avgTimeOnPage: number;
  totalTimeOnPage: number;
  scrollDepthSum: number;
  scrollDepthCount: number;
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

export interface AnalyticsSummary {
  period: {
    days: number;
    startDate: string;
    endDate: string;
  };
  totals: {
    pageviews: number;
    uniqueSessions: number;
    clicks: number;
    engagements: number;
    conversions: number;
    feedbackCount: number;
  };
  averages: {
    dailyPageviews: number;
    dailySessions: number;
    timeOnPage: number;
    scrollDepth: number;
    conversionRate: number;
  };
  trends: {
    pageviewsTrend: number; // percentage change vs previous period
    sessionsTrend: number;
    conversionTrend: number;
  };
  topPages: PageMetrics[];
  dailyData: DailyMetrics[];
  generatedPages: {
    total: number;
    last24h: number;
    last7d: number;
  };
}

/**
 * Get analytics summary for the specified number of days
 */
export async function getAnalyticsSummary(env: Env, days = 30): Promise<AnalyticsSummary> {
  const endDate = new Date();
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);

  // Get daily metrics for the period
  const dailyData = await getDailyMetrics(env, startDate, endDate);

  // Calculate totals
  const totals = calculateTotals(dailyData);

  // Calculate averages
  const averages = calculateAverages(dailyData, totals);

  // Calculate trends (compare to previous period)
  const trends = await calculateTrends(env, dailyData, days);

  // Get top performing pages
  const topPages = await getTopPages(env, 10);

  // Get generated page counts
  const generatedPages = await getGeneratedPageCounts(env);

  return {
    period: {
      days,
      startDate: startDate.toISOString().split('T')[0],
      endDate: endDate.toISOString().split('T')[0],
    },
    totals,
    averages,
    trends,
    topPages,
    dailyData,
    generatedPages,
  };
}

/**
 * Get daily metrics for a date range
 */
async function getDailyMetrics(env: Env, startDate: Date, endDate: Date): Promise<DailyMetrics[]> {
  const metrics: DailyMetrics[] = [];
  const current = new Date(startDate);

  while (current <= endDate) {
    const dateStr = current.toISOString().split('T')[0];
    const key = `metrics:daily:${dateStr}`;
    const dayMetrics = await env.ANALYTICS.get(key, 'json') as DailyMetrics | null;

    metrics.push(dayMetrics || {
      date: dateStr,
      pageviews: 0,
      uniqueSessions: 0,
      clicks: 0,
      engagements: 0,
      conversions: 0,
      feedbackCount: 0,
      avgTimeOnPage: 0,
      totalTimeOnPage: 0,
      scrollDepthSum: 0,
      scrollDepthCount: 0,
    });

    current.setDate(current.getDate() + 1);
  }

  return metrics;
}

/**
 * Calculate totals from daily metrics
 */
function calculateTotals(dailyData: DailyMetrics[]): AnalyticsSummary['totals'] {
  return dailyData.reduce(
    (acc, day) => ({
      pageviews: acc.pageviews + day.pageviews,
      uniqueSessions: acc.uniqueSessions + day.uniqueSessions,
      clicks: acc.clicks + day.clicks,
      engagements: acc.engagements + day.engagements,
      conversions: acc.conversions + day.conversions,
      feedbackCount: acc.feedbackCount + day.feedbackCount,
    }),
    {
      pageviews: 0,
      uniqueSessions: 0,
      clicks: 0,
      engagements: 0,
      conversions: 0,
      feedbackCount: 0,
    }
  );
}

/**
 * Calculate averages from daily data
 */
function calculateAverages(
  dailyData: DailyMetrics[],
  totals: AnalyticsSummary['totals']
): AnalyticsSummary['averages'] {
  const daysWithData = dailyData.filter(d => d.pageviews > 0).length || 1;

  // Average time on page
  const totalTime = dailyData.reduce((sum, d) => sum + d.totalTimeOnPage, 0);
  const avgTimeOnPage = totals.pageviews > 0 ? totalTime / totals.pageviews : 0;

  // Average scroll depth
  const totalScrollDepth = dailyData.reduce((sum, d) => sum + d.scrollDepthSum, 0);
  const totalScrollCount = dailyData.reduce((sum, d) => sum + d.scrollDepthCount, 0);
  const avgScrollDepth = totalScrollCount > 0 ? totalScrollDepth / totalScrollCount : 0;

  // Conversion rate
  const conversionRate = totals.uniqueSessions > 0
    ? (totals.conversions / totals.uniqueSessions) * 100
    : 0;

  return {
    dailyPageviews: totals.pageviews / daysWithData,
    dailySessions: totals.uniqueSessions / daysWithData,
    timeOnPage: avgTimeOnPage,
    scrollDepth: avgScrollDepth,
    conversionRate,
  };
}

/**
 * Calculate trends by comparing to previous period
 */
async function calculateTrends(
  env: Env,
  currentData: DailyMetrics[],
  days: number
): Promise<AnalyticsSummary['trends']> {
  // Get previous period data
  const previousEndDate = new Date();
  previousEndDate.setDate(previousEndDate.getDate() - days);
  const previousStartDate = new Date(previousEndDate);
  previousStartDate.setDate(previousStartDate.getDate() - days);

  const previousData = await getDailyMetrics(env, previousStartDate, previousEndDate);
  const previousTotals = calculateTotals(previousData);
  const currentTotals = calculateTotals(currentData);

  // Calculate percentage changes
  const calculateChange = (current: number, previous: number): number => {
    if (previous === 0) return current > 0 ? 100 : 0;
    return ((current - previous) / previous) * 100;
  };

  return {
    pageviewsTrend: calculateChange(currentTotals.pageviews, previousTotals.pageviews),
    sessionsTrend: calculateChange(currentTotals.uniqueSessions, previousTotals.uniqueSessions),
    conversionTrend: calculateChange(currentTotals.conversions, previousTotals.conversions),
  };
}

/**
 * Get top performing pages
 */
async function getTopPages(env: Env, limit: number): Promise<PageMetrics[]> {
  const prefix = 'metrics:page:';
  const list = await env.ANALYTICS.list({ prefix });

  const pages: PageMetrics[] = [];
  for (const key of list.keys) {
    const metrics = await env.ANALYTICS.get(key.name, 'json') as PageMetrics | null;
    if (metrics) {
      pages.push(metrics);
    }
  }

  // Sort by pageviews and return top N
  return pages
    .sort((a, b) => b.pageviews - a.pageviews)
    .slice(0, limit);
}

/**
 * Get counts of generated pages
 */
async function getGeneratedPageCounts(env: Env): Promise<AnalyticsSummary['generatedPages']> {
  // Query D1 for generated page counts
  try {
    const now = new Date();
    const last24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const last7d = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    // Total pages
    const totalResult = await env.DB.prepare(
      'SELECT COUNT(*) as count FROM generated_pages'
    ).first<{ count: number }>();

    // Last 24 hours
    const last24hResult = await env.DB.prepare(
      'SELECT COUNT(*) as count FROM generated_pages WHERE created_at > ?'
    ).bind(last24h.toISOString()).first<{ count: number }>();

    // Last 7 days
    const last7dResult = await env.DB.prepare(
      'SELECT COUNT(*) as count FROM generated_pages WHERE created_at > ?'
    ).bind(last7d.toISOString()).first<{ count: number }>();

    return {
      total: totalResult?.count || 0,
      last24h: last24hResult?.count || 0,
      last7d: last7dResult?.count || 0,
    };
  } catch {
    // Table might not exist yet
    return { total: 0, last24h: 0, last7d: 0 };
  }
}

/**
 * Get metrics for a specific page
 */
export async function getPageMetrics(slug: string, env: Env): Promise<PageMetrics | null> {
  const key = `metrics:page:${slug}`;
  return env.ANALYTICS.get(key, 'json') as Promise<PageMetrics | null>;
}

/**
 * Get pages that need analysis (low engagement or no recent analysis)
 */
export async function getPagesNeedingAnalysis(
  env: Env,
  options: { limit?: number; minPageviews?: number } = {}
): Promise<PageMetrics[]> {
  const { limit = 10, minPageviews = 5 } = options;

  const prefix = 'metrics:page:';
  const list = await env.ANALYTICS.list({ prefix });

  const pages: PageMetrics[] = [];
  for (const key of list.keys) {
    const metrics = await env.ANALYTICS.get(key.name, 'json') as PageMetrics | null;
    if (metrics && metrics.pageviews >= minPageviews) {
      pages.push(metrics);
    }
  }

  // Sort by engagement score (lower is worse, needs analysis first)
  // Engagement score = (clicks + engagements + conversions) / pageviews
  return pages
    .map(p => ({
      ...p,
      engagementScore: p.pageviews > 0
        ? (p.clicks + p.engagements + p.conversions) / p.pageviews
        : 0,
    }))
    .sort((a, b) => a.engagementScore - b.engagementScore)
    .slice(0, limit)
    .map(({ engagementScore, ...p }) => p);
}
