/**
 * Generative Client for Dyson
 * Handles SSE streaming for AI-generated pages with reconnection support
 * Includes analytics tracking for self-improvement system
 */

const API_BASE = 'https://generative-dyson-api.paolo-moz.workers.dev';
const ANALYTICS_BASE = 'https://generative-dyson-analytics.paolo-moz.workers.dev';

// Reconnection settings
const MAX_RETRIES = 3;
const RETRY_DELAY_MS = 1000;
const RETRY_BACKOFF_MULTIPLIER = 2;

/**
 * Start page generation with SSE streaming and automatic reconnection
 */
export async function generatePage(query, container, options = {}) {
  const {
    onProgress = () => {},
    onBlock = () => {},
    onImageReady = () => {},
    onComplete = () => {},
    onError = () => {},
    onDebug = () => {},
    sessionId = getOrCreateSessionId(),
    preset = getPresetFromUrl() || 'production',
    debug = getDebugFromUrl(),
  } = options;

  // Generation state for resume capability
  const state = {
    receivedBlocks: new Set(),
    receivedImages: new Set(),
    lastEventIndex: 0,
    completed: false,
    retryCount: 0,
  };

  // Clear container and show loading state
  container.innerHTML = '';
  container.classList.add('generating');

  // Add shimmer placeholder
  const shimmer = createShimmerPlaceholder();
  container.appendChild(shimmer);

  // Create debug panel if debug mode is enabled
  let debugPanel = null;
  if (debug) {
    debugPanel = createDebugPanel();
    document.body.appendChild(debugPanel);
  }

  // Start connection with retry support
  await connectWithRetry(query, container, shimmer, state, {
    onProgress,
    onBlock,
    onImageReady,
    onComplete,
    onError,
    onDebug,
    sessionId,
    preset,
    debug,
    debugPanel,
  });
}

/**
 * Connect to SSE stream with automatic retry on failure
 */
async function connectWithRetry(query, container, shimmer, state, callbacks) {
  const { onProgress, onBlock, onImageReady, onComplete, onError, onDebug, sessionId, preset, debug, debugPanel } = callbacks;

  while (state.retryCount <= MAX_RETRIES && !state.completed) {
    try {
      await connectAndStream(query, container, shimmer, state, callbacks);

      // If we completed successfully, exit the retry loop
      if (state.completed) {
        break;
      }
    } catch (error) {
      state.retryCount++;

      if (state.retryCount > MAX_RETRIES) {
        console.error('Max retries exceeded:', error);
        onError(error);
        showReconnectUI(container, query, callbacks);
        break;
      }

      // Calculate delay with exponential backoff
      const delay = RETRY_DELAY_MS * Math.pow(RETRY_BACKOFF_MULTIPLIER, state.retryCount - 1);
      console.log(`Connection lost. Retrying in ${delay}ms (attempt ${state.retryCount}/${MAX_RETRIES})...`);

      // Show reconnecting message
      updateShimmerMessage(shimmer, `Connection lost. Reconnecting in ${Math.round(delay / 1000)}s...`);

      await sleep(delay);

      // Update shimmer message for resume
      if (state.receivedBlocks.size > 0) {
        updateShimmerMessage(shimmer, `Resuming from block ${state.receivedBlocks.size}...`);
      }
    }
  }

  container.classList.remove('generating');
}

/**
 * Connect to SSE stream and process events
 */
