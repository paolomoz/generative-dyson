/**
 * Engagement Tracker for Dyson
 * Tracks user engagement signals for intelligent adaptation
 * Detects interest, frustration, and engagement patterns
 */

// ============================================
// Types and Constants
// ============================================

const HOVER_INTEREST_THRESHOLD = 2000; // 2 seconds
const SCROLL_PAUSE_THRESHOLD = 1500;   // 1.5 seconds
const RAPID_SCROLL_THRESHOLD = 100;    // 100ms between scrolls = rapid
const FRUSTRATION_WINDOW = 30000;      // 30 seconds
const REVISIT_COOLDOWN = 5000;         // 5 seconds before revisit counts

// ============================================
// Event Emitter
// ============================================

class EventEmitter {
  constructor() {
    this.listeners = {};
  }

  on(event, callback) {
    if (!this.listeners[event]) {
      this.listeners[event] = [];
    }
    this.listeners[event].push(callback);
    return () => this.off(event, callback);
  }

  off(event, callback) {
    if (!this.listeners[event]) return;
    this.listeners[event] = this.listeners[event].filter(cb => cb !== callback);
  }

  emit(event, data) {
    if (!this.listeners[event]) return;
    this.listeners[event].forEach(callback => {
      try {
        callback(data);
      } catch (e) {
        console.error('Engagement tracker callback error:', e);
      }
    });
  }
}

// ============================================
// Engagement Tracker
// ============================================

class EngagementTracker extends EventEmitter {
  constructor() {
    super();

    this.hoverTimers = new Map();
    this.scrollPauseTimer = null;
    this.lastScrollTime = 0;
    this.scrollDirection = null;
    this.viewedBlocks = new Set();
    this.blockViewTimes = new Map();
    this.signals = [];

    this.isTracking = false;
    this.container = null;
  }

  /**
   * Start tracking engagement on a container
   * @param {HTMLElement} container - Container to track
   */
  start(container) {
    if (this.isTracking) {
      this.stop();
    }

    this.container = container;
    this.isTracking = true;

    this.setupHoverTracking();
    this.setupScrollTracking();
    this.setupVisibilityTracking();

    // Initial visibility check
    this.checkVisibleBlocks();
  }

  /**
   * Stop tracking
   */
  stop() {
    this.isTracking = false;

    // Clear timers
    this.hoverTimers.forEach(timer => clearTimeout(timer));
    this.hoverTimers.clear();

    if (this.scrollPauseTimer) {
      clearTimeout(this.scrollPauseTimer);
      this.scrollPauseTimer = null;
    }

    // Remove event listeners
    if (this.boundHandlers) {
      window.removeEventListener('scroll', this.boundHandlers.scroll);
      if (this.container) {
        this.container.removeEventListener('mouseenter', this.boundHandlers.mouseEnter, true);
        this.container.removeEventListener('mouseleave', this.boundHandlers.mouseLeave, true);
      }
    }

    this.container = null;
  }

  /**
   * Setup hover tracking for blocks
   */
  setupHoverTracking() {
    this.boundHandlers = this.boundHandlers || {};

    this.boundHandlers.mouseEnter = (e) => {
      const block = e.target.closest('[data-block-id]');
      if (!block) return;

      const blockId = block.dataset.blockId;
      const startTime = Date.now();

      // Start timer for interest detection
      const timer = setTimeout(() => {
        const duration = Date.now() - startTime;
        this.trackSignal({
          type: 'hover',
          blockId,
          duration,
        });

        // Emit interest event if threshold met
        if (duration >= HOVER_INTEREST_THRESHOLD) {
          this.emit('interest', {
            blockId,
            signal: 'hover',
            duration,
          });
        }
      }, HOVER_INTEREST_THRESHOLD);

      this.hoverTimers.set(blockId, { timer, startTime });
    };

    this.boundHandlers.mouseLeave = (e) => {
      const block = e.target.closest('[data-block-id]');
      if (!block) return;

      const blockId = block.dataset.blockId;
      const timerData = this.hoverTimers.get(blockId);

      if (timerData) {
        clearTimeout(timerData.timer);
        this.hoverTimers.delete(blockId);

        // Track short hovers too
        const duration = Date.now() - timerData.startTime;
        if (duration >= 500) { // At least 500ms hover
          this.trackSignal({
            type: 'hover',
            blockId,
            duration,
          });
        }
      }
    };

    this.container.addEventListener('mouseenter', this.boundHandlers.mouseEnter, true);
    this.container.addEventListener('mouseleave', this.boundHandlers.mouseLeave, true);
  }

