/**
 * Generative Client for Dyson
 * Handles SSE streaming for AI-generated pages with reconnection support
 * Includes analytics tracking for self-improvement system
 * Supports conversational refinement and intelligent adaptation
 */

import blockTransitions from './block-transitions.js';
import engagementSystem from './engagement-tracker.js';

const API_BASE = 'https://generative-dyson-api.paolo-moz.workers.dev';
const ANALYTICS_BASE = 'https://generative-dyson-analytics.paolo-moz.workers.dev';

// Page state for refinement
let currentPageState = {
  query: '',
  blocks: [],
  generatedAt: null,
};

// Reconnection settings
const MAX_RETRIES = 3;
const RETRY_DELAY_MS = 1000;
const RETRY_BACKOFF_MULTIPLIER = 2;

// Stream timeout settings (detect broken/stalled streams)
const STREAM_TIMEOUT_MS = 60000; // 60 seconds max for any single event
const REASONING_TIMEOUT_MS = 30000; // 30 seconds for reasoning step specifically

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

  // Reset page state for new generation
  currentPageState = {
    query: query,
    blocks: [],
    generatedAt: null,
  };

  // Stop any existing engagement tracking
  engagementSystem.stop();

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
    debug,
    debugPanel,
  });
}

/**
 * Connect to SSE stream with automatic retry on failure
 */
