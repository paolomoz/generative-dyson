/**
 * Event Tracking Handler
 * Captures user interactions with generated pages
 */

export interface TrackingEvent {
  // Event identification
  eventType: 'pageview' | 'click' | 'scroll' | 'engagement' | 'conversion' | 'feedback';

  // Page context
  slug: string;
  pageTitle?: string;
  pageType?: string;

  // User context
  sessionId: string;
  userId?: string;

  // Event details
  target?: string; // CSS selector or element identifier
  action?: string; // e.g., 'add_to_cart', 'view_product', 'watch_video'
  value?: number; // e.g., scroll depth percentage, rating value
  metadata?: Record<string, unknown>;

  // Timing
  timestamp?: number;
  timeOnPage?: number;
}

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

/**
 * Track an event and update aggregated metrics
 */
export async function trackEvent(event: TrackingEvent, env: Env): Promise<void> {
  const timestamp = event.timestamp || Date.now();
  const date = new Date(timestamp).toISOString().split('T')[0];

  // Store raw event for detailed analysis
  await storeRawEvent(event, timestamp, env);

  // Update daily metrics
  await updateDailyMetrics(event, date, env);

  // Update page-specific metrics
  await updatePageMetrics(event, env);

  // Track session
  await updateSession(event, env);
}

/**
 * Store raw event in KV with TTL
 */
async function storeRawEvent(event: TrackingEvent, timestamp: number, env: Env): Promise<void> {
  const eventId = `${event.sessionId}-${timestamp}-${Math.random().toString(36).slice(2, 8)}`;
  const key = `event:${event.slug}:${eventId}`;

  await env.ANALYTICS.put(key, JSON.stringify({
    ...event,
    timestamp,
    storedAt: Date.now(),
  }), {
    // Keep raw events for 30 days
    expirationTtl: 30 * 24 * 60 * 60,
  });
}

/**
 * Update daily aggregated metrics
 */
async function updateDailyMetrics(event: TrackingEvent, date: string, env: Env): Promise<void> {
  const key = `metrics:daily:${date}`;

  // Get existing metrics or create new
  const existing = await env.ANALYTICS.get(key, 'json') as DailyMetrics | null;

  const metrics: DailyMetrics = existing || {
    date,
    pageviews: 0,
    uniqueSessions: new Set<string>().size,
    clicks: 0,
    engagements: 0,
    conversions: 0,
    feedbackCount: 0,
    avgTimeOnPage: 0,
    totalTimeOnPage: 0,
    scrollDepthSum: 0,
    scrollDepthCount: 0,
  };

  // Track unique sessions
  const sessionsKey = `sessions:daily:${date}`;
  const sessionsData = await env.ANALYTICS.get(sessionsKey, 'json') as string[] | null;
  const sessions = new Set(sessionsData || []);
  sessions.add(event.sessionId);
  await env.ANALYTICS.put(sessionsKey, JSON.stringify([...sessions]), {
    expirationTtl: 35 * 24 * 60 * 60, // 35 days
  });
  metrics.uniqueSessions = sessions.size;

  // Update counts based on event type
  switch (event.eventType) {
    case 'pageview':
      metrics.pageviews++;
      break;
    case 'click':
      metrics.clicks++;
      break;
    case 'engagement':
      metrics.engagements++;
      if (event.value !== undefined && event.action === 'scroll') {
        metrics.scrollDepthSum += event.value;
        metrics.scrollDepthCount++;
      }
      break;
    case 'conversion':
      metrics.conversions++;
      break;
    case 'feedback':
      metrics.feedbackCount++;
      break;
  }

  // Update time on page
  if (event.timeOnPage) {
    metrics.totalTimeOnPage += event.timeOnPage;
    const totalEvents = metrics.pageviews || 1;
    metrics.avgTimeOnPage = metrics.totalTimeOnPage / totalEvents;
  }

  await env.ANALYTICS.put(key, JSON.stringify(metrics), {
    expirationTtl: 90 * 24 * 60 * 60, // 90 days
  });
}

/**
 * Update page-specific metrics
 */