async function connectAndStream(query, container, shimmer, state, callbacks) {
  const { onProgress, onBlock, onImageReady, onComplete, onError, onDebug, sessionId, preset, debug, debugPanel } = callbacks;

  // Build URL with resume parameters
  const url = new URL(`${API_BASE}/api/stream`);
  url.searchParams.set('query', query);
  url.searchParams.set('sessionId', sessionId);
  if (preset) {
    url.searchParams.set('preset', preset);
  }
  if (debug) {
    url.searchParams.set('debug', 'true');
  }

  // If resuming, send last event index
  if (state.lastEventIndex > 0) {
    url.searchParams.set('resumeFrom', state.lastEventIndex.toString());
  }

  const response = await fetch(url.toString());

  if (!response.ok) {
    throw new Error(`HTTP error: ${response.status}`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();

    if (done) {
      // Stream ended normally
      break;
    }

    buffer += decoder.decode(value, { stream: true });

    // Process complete events from buffer
    const lines = buffer.split('\n');
    buffer = lines.pop() || ''; // Keep incomplete line in buffer

    let currentEvent = null;
    let currentData = '';

    for (const line of lines) {
      if (line.startsWith('event: ')) {
        currentEvent = line.slice(7);
      } else if (line.startsWith('data: ')) {
        currentData = line.slice(6);

        if (currentEvent && currentData) {
          try {
            const data = JSON.parse(currentData);

            // Track event index for resume
            if (data.eventIndex !== undefined) {
              state.lastEventIndex = data.eventIndex;
            }

            // Handle event with deduplication
            handleEventWithDedup(currentEvent, data, state, {
              container,
              shimmer,
              onProgress,
              onBlock,
              onImageReady,
              onComplete,
              onError,
              onDebug,
              debugPanel,
            });

            // Check if completed
            if (currentEvent === 'complete') {
              state.completed = true;
            }
          } catch (e) {
            console.error('Failed to parse SSE data:', e);
          }
          currentEvent = null;
          currentData = '';
        }
      }
    }
  }
}

/**
 * Handle event with deduplication for resume support
 */
function handleEventWithDedup(event, data, state, ctx) {
  // Skip already processed blocks
  if (event === 'block') {
    const blockKey = `${data.name}-${data.index}`;
    if (state.receivedBlocks.has(blockKey)) {
      console.log('Skipping duplicate block:', blockKey);
      return;
    }
    state.receivedBlocks.add(blockKey);
  }

  // Skip already processed images
  if (event === 'image-ready') {
    if (state.receivedImages.has(data.id)) {
      console.log('Skipping duplicate image:', data.id);
      return;
    }
    state.receivedImages.add(data.id);
  }

  handleEvent(event, data, ctx);
}

/**
 * Show reconnect UI after max retries
 */
function showReconnectUI(container, query, callbacks) {
  const errorDiv = document.createElement('div');
  errorDiv.className = 'generation-error reconnect-prompt';
  errorDiv.innerHTML = `
    <h2>Connection Lost</h2>
    <p>The connection was interrupted. You can try again to continue generation.</p>
    <button class="retry-btn">Try Again</button>
    <button class="cancel-btn" onclick="location.reload()">Start Over</button>
  `;

  // Add retry handler
  const retryBtn = errorDiv.querySelector('.retry-btn');
  retryBtn.addEventListener('click', () => {
    errorDiv.remove();
    generatePage(query, container, callbacks);
  });

  container.appendChild(errorDiv);
}

/**
 * Get preset from URL query parameter
 */
function getPresetFromUrl() {
  const urlParams = new URLSearchParams(window.location.search);
  return urlParams.get('preset');
}

/**
 * Get debug flag from URL query parameter
 */
function getDebugFromUrl() {
  const urlParams = new URLSearchParams(window.location.search);
  return urlParams.get('debug') === 'true';
}

/**
 * Create debug panel UI
 */
function createDebugPanel() {
  const panel = document.createElement('div');
  panel.className = 'debug-panel';
  panel.innerHTML = `
    <div class="debug-panel-header">
      <h3>Debug Panel</h3>
      <button class="debug-panel-toggle">−</button>
    </div>
    <div class="debug-panel-content">
      <div class="debug-entries"></div>
    </div>
  `;

  // Add toggle functionality
  const toggle = panel.querySelector('.debug-panel-toggle');
  const content = panel.querySelector('.debug-panel-content');
  toggle.addEventListener('click', () => {
    panel.classList.toggle('collapsed');
    toggle.textContent = panel.classList.contains('collapsed') ? '+' : '−';
  });

  // Add styles
  const style = document.createElement('style');
  style.textContent = `
    .debug-panel {
      position: fixed;
      bottom: 0;
      right: 0;
      width: 500px;
      max-height: 60vh;
      background: #1e1e1e;
      color: #d4d4d4;
      font-family: 'Consolas', 'Monaco', monospace;
      font-size: 12px;
      z-index: 10000;
      border-top-left-radius: 8px;
      box-shadow: -4px -4px 20px rgba(0,0,0,0.3);
      display: flex;
      flex-direction: column;
    }
    .debug-panel.collapsed .debug-panel-content {
      display: none;
    }
    .debug-panel-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 8px 12px;
      background: #333;
      border-top-left-radius: 8px;
      cursor: move;
    }
    .debug-panel-header h3 {
      margin: 0;
      font-size: 13px;
      color: #fff;
    }
    .debug-panel-toggle {
      background: none;
      border: none;
      color: #fff;
      font-size: 18px;
      cursor: pointer;
      padding: 0 8px;
    }
    .debug-panel-content {
      flex: 1;
      overflow-y: auto;
      padding: 8px;
    }
    .debug-entries {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .debug-entry {
      background: #2d2d2d;
      border-radius: 4px;
      padding: 8px;
      border-left: 3px solid #007acc;
    }
    .debug-entry.classification { border-left-color: #4ec9b0; }
    .debug-entry.retrieval { border-left-color: #ce9178; }
    .debug-entry.reasoning { border-left-color: #c586c0; }
    .debug-entry.generation { border-left-color: #dcdcaa; }
    .debug-entry.rendering { border-left-color: #9cdcfe; }
    .debug-entry-header {
      display: flex;
      justify-content: space-between;
      margin-bottom: 6px;
    }
    .debug-entry-stage {
      font-weight: bold;
      text-transform: uppercase;
      font-size: 11px;
    }
    .debug-entry-time {
      color: #808080;
      font-size: 10px;
    }
    .debug-entry-data {
      white-space: pre-wrap;
      word-break: break-all;
      max-height: 200px;
      overflow-y: auto;
      background: #1a1a1a;
      padding: 6px;
      border-radius: 3px;
    }
    .debug-entry-toggle {
      background: none;
      border: none;
      color: #007acc;
      cursor: pointer;
      font-size: 11px;
      padding: 4px 0;
    }
    .debug-entry-data.collapsed {
      max-height: 60px;
    }
    .debug-entry-duration {
      color: #4ec9b0;
      font-weight: normal;
      font-size: 10px;
    }
  `;
  document.head.appendChild(style);

  return panel;
}

/**
 * Add debug entry to panel
 */
function addDebugEntry(panel, data) {
  const entries = panel.querySelector('.debug-entries');
  const entry = document.createElement('div');
  entry.className = `debug-entry ${data.stage || 'unknown'}`;

  const timestamp = data.timestamp ? new Date(data.timestamp).toLocaleTimeString() : '';
  const stage = data.stage || 'unknown';
  const duration = data.duration ? `${data.duration}ms` : '';
  const { stage: _, timestamp: __, duration: ___, ...displayData } = data;

  entry.innerHTML = `
    <div class="debug-entry-header">
      <span class="debug-entry-stage">${stage}${duration ? ` <span class="debug-entry-duration">(${duration})</span>` : ''}</span>
      <span class="debug-entry-time">${timestamp}</span>
    </div>
    <button class="debug-entry-toggle">Show full data</button>
    <div class="debug-entry-data collapsed">${JSON.stringify(displayData, null, 2)}</div>
  `;

  const toggleBtn = entry.querySelector('.debug-entry-toggle');
  const dataEl = entry.querySelector('.debug-entry-data');
  toggleBtn.addEventListener('click', () => {
    dataEl.classList.toggle('collapsed');
    toggleBtn.textContent = dataEl.classList.contains('collapsed') ? 'Show full data' : 'Collapse';
  });

  entries.appendChild(entry);

  // Scroll to bottom
  const content = panel.querySelector('.debug-panel-content');
  content.scrollTop = content.scrollHeight;
}

/**
 * Get or create session ID for tracking
 */
function getOrCreateSessionId() {
  let sessionId = localStorage.getItem('dyson_session_id');
  if (!sessionId) {
    sessionId = generateSessionId();
    localStorage.setItem('dyson_session_id', sessionId);
  }
  return sessionId;
}

/**
 * Generate random session ID
 */
function generateSessionId() {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let id = '';
  for (let i = 0; i < 16; i++) {
    id += chars[Math.floor(Math.random() * chars.length)];
  }
  return id;
}

/**
 * Sleep helper
 */
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Handle SSE event
 */
function handleEvent(event, data, ctx) {
  const { container, shimmer, onProgress, onBlock, onImageReady, onComplete, onError, onDebug, debugPanel } = ctx;

  switch (event) {
    case 'debug':
      onDebug(data);
      if (debugPanel) {
        addDebugEntry(debugPanel, data);
      }
      break;
    case 'progress':
      onProgress(data);
      updateShimmerMessage(shimmer, data.message);
      break;

    case 'classification':
      console.log('Query classified:', data);
      break;

    case 'retrieval':
      console.log('RAG context retrieved:', data);
      break;

    case 'generation':
      console.log('Content generated:', data);
      break;

    case 'layout':
      console.log('Layout selected:', data);
      break;

    case 'block':
      // Remove shimmer on first block
      if (shimmer.parentNode) {
        shimmer.remove();
      }

      // Append block HTML
      const blockWrapper = document.createElement('div');
      blockWrapper.innerHTML = data.html;
      const blockElement = blockWrapper.firstElementChild;

      if (blockElement) {
        // Add loading class to images
        blockElement.querySelectorAll('img').forEach(img => {
          img.classList.add('image-loading');
          img.dataset.originalSrc = img.src;
        });

        container.appendChild(blockElement);
        onBlock(data);

        // If the element is a section wrapper, make it visible and decorate the block inside
        if (blockElement.classList.contains('section')) {
          blockElement.style.display = null; // Make section visible
          blockElement.dataset.sectionStatus = 'loaded';
          const block = blockElement.querySelector('.block');
          if (block && window.decorateBlock) {
            window.decorateBlock(block);
          }
        } else if (window.decorateBlock) {
          // Fallback: decorate the element directly
          window.decorateBlock(blockElement);
        }
      }
      break;

    case 'images-started':
      console.log('Image generation started:', data.count, 'images');
      break;

    case 'image-ready':
      onImageReady(data);
      updateImage(container, data);
      break;

    case 'images-complete':
      console.log('Image generation complete:', data);
      break;

    case 'complete':
      onComplete(data);
      container.classList.add('generation-complete');
      // Show publish button
      showPublishButton(container, {
        title: data.title,
        description: data.description,
        slug: data.slug || window.location.pathname.replace(/^\//, ''),
      });
      break;

    case 'error':
      onError(data);
      console.error('Generation error:', data);
      break;
  }
}

/**
 * Create shimmer loading placeholder
 */
function createShimmerPlaceholder() {
  const shimmer = document.createElement('div');
  shimmer.className = 'shimmer-placeholder';
  shimmer.innerHTML = `
    <div class="shimmer-hero">
      <div class="shimmer-line shimmer-title"></div>
      <div class="shimmer-line shimmer-subtitle"></div>
    </div>
    <div class="shimmer-content">
      <div class="shimmer-card"></div>
      <div class="shimmer-card"></div>
      <div class="shimmer-card"></div>
    </div>
    <div class="shimmer-message">Finding the perfect Dyson for you...</div>
  `;
  return shimmer;
}

/**
 * Update shimmer message
 */
function updateShimmerMessage(shimmer, message) {
  const msgEl = shimmer.querySelector('.shimmer-message');
  if (msgEl) {
    msgEl.textContent = message;
  }
}

/**
 * Update image with generated URL
 */
function updateImage(container, imageData) {
  const { id, url, success } = imageData;

  // Find image by index (images with data-image-hint are candidates for generation)
  const images = container.querySelectorAll('img[data-image-hint]');
  const index = parseInt(id.replace('img-', ''), 10);

  if (images[index]) {
    const img = images[index];

    // Create new image to preload
    const newImg = new Image();
    newImg.onload = () => {
      img.src = url;
      img.classList.remove('image-loading');
      img.classList.add('image-loaded');
      // Clear the hint so we don't re-process
      img.removeAttribute('data-image-hint');
    };
    newImg.onerror = () => {
      img.classList.remove('image-loading');
      img.classList.add('image-error');
    };
    newImg.src = url;
  }
}

/**
 * Show publish button after generation completes
 */
function showPublishButton(container, generationData) {
  // Remove existing publish button if any
  const existing = container.querySelector('.publish-bar');
  if (existing) existing.remove();

  const publishBar = document.createElement('div');
  publishBar.className = 'publish-bar';
  publishBar.innerHTML = `
    <div class="publish-bar-content">
      <span class="publish-status">Page generated successfully</span>
      <button class="publish-btn">Publish to AEM</button>
    </div>
  `;

  const btn = publishBar.querySelector('.publish-btn');
  const status = publishBar.querySelector('.publish-status');

  btn.addEventListener('click', async () => {
    btn.disabled = true;
    btn.textContent = 'Publishing...';
    status.textContent = 'Saving to AEM...';

    // Track publish attempt
    trackAnalyticsEvent({
      eventType: 'conversion',
      slug: generationData.slug,
      action: 'publish_attempt',
      pageTitle: generationData.title,
    });

    try {
      const result = await publishPage(container, generationData);

      if (result.success) {
        status.innerHTML = `Published! <a href="${result.liveUrl}" target="_blank">View live page</a>`;
        btn.textContent = 'Published';
        btn.classList.add('published');

        // Track successful publish
        trackAnalyticsEvent({
          eventType: 'conversion',
          slug: generationData.slug,
          action: 'publish_success',
          metadata: { liveUrl: result.liveUrl },
        });
      } else {
        status.textContent = `Error: ${result.error}`;
        btn.disabled = false;
        btn.textContent = 'Retry';
      }
    } catch (error) {
      status.textContent = `Error: ${error.message}`;
      btn.disabled = false;
      btn.textContent = 'Retry';
    }
  });

  container.insertBefore(publishBar, container.firstChild);
}

/**
 * Publish page to AEM Document Authoring
 */
async function publishPage(container, generationData) {
  // Collect blocks from the container, excluding the publish bar
  const blocks = [];

  // First try to find .section wrappers
  const sections = container.querySelectorAll('.section');

  if (sections.length > 0) {
    sections.forEach((section) => {
      const blockElements = section.querySelectorAll('[class*="block"]');
      blockElements.forEach((block) => {
        blocks.push({
          html: block.outerHTML,
          sectionStyle: section.dataset.style || 'default',
        });
      });
    });
  }

  // If no sections found, collect direct child elements that are blocks
  // but exclude publish-bar and other UI elements
  if (blocks.length === 0) {
    const children = container.children;
    for (const child of children) {
      // Skip publish bar and other UI elements
      if (child.classList.contains('publish-bar') ||
          child.classList.contains('shimmer-placeholder') ||
          child.classList.contains('generation-error')) {
        continue;
      }
      blocks.push({
        html: child.outerHTML,
        sectionStyle: 'default',
      });
    }
  }

  const response = await fetch(`${API_BASE}/api/persist`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: generationData.title || document.title,
      description: generationData.description || '',
      slug: generationData.slug || window.location.pathname.replace(/^\//, '') || 'generated-page',
      blocks,
    }),
  });

  return response.json();
}