async function connectWithRetry(query, container, shimmer, state, callbacks) {
  const { onProgress, onBlock, onImageReady, onComplete, onError, onDebug, sessionId, debug, debugPanel } = callbacks;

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
 * Connect to SSE stream and process events with timeout detection
 */
async function connectAndStream(query, container, shimmer, state, callbacks) {
  const { onProgress, onBlock, onImageReady, onComplete, onError, onDebug, sessionId, debug, debugPanel } = callbacks;

  // Build URL with resume parameters (preset is determined by worker's MODEL_PRESET env var)
  const url = new URL(`${API_BASE}/api/stream`);
  url.searchParams.set('query', query);
  url.searchParams.set('sessionId', sessionId);
  if (debug) {
    url.searchParams.set('debug', 'true');
  }

  // If resuming, send last event index
  if (state.lastEventIndex > 0) {
    url.searchParams.set('resumeFrom', state.lastEventIndex.toString());
  }

  // Track current stage for timeout handling
  let currentStage = 'connecting';
  let lastEventTime = Date.now();

  // Create AbortController for timeout
  const controller = new AbortController();
  let timeoutId = null;

  // Reset timeout on each event
  const resetTimeout = () => {
    if (timeoutId) clearTimeout(timeoutId);
    lastEventTime = Date.now();

    // Use longer timeout for reasoning stage
    const timeout = currentStage === 'reasoning' ? REASONING_TIMEOUT_MS : STREAM_TIMEOUT_MS;

    timeoutId = setTimeout(() => {
      const elapsed = Date.now() - lastEventTime;
      console.error(`Stream timeout after ${elapsed}ms in stage: ${currentStage}`);
      controller.abort();

      // Show timeout error
      showErrorBlock(container, {
        message: `Stream timed out during ${currentStage} stage (${Math.round(elapsed / 1000)}s)`,
      }, {
        query,
        stage: currentStage,
        onRetry: () => generatePage(query, container, callbacks),
      });
    }, timeout);
  };

  try {
    resetTimeout();

    const response = await fetch(url.toString(), {
      signal: controller.signal,
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => 'Unknown error');
      throw new Error(`HTTP error ${response.status}: ${errorText}`);
    }

    resetTimeout();
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    // Track current event across chunks - SSE events may be split across network chunks
    let currentEvent = null;
    let currentData = '';

    while (true) {
      const { done, value } = await reader.read();

      if (done) {
        // Stream ended - check if it completed properly
        if (!state.completed && state.receivedBlocks.size === 0) {
          throw new Error('Stream ended unexpectedly without any content');
        }
        break;
      }

      // Reset timeout on any data received
      resetTimeout();

      buffer += decoder.decode(value, { stream: true });

      // Process complete events from buffer
      const lines = buffer.split('\n');
      buffer = lines.pop() || ''; // Keep incomplete line in buffer

      for (const line of lines) {
        if (line.startsWith('event: ')) {
          currentEvent = line.slice(7);
        } else if (line.startsWith('data: ')) {
          currentData = line.slice(6);

          if (currentEvent && currentData) {
            try {
              const data = JSON.parse(currentData);

              // Track current stage from progress events
              if (currentEvent === 'progress' && data.step) {
                currentStage = data.step;
              }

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

              // Check if completed or error
              if (currentEvent === 'complete') {
                state.completed = true;
              } else if (currentEvent === 'error') {
                // Stop processing on error event
                if (timeoutId) clearTimeout(timeoutId);
                return;
              }
            } catch (e) {
              console.error('Failed to parse SSE data:', e, currentData);
            }
            currentEvent = null;
            currentData = '';
          }
        }
      }
    }
  } catch (error) {
    if (error.name === 'AbortError') {
      // Timeout was handled, don't re-throw
      return;
    }
    throw error;
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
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
 * Classify error type for appropriate styling
 */
function classifyError(error) {
  const message = String(error?.message || error || '').toLowerCase();

  if (message.includes('timeout') || message.includes('timed out') || message.includes('took too long')) {
    return { type: 'timeout', icon: '⏱️', title: 'Request Timed Out' };
  }
  if (message.includes('network') || message.includes('fetch') || message.includes('connection')) {
    return { type: 'network', icon: '📡', title: 'Connection Error' };
  }
  if (message.includes('500') || message.includes('server')) {
    return { type: 'server', icon: '🔧', title: 'Server Error' };
  }
  if (message.includes('reasoning') || message.includes('llm') || message.includes('ai')) {
    return { type: 'ai', icon: '🤖', title: 'AI Processing Error' };
  }
  return { type: 'general', icon: '⚠️', title: 'Something Went Wrong' };
}

/**
 * Create error block element
 */
function createErrorBlock(error, options = {}) {
  const {
    query = '',
    stage = 'unknown',
    showDetails = true,
    onRetry = null,
    onCancel = null,
  } = options;

  const errorInfo = classifyError(error);
  const errorMessage = String(error?.message || error || 'An unexpected error occurred');

  // User-friendly messages based on error type
  const userMessages = {
    timeout: 'The AI is taking longer than expected to process your request. This can happen with complex queries.',
    network: 'We couldn\'t connect to the server. Please check your internet connection and try again.',
    server: 'Our server is experiencing issues. Our team has been notified.',
    ai: 'The AI had trouble processing your request. Try rephrasing your query.',
    general: 'Something unexpected happened. Please try again.',
  };

  const errorDiv = document.createElement('div');
  errorDiv.className = `generation-error ${errorInfo.type}-error`;

  errorDiv.innerHTML = `
    <div class="error-icon">${errorInfo.icon}</div>
    <h2>${errorInfo.title}</h2>
    <p class="error-message">${userMessages[errorInfo.type]}</p>
    ${showDetails ? `
      <details class="error-details">
        <summary>Technical details</summary>
        <div>
          <strong>Stage:</strong> ${stage}<br>
          <strong>Query:</strong> ${query || 'N/A'}<br>
          <strong>Error:</strong> ${errorMessage}<br>
          <strong>Time:</strong> ${new Date().toLocaleTimeString()}
        </div>
      </details>
    ` : ''}
    <div class="error-actions">
      <button class="retry-btn">Try Again</button>
      <button class="cancel-btn">Start Over</button>
    </div>
  `;

  // Add event handlers
  const retryBtn = errorDiv.querySelector('.retry-btn');
  const cancelBtn = errorDiv.querySelector('.cancel-btn');

  if (onRetry) {
    retryBtn.addEventListener('click', () => {
      errorDiv.remove();
      onRetry();
    });
  } else {
    retryBtn.style.display = 'none';
  }

  if (onCancel) {
    cancelBtn.addEventListener('click', () => {
      errorDiv.remove();
      onCancel();
    });
  } else {
    cancelBtn.addEventListener('click', () => location.reload());
  }

  return errorDiv;
}

/**
 * Show error block in container
 */
function showErrorBlock(container, error, options = {}) {
  // Remove any existing error blocks
  container.querySelectorAll('.generation-error').forEach(el => el.remove());

  // Remove shimmer if present
  const shimmer = container.querySelector('.shimmer-placeholder');
  if (shimmer) shimmer.remove();

  // Create and append error block
  const errorBlock = createErrorBlock(error, options);
  container.appendChild(errorBlock);

  // Clean up generating state
  container.classList.remove('generating');

  return errorBlock;
}

/**
 * Show reconnect UI after max retries
 */
function showReconnectUI(container, query, callbacks) {
  showErrorBlock(container, { message: 'Connection lost after multiple retry attempts' }, {
    query,
    stage: 'connection',
    onRetry: () => generatePage(query, container, callbacks),
    onCancel: () => location.reload(),
  });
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
    .debug-entry-model {
      color: #ce9178;
      font-weight: normal;
      font-size: 10px;
    }
    .debug-entry-logs {
      margin: 4px 0;
      padding: 4px 8px;
      background: #1a1a2e;
      border-radius: 4px;
      font-size: 10px;
      font-family: monospace;
    }
    .debug-log-line {
      color: #8be9fd;
      padding: 1px 0;
      white-space: pre-wrap;
      word-break: break-all;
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
  const duration = typeof data.duration === 'number' ? `${data.duration}ms` : '';

  // Format model info if available
  let modelInfoStr = '';
  if (data.modelInfo) {
    const provider = data.modelInfo.provider || '';
    const model = data.modelInfo.model || '';
    modelInfoStr = `${provider}${model ? ' - ' + model : ''}`;
  }

  const { stage: _, timestamp: __, duration: ___, modelInfo: ____, logs: _____, ...displayData } = data;

  // Format logs if present
  let logsHtml = '';
  if (data.logs && data.logs.length > 0) {
    logsHtml = `<div class="debug-entry-logs">${data.logs.map(l => `<div class="debug-log-line">${l}</div>`).join('')}</div>`;
  }

  entry.innerHTML = `
    <div class="debug-entry-header">
      <span class="debug-entry-stage">${stage.toUpperCase()}${modelInfoStr ? ` <span class="debug-entry-model">(${modelInfoStr})</span>` : ''}${duration ? ` <span class="debug-entry-duration">(${duration})</span>` : ''}</span>
      <span class="debug-entry-time">${timestamp}</span>
    </div>
    ${logsHtml}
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
        // Generate and assign block ID
        const blockId = data.blockId || blockTransitions.generateBlockId(data.type || data.name, data.index);
        blockElement.dataset.blockId = blockId;
        blockElement.dataset.blockType = data.type || data.name;
        blockElement.dataset.density = 'default';

        // Add loading class to images
        blockElement.querySelectorAll('img').forEach(img => {
          img.classList.add('image-loading');
          img.dataset.originalSrc = img.src;
        });

        container.appendChild(blockElement);
        onBlock(data);

        // Track block state for refinement
        currentPageState.blocks.push({
          id: blockId,
          type: data.type || data.name,
          index: data.index,
          productSkus: extractProductSkus(blockElement),
        });

        // If the element is a section wrapper, make it visible and decorate the block inside
        if (blockElement.classList.contains('section')) {
          blockElement.style.display = null; // Make section visible
          blockElement.dataset.sectionStatus = 'loaded';
          // Propagate block ID to section
          blockElement.dataset.blockId = blockId;
          blockElement.dataset.blockType = data.type || data.name;
          const block = blockElement.querySelector('.block');
          if (block && window.decorateBlock) {
            window.decorateBlock(block);
          }
        }
        // NOTE: Do NOT call decorateBlock on dynamically generated blocks.
        // The streamed blocks are already fully rendered HTML, and calling decorateBlock
        // would run the EDS block decorator which expects a table-like structure,
        // destroying the pre-rendered content (e.g., product-cards decorator clears innerHTML).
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

      // Update page state
      currentPageState.generatedAt = new Date().toISOString();

      // Show publish button
      showPublishButton(container, {
        title: data.title,
        description: data.description,
        slug: data.slug || window.location.pathname.replace(/^\//, ''),
      });

      // Show refinement bar for conversational updates
      showRefinementBar(container, currentPageState.query, data);

      // Start engagement tracking
      engagementSystem.start(container);

      // Setup frustration response
      engagementSystem.sentiment.on('frustration', handleFrustration);
      engagementSystem.tracker.on('interest', handleInterest);

      // Start predictive pre-loading in background
      initPredictiveLoading();
      break;

    case 'error':
      console.error('Generation error:', data);
      // Mark as completed to stop retry loop - errors should not trigger retries
      state.completed = true;
      // Show error block in container
      showErrorBlock(container, data, {
        query: currentPageState.query,
        stage: data.stage || 'generation',
        onRetry: () => {
          // Re-trigger generation
          const form = document.querySelector('.query-form');
          if (form) {
            form.dispatchEvent(new Event('submit'));
          } else {
            location.reload();
          }
        },
      });
      onError(data);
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
// Refinement System
// =========================================

/**
 * Extract product SKUs from a block element
 */
function extractProductSkus(block) {
  const skus = [];
  block.querySelectorAll('[data-product-sku]').forEach((el) => {
    if (el.dataset.productSku) {
      skus.push(el.dataset.productSku);
    }
  });
  return skus;
}

/**
 * Show refinement bar after generation completes
 */
function showRefinementBar(container, query, generationData) {
  // Remove existing refinement bar if any
  const existing = container.parentElement?.querySelector('.refine-bar');
  if (existing) existing.remove();

  const refineBar = document.createElement('div');
  refineBar.className = 'refine-bar';
  refineBar.innerHTML = `
    <form class="refine-form">
      <input type="text" placeholder="Refine: e.g., 'only cordless' or 'under £400'" autocomplete="off" />
      <button type="submit">Refine</button>
    </form>
    <div class="refine-suggestions">
      ${generateSmartSuggestions(currentPageState)}
    </div>
    <div class="refine-status"></div>
  `;

  // Insert after container
  container.parentElement.appendChild(refineBar);

  // Handle form submission
  const form = refineBar.querySelector('.refine-form');
  const input = form.querySelector('input');
  const statusEl = refineBar.querySelector('.refine-status');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const refinement = input.value.trim();
    if (!refinement) return;

    await processRefinement(container, refinement, statusEl);
    input.value = '';
  });

  // Handle suggestion clicks
  refineBar.querySelectorAll('.refine-suggestions button').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const refinement = btn.dataset.refine;
      if (refinement) {
        await processRefinement(container, refinement, statusEl);
      }
    });
  });
}

/**
 * Generate smart suggestions based on current page content
 */
function generateSmartSuggestions(pageState) {
  const suggestions = [];
  const hasProducts = pageState.blocks.some(b =>
    ['product-cards', 'product-detail-cards', 'product-recommendation'].includes(b.type)
  );
  const hasComparison = pageState.blocks.some(b => b.type === 'comparison-table');
  const productCount = pageState.blocks.filter(b => b.productSkus?.length).reduce((sum, b) => sum + (b.productSkus?.length || 0), 0);

  if (hasProducts) {
    suggestions.push({ text: 'Only cordless', type: 'filter' });
    suggestions.push({ text: 'Under £400', type: 'filter' });
    suggestions.push({ text: 'Cheapest first', type: 'sort' });
  }

  if (productCount > 2 && !hasComparison) {
    suggestions.push({ text: 'Compare top 2', type: 'compare' });
  }

  if (productCount > 3) {
    suggestions.push({ text: 'Just the top 3', type: 'filter' });
  }

  return suggestions.map(s =>
    `<button data-refine="${s.text}" data-type="${s.type}">${s.text}</button>`
  ).join('');
}

/**
 * Process a refinement query
 */
async function processRefinement(container, refinement, statusEl) {
  const sessionId = getOrCreateSessionId();

  statusEl.innerHTML = '<span class="spinner"></span> Refining your results...';
  statusEl.classList.add('refining');

  // Mark affected blocks
  blockTransitions.markAffectedBlocks(currentPageState.blocks.map(b => b.id));

  try {
    const response = await fetch(`${API_BASE}/api/refine`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId,
        query: refinement,
        currentBlocks: currentPageState.blocks,
        previousQuery: currentPageState.query,
      }),
    });

    if (!response.ok) {
      throw new Error(`Refinement failed: ${response.status}`);
    }

    // Process SSE stream
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      let currentEvent = null;
      for (const line of lines) {
        if (line.startsWith('event: ')) {
          currentEvent = line.slice(7);
        } else if (line.startsWith('data: ') && currentEvent) {
          const data = JSON.parse(line.slice(6));
          handleRefinementEvent(currentEvent, data, container, statusEl);
          currentEvent = null;
        }
      }
    }
  } catch (error) {
    console.error('Refinement error:', error);
    statusEl.textContent = `Error: ${error.message}`;
    statusEl.classList.remove('refining');
  }
}

/**
 * Handle refinement SSE events
 */
function handleRefinementEvent(event, data, container, statusEl) {
  switch (event) {
    case 'refinement-start':
      statusEl.innerHTML = `<span class="spinner"></span> ${data.message}`;
      blockTransitions.highlightBlocks(data.affectedBlocks);
      break;

    case 'block-update':
      blockTransitions.updateBlock(data.blockId, data.html, data.transition);
      break;

    case 'block-remove':
      blockTransitions.removeBlock(data.blockId, data.transition);
      // Update page state
      currentPageState.blocks = currentPageState.blocks.filter(b => b.id !== data.blockId);
      break;

    case 'refinement-classification':
      console.log('Refinement classified:', data);
      break;

    case 'refinement-complete':
      statusEl.textContent = '';
      statusEl.classList.remove('refining');
      // Clear affected markers
      document.querySelectorAll('.refinement-affected').forEach(el => {
        el.classList.remove('refinement-affected');
      });
      break;

    case 'error':
      statusEl.textContent = `Error: ${data.message}`;
      statusEl.classList.remove('refining');
      break;
  }
}

// =========================================
// Intelligent Adaptation
// =========================================

/**
 * Handle frustration detection
 */
function handleFrustration(data) {
  console.log('Frustration detected:', data);

  // Option 1: Inject help block
  injectHelpBlock();

  // Option 2: Simplify blocks
  document.querySelectorAll('[data-block-id]').forEach(block => {
    blockTransitions.setBlockDensity(block.dataset.blockId, 'summary');
  });
}

/**
 * Handle interest signal for a block
 */
function handleInterest(data) {
  console.log('Interest detected:', data);

  // Expand the block the user is interested in
  if (data.blockId) {
    blockTransitions.setBlockDensity(data.blockId, 'expanded');
  }
}

/**
 * Inject help block when user seems frustrated
 */
function injectHelpBlock() {
  // Check if help block already exists
  if (document.querySelector('.support-triage-injected')) return;

  const container = document.querySelector('.generated-content');
  if (!container) return;

  const helpBlock = document.createElement('div');
  helpBlock.className = 'support-triage-injected';
  helpBlock.innerHTML = `
    <h3>Having trouble finding what you need?</h3>
    <div class="support-triage-options">
      <button class="support-triage-option" data-action="help-choosing">
        <span class="icon">🎯</span>
        <span class="text">I need help choosing</span>
      </button>
      <button class="support-triage-option" data-action="specific-requirements">
        <span class="icon">📋</span>
        <span class="text">I have specific requirements</span>
      </button>
      <button class="support-triage-option" data-action="talk-expert">
        <span class="icon">💬</span>
        <span class="text">Talk to an expert</span>
      </button>
    </div>
  `;

  // Insert after first block
  const firstBlock = container.querySelector('[data-block-id]');
  if (firstBlock) {
    firstBlock.parentElement.insertBefore(helpBlock, firstBlock.nextSibling);
  } else {
    container.prepend(helpBlock);
  }

  // Handle option clicks
  helpBlock.querySelectorAll('.support-triage-option').forEach(btn => {
    btn.addEventListener('click', () => {
      const action = btn.dataset.action;
      handleHelpAction(action, container);
      helpBlock.remove();
    });
  });
}

/**
 * Handle help action selection
 */
function handleHelpAction(action, container) {
  const refineInput = document.querySelector('.refine-form input');

  switch (action) {
    case 'help-choosing':
      showClarifyingQuestions(container, [
        'Are you looking for corded or cordless?',
        "What's your main cleaning challenge?",
        'Do you have a budget in mind?',
      ]);
      break;
    case 'specific-requirements':
      if (refineInput) {
        refineInput.value = 'I need a vacuum that ';
        refineInput.focus();
      }
      break;
    case 'talk-expert':
      window.open('https://www.dyson.co.uk/contact-us', '_blank');
      break;
  }
}

/**
 * Show clarifying questions
 */
function showClarifyingQuestions(container, questions) {
  const existing = container.querySelector('.clarifying-questions');
  if (existing) existing.remove();

  const questionsBlock = document.createElement('div');
  questionsBlock.className = 'clarifying-questions';
  questionsBlock.innerHTML = `
    <h4>Let me help narrow things down:</h4>
    <ul>
      ${questions.map(q => `<li data-question="${q}">${q}</li>`).join('')}
    </ul>
  `;

  // Insert at top
  container.prepend(questionsBlock);

  // Handle question clicks
  questionsBlock.querySelectorAll('li').forEach(li => {
    li.addEventListener('click', () => {
      const question = li.dataset.question;
      const statusEl = document.querySelector('.refine-status');
      processRefinement(container, question, statusEl);
      questionsBlock.remove();
    });
  });
}

// =========================================
// Predictive Pre-loading
// =========================================

// Prediction cache
const predictionCache = new Map();
const PREDICTION_CACHE_TTL = 5 * 60 * 1000; // 5 minutes

/**
 * Fetch and cache predictions after page generation
 */
async function fetchPredictions() {
  const sessionId = getOrCreateSessionId();

  try {
    const response = await fetch(`${API_BASE}/api/predict?sessionId=${sessionId}`);
    if (!response.ok) return [];

    const data = await response.json();
    return data.predictions || [];
  } catch (error) {
    console.error('Failed to fetch predictions:', error);
    return [];
  }
}

/**
 * Pre-load predicted pages in background
 */
async function preloadPredictions(predictions) {
  const sessionId = getOrCreateSessionId();

  for (const prediction of predictions.filter(p => p.confidence > 0.6)) {
    // Skip if already cached
    if (predictionCache.has(prediction.query)) {
      continue;
    }

    try {
      // Fetch classification info for caching
      const response = await fetch(
        `${API_BASE}/api/prerender?query=${encodeURIComponent(prediction.query)}&sessionId=${sessionId}`
      );
      const data = await response.json();

      // Cache the result
      predictionCache.set(prediction.query, {
        ...data,
        cachedAt: Date.now(),
      });

      console.log(`Pre-loaded: ${prediction.query} (confidence: ${prediction.confidence})`);
    } catch {
      // Silently fail - preloading is best-effort
    }
  }
}

/**
 * Check if a query matches cached predictions
 */
function checkPredictionCache(query) {
  const normalizedQuery = query.toLowerCase().trim();

  // Check exact match
  if (predictionCache.has(normalizedQuery)) {
    const cached = predictionCache.get(normalizedQuery);
    if (Date.now() - cached.cachedAt < PREDICTION_CACHE_TTL) {
      return cached;
    }
    predictionCache.delete(normalizedQuery);
  }

  // Check partial matches
  for (const [key, cached] of predictionCache.entries()) {
    if (normalizedQuery.includes(key) || key.includes(normalizedQuery)) {
      if (Date.now() - cached.cachedAt < PREDICTION_CACHE_TTL) {
        return cached;
      }
      predictionCache.delete(key);
    }
  }

  return null;
}

/**
 * Clear expired cache entries
 */
function cleanPredictionCache() {
  const now = Date.now();
  for (const [key, value] of predictionCache.entries()) {
    if (now - value.cachedAt > PREDICTION_CACHE_TTL) {
      predictionCache.delete(key);
    }
  }
}

// Clean cache periodically
setInterval(cleanPredictionCache, 60000);

/**
 * Initialize predictive loading after page complete
 */
async function initPredictiveLoading() {
  // Wait a bit for user to start reading
  await new Promise(resolve => setTimeout(resolve, 2000));

  // Fetch predictions
  const predictions = await fetchPredictions();

  if (predictions.length > 0) {
    console.log('Predictions:', predictions);

    // Pre-load high confidence predictions
    await preloadPredictions(predictions);
  }
}

// Export for use in generation complete handler
export { initPredictiveLoading, checkPredictionCache };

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
