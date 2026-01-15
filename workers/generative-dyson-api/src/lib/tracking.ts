/**
 * Analytics Tracking for Dyson
 * Tracks user interactions and events
 */

export interface TrackingEvent {
  type: string;
  sessionId?: string;
  timestamp: string;
  data: Record<string, unknown>;
}

interface SessionStartData {
  userAgent?: string;
  referrer?: string;
}

/**
 * Track session start event
 */
export async function trackSessionStart(
  sessionId: string,
  data: SessionStartData
): Promise<void> {
  const event: TrackingEvent = {
    type: 'session_start',
    sessionId,
    timestamp: new Date().toISOString(),
    data: {
      userAgent: data.userAgent,
      referrer: data.referrer,
    },
  };

  // Fire and forget to analytics endpoint
  await sendToAnalytics(event);
}

/**
 * Track query event
 */
export async function trackQuery(
  sessionId: string,
  query: string,
  classification: Record<string, unknown>
): Promise<void> {
  const event: TrackingEvent = {
    type: 'query',
    sessionId,
    timestamp: new Date().toISOString(),
    data: {
      query,
      ...classification,
    },
  };

  await sendToAnalytics(event);
}

/**
 * Track page generation complete
 */
export async function trackPageGenerated(
  sessionId: string,
  slug: string,
  blocksCount: number,
  durationMs: number
): Promise<void> {
  const event: TrackingEvent = {
    type: 'page_generated',
    sessionId,
    timestamp: new Date().toISOString(),
    data: {
      slug,
      blocksCount,
      durationMs,
    },
  };

  await sendToAnalytics(event);
}

/**
 * Track page published to DA
 */
export async function trackPagePublished(
  sessionId: string,
  slug: string,
  liveUrl: string
): Promise<void> {
  const event: TrackingEvent = {
    type: 'page_published',
    sessionId,
    timestamp: new Date().toISOString(),
    data: {
      slug,
      liveUrl,
    },
  };

  await sendToAnalytics(event);
}

/**
 * Track user interaction
 */
export async function trackInteraction(
  sessionId: string,
  action: string,
  target: string,
  metadata?: Record<string, unknown>
): Promise<void> {
  const event: TrackingEvent = {
    type: 'interaction',
    sessionId,
    timestamp: new Date().toISOString(),
    data: {
      action,
      target,
      ...metadata,
    },
  };

  await sendToAnalytics(event);
}

/**
 * Send event to analytics worker
 * Uses fire-and-forget pattern
 */
async function sendToAnalytics(event: TrackingEvent): Promise<void> {
  try {
    // TODO: Configure analytics endpoint
    const analyticsUrl = 'https://generative-dyson-analytics.workers.dev/api/track';

    await fetch(analyticsUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(event),
    });
  } catch (error) {
    // Silently fail - analytics should not block main flow
    console.error('Analytics tracking error:', error);
  }
}