/**
 * Initialize query form handling
 */
export function initQueryForm(formSelector, containerSelector) {
  const form = document.querySelector(formSelector);
  const container = document.querySelector(containerSelector);

  if (!form || !container) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = form.querySelector('input[type="text"]');
    const query = input?.value?.trim();

    if (!query) return;

    // Update URL with query
    const url = new URL(window.location.href);
    url.searchParams.set('q', query);
    window.history.pushState({}, '', url);

    // Generate page
    await generatePage(query, container, {
      onProgress: (data) => console.log('Progress:', data.step),
      onBlock: (data) => console.log('Block rendered:', data.name),
      onImageReady: (data) => console.log('Image ready:', data.id),
      onComplete: (data) => console.log('Generation complete:', data),
      onError: (error) => console.error('Error:', error),
    });
  });

  // Handle initial query from URL
  const urlParams = new URLSearchParams(window.location.search);
  const initialQuery = urlParams.get('q');
  if (initialQuery) {
    const input = form.querySelector('input[type="text"]');
    if (input) input.value = initialQuery;
    form.dispatchEvent(new Event('submit'));
  }
}

/**
 * Initialize search suggestions for Dyson products
 */
export function initSearchSuggestions(inputSelector) {
  const input = document.querySelector(inputSelector);
  if (!input) return;

  const suggestions = [
    'Best vacuum for pet hair',
    'Compare V15 vs Gen5 Detect',
    'Air purifier for allergies',
    'Cordless vacuum for hardwood floors',
    'Hair dryer with diffuser',
    'Quiet vacuum cleaner',
    'Best Dyson for small apartment',
    'How to clean Dyson filter',
    'V15 vs V12 comparison',
    'Air purifier for large room',
  ];

  // Create suggestions container
  const suggestionsEl = document.createElement('div');
  suggestionsEl.className = 'search-suggestions';
  input.parentElement.appendChild(suggestionsEl);

  // Show suggestions on focus
  input.addEventListener('focus', () => {
    if (!input.value) {
      showSuggestions(suggestionsEl, suggestions, input);
    }
  });

  // Filter suggestions on input
  input.addEventListener('input', () => {
    const query = input.value.toLowerCase();
    if (query.length < 2) {
      showSuggestions(suggestionsEl, suggestions, input);
      return;
    }
    const filtered = suggestions.filter(s => s.toLowerCase().includes(query));
    showSuggestions(suggestionsEl, filtered.length ? filtered : suggestions.slice(0, 3), input);
  });

  // Hide suggestions on blur (with delay for click handling)
  input.addEventListener('blur', () => {
    setTimeout(() => suggestionsEl.classList.remove('visible'), 200);
  });
}