  /**
   * Setup scroll tracking
   */
  setupScrollTracking() {
    let lastScrollTop = window.scrollY;
    let rapidScrollCount = 0;
    let lastRapidScrollTime = 0;

    this.boundHandlers.scroll = () => {
      const now = Date.now();
      const currentScrollTop = window.scrollY;
      const timeSinceLastScroll = now - this.lastScrollTime;

      // Detect scroll direction change
      const newDirection = currentScrollTop > lastScrollTop ? 'down' : 'up';
      if (this.scrollDirection && this.scrollDirection !== newDirection) {
        this.trackSignal({
          type: 'scroll-direction-change',
          from: this.scrollDirection,
          to: newDirection,
        });

        // Detect scroll-back behavior (potential frustration signal)
        if (newDirection === 'up') {
          this.trackSignal({
            type: 'scroll-back',
          });
        }
      }
      this.scrollDirection = newDirection;

      // Detect rapid scrolling (frustration signal)
      if (timeSinceLastScroll < RAPID_SCROLL_THRESHOLD) {
        rapidScrollCount++;
        if (now - lastRapidScrollTime < 2000 && rapidScrollCount >= 3) {
          this.trackSignal({
            type: 'rapid-scroll',
            count: rapidScrollCount,
          });
          rapidScrollCount = 0;
        }
        lastRapidScrollTime = now;
      } else {
        rapidScrollCount = 0;
      }

      // Clear existing pause timer
      if (this.scrollPauseTimer) {
        clearTimeout(this.scrollPauseTimer);
      }

      // Set new pause timer
      this.scrollPauseTimer = setTimeout(() => {
        this.checkScrollPause();
      }, SCROLL_PAUSE_THRESHOLD);

      this.lastScrollTime = now;
      lastScrollTop = currentScrollTop;

      // Check visible blocks
      this.checkVisibleBlocks();
    };

    window.addEventListener('scroll', this.boundHandlers.scroll, { passive: true });
  }

  /**
   * Setup visibility tracking with IntersectionObserver
   */
  setupVisibilityTracking() {
    this.observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const blockId = entry.target.dataset.blockId;
          if (!blockId) return;

          if (entry.isIntersecting) {
            // Block became visible
            if (!this.blockViewTimes.has(blockId)) {
              this.blockViewTimes.set(blockId, Date.now());
            }

            // Check for revisit
            if (this.viewedBlocks.has(blockId)) {
              const lastViewTime = this.blockViewTimes.get(blockId);
              if (Date.now() - lastViewTime > REVISIT_COOLDOWN) {
                this.trackSignal({
                  type: 'revisit',
                  blockId,
                });
                this.emit('interest', {
                  blockId,
                  signal: 'revisit',
                });
              }
            }
          } else {
            // Block left viewport
            if (this.blockViewTimes.has(blockId)) {
              const viewDuration = Date.now() - this.blockViewTimes.get(blockId);
              if (viewDuration > 1000) {
                this.viewedBlocks.add(blockId);
                this.trackSignal({
                  type: 'view',
                  blockId,
                  duration: viewDuration,
                });
              }
            }
          }
        });
      },
      {
        threshold: [0.5], // Block is 50% visible
        rootMargin: '0px',
      }
    );

    // Observe all blocks
    this.container.querySelectorAll('[data-block-id]').forEach((block) => {
      this.observer.observe(block);
    });
  }

  /**
   * Check for scroll pause on visible block
   */
  checkScrollPause() {
    const viewportHeight = window.innerHeight;
    const viewportCenter = window.scrollY + viewportHeight / 2;

    // Find block at viewport center
    const blocks = this.container.querySelectorAll('[data-block-id]');
    let pausedBlock = null;

    blocks.forEach((block) => {
      const rect = block.getBoundingClientRect();
      const blockCenter = window.scrollY + rect.top + rect.height / 2;

      if (Math.abs(blockCenter - viewportCenter) < viewportHeight / 4) {
        pausedBlock = block;
      }
    });

    if (pausedBlock) {
      const blockId = pausedBlock.dataset.blockId;
      this.trackSignal({
        type: 'scroll-pause',
        blockId,
      });

      this.emit('interest', {
        blockId,
        signal: 'scroll-pause',
      });
    }
  }

  /**
   * Check which blocks are currently visible
   */
  checkVisibleBlocks() {
    const viewportTop = window.scrollY;
    const viewportBottom = viewportTop + window.innerHeight;

    this.container.querySelectorAll('[data-block-id]').forEach((block) => {
      const rect = block.getBoundingClientRect();
      const blockTop = viewportTop + rect.top;
      const blockBottom = blockTop + rect.height;

      const isVisible =
        blockTop < viewportBottom && blockBottom > viewportTop;

      if (isVisible && !block.classList.contains('in-viewport')) {
        block.classList.add('in-viewport');
      } else if (!isVisible && block.classList.contains('in-viewport')) {
        block.classList.remove('in-viewport');
      }
    });
  }

  /**
   * Track a signal
   * @param {Object} signal - Signal data
   */
  trackSignal(signal) {
    const enrichedSignal = {
      ...signal,
      timestamp: Date.now(),
    };

    this.signals.push(enrichedSignal);

    // Keep only signals from last 60 seconds
    const cutoff = Date.now() - 60000;
    this.signals = this.signals.filter((s) => s.timestamp > cutoff);

    // Emit signal event
    this.emit('signal', enrichedSignal);

    // Analyze for patterns
    this.analyzePatterns();
  }

  /**
   * Analyze signals for patterns
   */
  analyzePatterns() {
    const recent = this.signals.filter(
      (s) => Date.now() - s.timestamp < FRUSTRATION_WINDOW
    );

    // Frustration detection
    const rapidScrolls = recent.filter((s) => s.type === 'rapid-scroll').length;
    const scrollBacks = recent.filter((s) => s.type === 'scroll-back').length;
    const directionChanges = recent.filter((s) => s.type === 'scroll-direction-change').length;

    if (rapidScrolls > 3 || scrollBacks > 3 || directionChanges > 6) {
      this.emit('frustration-detected', {
        rapidScrolls,
        scrollBacks,
        directionChanges,
        signals: recent,
      });
    }

    // High engagement detection
    const hovers = recent.filter((s) => s.type === 'hover' && s.duration > HOVER_INTEREST_THRESHOLD);
    const revisits = recent.filter((s) => s.type === 'revisit');

    if (hovers.length > 2 || revisits.length > 2) {
      this.emit('high-engagement', {
        hovers: hovers.length,
        revisits: revisits.length,
        signals: recent,
      });
    }
  }

  /**
   * Get engagement summary
   * @returns {Object} Engagement summary
   */
  getSummary() {
    return {
      signalCount: this.signals.length,
      viewedBlocks: this.viewedBlocks.size,
      recentSignals: this.signals.filter((s) => Date.now() - s.timestamp < 30000),
    };
  }

  /**
   * Reset tracking state
   */
  reset() {
    this.signals = [];
    this.viewedBlocks.clear();
    this.blockViewTimes.clear();
  }
}