async function updatePageMetrics(event: TrackingEvent, env: Env): Promise<void> {
  const key = `metrics:page:${event.slug}`;

  const existing = await env.ANALYTICS.get(key, 'json') as PageMetrics | null;

  const metrics: PageMetrics = existing || {
    slug: event.slug,
    pageviews: 0,
    uniqueSessions: 0,
    clicks: 0,
    engagements: 0,
    conversions: 0,
    avgTimeOnPage: 0,
    avgScrollDepth: 0,
    lastUpdated: new Date().toISOString(),
  };

  // Track unique sessions for this page
  const sessionsKey = `sessions:page:${event.slug}`;
  const sessionsData = await env.ANALYTICS.get(sessionsKey, 'json') as string[] | null;
  const sessions = new Set(sessionsData || []);
  sessions.add(event.sessionId);
  await env.ANALYTICS.put(sessionsKey, JSON.stringify([...sessions]), {
    expirationTtl: 90 * 24 * 60 * 60,
  });
  metrics.uniqueSessions = sessions.size;

  // Update based on event type
  switch (event.eventType) {
    case 'pageview':
      metrics.pageviews++;
      break;
    case 'click':
      metrics.clicks++;
      break;
    case 'engagement':
      metrics.engagements++;
      break;
    case 'conversion':
      metrics.conversions++;
      break;
  }

  // Update scroll depth
  if (event.eventType === 'engagement' && event.action === 'scroll' && event.value !== undefined) {
    const scrollKey = `scroll:page:${event.slug}`;
    const scrollData = await env.ANALYTICS.get(scrollKey, 'json') as { sum: number; count: number } | null;
    const scroll = scrollData || { sum: 0, count: 0 };
    scroll.sum += event.value;
    scroll.count++;
    metrics.avgScrollDepth = scroll.sum / scroll.count;
    await env.ANALYTICS.put(scrollKey, JSON.stringify(scroll), {
      expirationTtl: 90 * 24 * 60 * 60,
    });
  }

  // Update time on page
  if (event.timeOnPage) {
    const timeKey = `time:page:${event.slug}`;
    const timeData = await env.ANALYTICS.get(timeKey, 'json') as { sum: number; count: number } | null;
    const time = timeData || { sum: 0, count: 0 };
    time.sum += event.timeOnPage;
    time.count++;
    metrics.avgTimeOnPage = time.sum / time.count;
    await env.ANALYTICS.put(timeKey, JSON.stringify(time), {
      expirationTtl: 90 * 24 * 60 * 60,
    });
  }

  metrics.lastUpdated = new Date().toISOString();

  await env.ANALYTICS.put(key, JSON.stringify(metrics));
}

/**
 * Update session information
 */
async function updateSession(event: TrackingEvent, env: Env): Promise<void> {
  const key = `session:${event.sessionId}`;

  const existing = await env.ANALYTICS.get(key, 'json') as {
    sessionId: string;
    userId?: string;
    startTime: number;
    lastActivity: number;
    pagesViewed: string[];
    eventCount: number;
  } | null;

  const session = existing || {
    sessionId: event.sessionId,
    userId: event.userId,
    startTime: event.timestamp || Date.now(),
    lastActivity: event.timestamp || Date.now(),
    pagesViewed: [],
    eventCount: 0,
  };

  session.lastActivity = event.timestamp || Date.now();
  session.eventCount++;

  if (event.eventType === 'pageview' && !session.pagesViewed.includes(event.slug)) {
    session.pagesViewed.push(event.slug);
  }

  // Sessions expire after 30 minutes of inactivity
  await env.ANALYTICS.put(key, JSON.stringify(session), {
    expirationTtl: 30 * 60,
  });
}

/**
 * Get events for a specific page (for analysis)
 */
export async function getPageEvents(
  slug: string,
  env: Env,
  limit = 100
): Promise<TrackingEvent[]> {
  const prefix = `event:${slug}:`;
  const list = await env.ANALYTICS.list({ prefix, limit });

  const events: TrackingEvent[] = [];
  for (const key of list.keys) {
    const event = await env.ANALYTICS.get(key.name, 'json') as TrackingEvent | null;
    if (event) {
      events.push(event);
    }
  }

  return events.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
}