function showSuggestions(container, items, input) {
  container.innerHTML = items.map(item => `
    <button type="button" class="suggestion-item">${item}</button>
  `).join('');

  container.querySelectorAll('.suggestion-item').forEach(btn => {
    btn.addEventListener('click', () => {
      input.value = btn.textContent;
      container.classList.remove('visible');
      input.form?.dispatchEvent(new Event('submit'));
    });
  });

  container.classList.add('visible');
}

// =========================================
// Analytics Tracking Module
// =========================================

/**
 * Track an analytics event
 */
async function trackAnalyticsEvent(event) {
  try {
    const sessionId = getOrCreateSessionId();
    const payload = {
      ...event,
      sessionId,
      timestamp: Date.now(),
    };

    // Fire and forget - don't block UI
    fetch(`${ANALYTICS_BASE}/api/track`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).catch(() => {
      // Silently ignore tracking failures
    });
  } catch {
    // Silently ignore tracking errors
  }
}

/**
 * Track pageview event
 */
export function trackPageview(slug, pageTitle, pageType) {
  trackAnalyticsEvent({
    eventType: 'pageview',
    slug,
    pageTitle,
    pageType,
  });
}

/**
 * Track click event
 */
export function trackClick(slug, target, action, metadata = {}) {
  trackAnalyticsEvent({
    eventType: 'click',
    slug,
    target,
    action,
    metadata,
  });
}

