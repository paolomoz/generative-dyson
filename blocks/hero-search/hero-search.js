/**
 * Hero Search Block
 * Main entry point for the generative Dyson website
 */

import { generatePage, initSearchSuggestions } from '../../scripts/generative.js';

/**
 * Create debug toggle button
 */
function createDebugToggle() {
  const urlParams = new URLSearchParams(window.location.search);
  const isDebugOn = urlParams.get('debug') === 'true';

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = `debug-toggle ${isDebugOn ? 'active' : ''}`;
  toggle.innerHTML = `
    <span class="debug-toggle-icon">${isDebugOn ? '🐛' : '🔍'}</span>
    <span class="debug-toggle-label">${isDebugOn ? 'Debug ON' : 'Debug OFF'}</span>
  `;
  toggle.title = isDebugOn ? 'Click to disable debug mode' : 'Click to enable debug mode';

  toggle.addEventListener('click', () => {
    const url = new URL(window.location.href);
    if (isDebugOn) {
      url.searchParams.delete('debug');
    } else {
      url.searchParams.set('debug', 'true');
    }
    window.location.href = url.toString();
  });

  // Add styles
  if (!document.getElementById('debug-toggle-styles')) {
    const style = document.createElement('style');
    style.id = 'debug-toggle-styles';
    style.textContent = `
      .debug-toggle {
        position: absolute;
        right: 8px;
        top: 50%;
        transform: translateY(-50%);
        display: flex;
        align-items: center;
        gap: 4px;
        padding: 4px 10px;
        border: 1px solid #ccc;
        border-radius: 16px;
        background: #f5f5f5;
        font-size: 12px;
        cursor: pointer;
        transition: all 0.2s ease;
        z-index: 10;
      }
      .debug-toggle:hover {
        background: #e5e5e5;
        border-color: #999;
      }
      .debug-toggle.active {
        background: #c6f6d5;
        border-color: #38a169;
        color: #22543d;
      }
      .debug-toggle.active:hover {
        background: #9ae6b4;
      }
      .debug-toggle-icon {
        font-size: 14px;
      }
      .debug-toggle-label {
        font-weight: 500;
      }
      .search-input-wrapper {
        position: relative;
      }
      .search-input-wrapper input {
        padding-right: 110px;
      }
    `;
    document.head.appendChild(style);
  }

  return toggle;
}

export default function decorate(block) {
  // Extract content from the block
  const rows = [...block.querySelectorAll(':scope > div')];
  const title = rows[0]?.textContent?.trim() || 'Find Your Perfect Dyson';
  const subtitle = rows[1]?.textContent?.trim() || 'AI-powered recommendations tailored to your needs';

  // Check if dark variant (for icon support)
  const isDark = block.classList.contains('dark')
    || block.closest('.section')?.classList.contains('dark');

  // Build the hero search UI
  block.innerHTML = `
    <div class="hero-search-container">
      <div class="hero-content">
        ${isDark ? `
        <div class="hero-icon">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z"/>
          </svg>
        </div>
        ` : ''}
        <h1 class="hero-title">${title}</h1>
        <p class="hero-subtitle">${subtitle}</p>

        <form class="query-form" autocomplete="off">
          <div class="search-input-wrapper">
            <input
              type="text"
              name="query"
              placeholder="What are you looking for?"
              aria-label="Search query"
              required
            >
          </div>
          <div class="search-suggestions"></div>
          <button type="submit" class="search-btn" aria-label="Find your match">
            <span class="btn-text">Find My Match</span>
          </button>
        </form>

        <div class="quick-prompts">
          <span class="quick-label">Try:</span>
          <button type="button" class="quick-prompt" data-query="Best vacuum for pet hair">Pet hair vacuum</button>
          <button type="button" class="quick-prompt" data-query="Compare Dyson V15 vs Gen5 Detect">V15 vs Gen5</button>
          <button type="button" class="quick-prompt" data-query="Air purifier for allergies">Allergy relief</button>
          <button type="button" class="quick-prompt" data-query="Best Dyson hair dryer">Hair styling</button>
        </div>
      </div>

      <div class="hero-visual">
        <div class="product-showcase">
          <img src="/icons/dyson-products-hero.svg" alt="Dyson Products" loading="eager">
        </div>
      </div>
    </div>

    <div class="generated-content"></div>
  `;

  // Initialize search functionality
  const form = block.querySelector('.query-form');
  const input = form.querySelector('input[name="query"]');
  const container = block.querySelector('.generated-content');

  // Add debug toggle if 'query' param exists (dev mode)
  const urlParams = new URLSearchParams(window.location.search);
  if (urlParams.has('query')) {
    const debugToggle = createDebugToggle();
    form.querySelector('.search-input-wrapper').appendChild(debugToggle);
  }

  // Initialize suggestions
  initSearchSuggestions(input);

  // Quick prompt buttons
  block.querySelectorAll('.quick-prompt').forEach((btn) => {
    btn.addEventListener('click', () => {
      input.value = btn.dataset.query;
      form.dispatchEvent(new Event('submit'));
    });
  });

  // Form submission
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const query = input.value.trim();
    if (!query) return;

    // Get preset from URL (or use default)
    const urlParams = new URLSearchParams(window.location.search);
    const preset = urlParams.get('preset') || 'production';

    // Update URL with query and preset
    const url = new URL(window.location.href);
    url.searchParams.set('q', query);
    if (preset && preset !== 'production') {
      url.searchParams.set('preset', preset);
    }
    window.history.pushState({}, '', url);

    // Hide hero, show generation
    block.querySelector('.hero-search-container').classList.add('minimized');
    container.classList.add('active');

    // Generate page
    await generatePage(query, container, {
      preset,
      onProgress: (data) => {
        console.log('Progress:', data.step, data.message);
      },
      onBlock: (data) => {
        console.log('Block rendered:', data.type);
      },
      onComplete: (data) => {
        console.log('Generation complete:', data);
        // Update page title
        if (data.title) {
          document.title = `${data.title} | Dyson`;
        }
      },
      onError: (error) => {
        console.error('Generation error:', error);
        container.innerHTML = `
          <div class="generation-error">
            <h2>Something went wrong</h2>
            <p>${error.message || 'Please try again.'}</p>
            <button class="retry-btn" onclick="location.reload()">Try Again</button>
          </div>
        `;
      },
    });
  });

  // Handle initial query from URL
  const initialQuery = urlParams.get('q');
  if (initialQuery) {
    input.value = initialQuery;
    form.dispatchEvent(new Event('submit'));
  }
}