// ============================================
// Sentiment Detector
// ============================================

class SentimentDetector extends EventEmitter {
  constructor(engagementTracker) {
    super();

    this.tracker = engagementTracker;
    this.frustrationLevel = 0;
    this.engagementLevel = 0;

    // Listen to engagement tracker events
    this.tracker.on('signal', (signal) => this.processSignal(signal));
    this.tracker.on('frustration-detected', (data) => this.handleFrustration(data));
    this.tracker.on('high-engagement', (data) => this.handleHighEngagement(data));
  }

  /**
   * Process a signal and update sentiment scores
   */
  processSignal(signal) {
    switch (signal.type) {
      case 'rapid-scroll':
        this.frustrationLevel = Math.min(1, this.frustrationLevel + 0.2);
        break;
      case 'scroll-back':
        this.frustrationLevel = Math.min(1, this.frustrationLevel + 0.1);
        break;
      case 'hover':
        if (signal.duration > HOVER_INTEREST_THRESHOLD) {
          this.engagementLevel = Math.min(1, this.engagementLevel + 0.15);
          this.frustrationLevel = Math.max(0, this.frustrationLevel - 0.1);
        }
        break;
      case 'revisit':
        this.engagementLevel = Math.min(1, this.engagementLevel + 0.1);
        break;
      case 'view':
        if (signal.duration > 3000) {
          this.engagementLevel = Math.min(1, this.engagementLevel + 0.05);
        }
        break;
    }

    // Decay over time
    this.frustrationLevel = Math.max(0, this.frustrationLevel - 0.01);
    this.engagementLevel = Math.max(0, this.engagementLevel - 0.005);
  }

  /**
   * Handle frustration detection
   */
  handleFrustration(data) {
    this.frustrationLevel = Math.min(1, this.frustrationLevel + 0.3);
    this.emit('frustration', {
      level: this.frustrationLevel,
      ...data,
    });
  }

  /**
   * Handle high engagement
   */
  handleHighEngagement(data) {
    this.engagementLevel = Math.min(1, this.engagementLevel + 0.2);
    this.emit('engaged', {
      level: this.engagementLevel,
      ...data,
    });
  }

  /**
   * Get current sentiment
   * @returns {Object} Current sentiment state
   */
  getSentiment() {
    return {
      frustration: this.frustrationLevel,
      engagement: this.engagementLevel,
      state: this.frustrationLevel > 0.5
        ? 'frustrated'
        : this.engagementLevel > 0.5
          ? 'engaged'
          : 'neutral',
    };
  }

  /**
   * Reset sentiment scores
   */
  reset() {
    this.frustrationLevel = 0;
    this.engagementLevel = 0;
  }
}

// ============================================
// Export
// ============================================

// Create singleton instances
const engagementTracker = new EngagementTracker();
const sentimentDetector = new SentimentDetector(engagementTracker);

export {
  EngagementTracker,
  SentimentDetector,
  engagementTracker,
  sentimentDetector,
};

export default {
  tracker: engagementTracker,
  sentiment: sentimentDetector,
  start: (container) => engagementTracker.start(container),
  stop: () => engagementTracker.stop(),
  getSentiment: () => sentimentDetector.getSentiment(),
};