/**
 * Track scroll depth
 */
export function trackScrollDepth(slug, depth) {
  trackAnalyticsEvent({
    eventType: 'engagement',
    slug,
    action: 'scroll',
    value: depth,
  });
}

/**
 * Track time on page
 */
export function trackTimeOnPage(slug, timeMs) {
  trackAnalyticsEvent({
    eventType: 'engagement',
    slug,
    action: 'time_on_page',
    timeOnPage: timeMs,
  });
}

/**
 * Track conversion event
 */
export function trackConversion(slug, action, metadata = {}) {
  trackAnalyticsEvent({
    eventType: 'conversion',
    slug,
    action,
    metadata,
  });
}

/**
 * Track feedback event
 */
export function trackFeedback(slug, rating, comment) {
  trackAnalyticsEvent({
    eventType: 'feedback',
    slug,
    value: rating,
    metadata: { comment },
  });
}

/**
 * Initialize automatic analytics tracking for a page
 */
export function initAnalytics(options = {}) {
  const {
    slug = window.location.pathname.replace(/^\//, '') || 'home',
    pageTitle = document.title,
    pageType = 'generated',
  } = options;

  // Track pageview
  trackPageview(slug, pageTitle, pageType);

  // Track time on page
  const pageStartTime = Date.now();
  let timeTracked = false;

  // Send time on page when user leaves
  const trackTime = () => {
    if (!timeTracked) {
      timeTracked = true;
      trackTimeOnPage(slug, Date.now() - pageStartTime);
    }
  };

  window.addEventListener('beforeunload', trackTime);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      trackTime();
    }
  });

  // Track scroll depth
  let maxScrollDepth = 0;
  let scrollTimeout = null;
  const scrollThresholds = [25, 50, 75, 90, 100];
  const trackedThresholds = new Set();

  const trackScroll = () => {
    const scrollHeight = document.documentElement.scrollHeight - window.innerHeight;
    if (scrollHeight <= 0) return;

    const currentDepth = Math.round((window.scrollY / scrollHeight) * 100);
    if (currentDepth > maxScrollDepth) {
      maxScrollDepth = currentDepth;

      // Track when crossing thresholds
      for (const threshold of scrollThresholds) {
        if (currentDepth >= threshold && !trackedThresholds.has(threshold)) {
          trackedThresholds.add(threshold);
          trackScrollDepth(slug, threshold);
        }
      }
    }
  };

  window.addEventListener('scroll', () => {
    if (scrollTimeout) clearTimeout(scrollTimeout);
    scrollTimeout = setTimeout(trackScroll, 100);
  }, { passive: true });

  // Track clicks on interactive elements
  document.addEventListener('click', (e) => {
    const target = e.target.closest('a, button, [role="button"]');
    if (!target) return;

    let action = 'click';
    let trackTarget = '';

    // Identify click action
    if (target.matches('.publish-btn')) {
      action = 'publish_click';
      trackTarget = 'publish-button';
    } else if (target.matches('a[href*="dyson.com"]')) {
      action = 'product_link';
      trackTarget = target.href;
    } else if (target.matches('.accordion-trigger')) {
      action = 'accordion_toggle';
      trackTarget = target.textContent.slice(0, 50);
    } else if (target.matches('.carousel-control')) {
      action = 'carousel_nav';
      trackTarget = target.classList.contains('next') ? 'next' : 'prev';
    } else if (target.matches('a, button')) {
      action = 'navigation';
      trackTarget = target.textContent?.slice(0, 50) || target.className;
    }

    trackClick(slug, trackTarget, action);
  });

  // Track conversions
  document.addEventListener('conversion', (e) => {
    trackConversion(slug, e.detail?.action || 'unknown', e.detail?.metadata);
  });

  return {
    trackClick: (target, action, metadata) => trackClick(slug, target, action, metadata),
    trackConversion: (action, metadata) => trackConversion(slug, action, metadata),
    trackFeedback: (rating, comment) => trackFeedback(slug, rating, comment),
  };
}

// =========================================
// Auto-initialization
// =========================================

// Auto-initialize if DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    initQueryForm('.query-form', '.generated-content');
    initSearchSuggestions('.query-form input[type="text"]');
    // Initialize analytics for generated pages
    if (window.location.pathname.startsWith('/generated/')) {
      initAnalytics();
    }
  });
} else {
  initQueryForm('.query-form', '.generated-content');
  initSearchSuggestions('.query-form input[type="text"]');
  // Initialize analytics for generated pages
  if (window.location.pathname.startsWith('/generated/')) {
    initAnalytics();
  }
}
