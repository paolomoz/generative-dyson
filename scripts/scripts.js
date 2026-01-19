import {
  buildBlock,
  loadHeader,
  loadFooter,
  decorateButtons,
  decorateIcons,
  decorateSections,
  decorateBlocks,
  decorateTemplateAndTheme,
  waitForFirstImage,
  loadSection,
  loadSections,
  loadCSS,
  decorateBlock,
  loadBlock,
} from './aem.js';

import { generatePage } from './generative.js';

/**
 * Check if this is a generation request (has ?q= parameter)
 */
function isGenerationRequest() {
  const params = new URLSearchParams(window.location.search);
  return params.has('q') || params.has('query');
}

/**
 * Render the generation page when ?q= is present
 */
async function renderGenerationPage() {
  const main = document.querySelector('main');
  if (!main) return;

  const params = new URLSearchParams(window.location.search);
  const query = params.get('q') || params.get('query');
  const preset = params.get('preset') || 'production';
  const isDebugOn = params.get('debug') === 'true';

  if (!query) return;

  // Debug toggle HTML (only shown when query param exists for dev mode)
  const debugToggleHtml = `
    <button type="button" class="debug-toggle ${isDebugOn ? 'active' : ''}" title="${isDebugOn ? 'Click to disable debug mode' : 'Click to enable debug mode'}">
      <span class="debug-toggle-icon">${isDebugOn ? '🐛' : '🔍'}</span>
      <span class="debug-toggle-label">${isDebugOn ? 'Debug ON' : 'Debug OFF'}</span>
    </button>
  `;

  // Replace main content with generation container
  main.innerHTML = `
    <div id="generation-content">
      <div class="generating-header">
        <form class="header-search-form" autocomplete="off">
          <input type="text" name="query" value="${query}" placeholder="What are you looking for?" aria-label="Search query">
          ${debugToggleHtml}
          <button type="submit" class="header-search-btn">
            <span class="search-icon"></span>
          </button>
        </form>
      </div>
      <div class="generating-query-display">"${query}"</div>
      <div class="generated-blocks"></div>
    </div>
  `;

  const container = main.querySelector('.generated-blocks');
  const headerForm = main.querySelector('.header-search-form');
  const headerInput = headerForm.querySelector('input');

  // Handle debug toggle click
  const debugToggle = headerForm.querySelector('.debug-toggle');
  if (debugToggle) {
    debugToggle.addEventListener('click', () => {
      const url = new URL(window.location.href);
      if (isDebugOn) {
        url.searchParams.delete('debug');
      } else {
        url.searchParams.set('debug', 'true');
      }
      window.location.href = url.toString();
    });
  }

  // Handle new searches from header
  headerForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const newQuery = headerInput.value.trim();
    if (!newQuery) return;

    const url = new URL(window.location.href);
    url.searchParams.set('q', newQuery);
    window.location.href = url.toString();
  });

  // Start generation
  await generatePage(query, container, {
    preset,
    onProgress: (data) => {
      console.log('[Dyson] Progress:', data.step, data.message);
      // Hide query display after first block
      const queryDisplay = main.querySelector('.generating-query-display');
      if (queryDisplay && data.step !== 'classification') {
        queryDisplay.style.display = 'none';
      }
    },
    onBlock: async (data) => {
      console.log('[Dyson] Block rendered:', data.type);
      // Decorate and load any new blocks
      const lastSection = container.lastElementChild;
      if (lastSection) {
        const block = lastSection.querySelector('.block, [class*="-wrapper"] > div');
        if (block && !block.dataset.blockStatus) {
          decorateBlock(block);
          await loadBlock(block);
        }
      }
    },
    onComplete: (data) => {
      console.log('[Dyson] Generation complete:', data);
      if (data.title) {
        document.title = `${data.title} | Dyson`;
      }
      // Remove query display
      const queryDisplay = main.querySelector('.generating-query-display');
      if (queryDisplay) queryDisplay.remove();
    },
    onError: (error) => {
      console.error('[Dyson] Generation error:', error);
      container.innerHTML = `
        <div class="generation-error">
          <h2>Something went wrong</h2>
          <p>${error.message || 'Please try again.'}</p>
          <button class="retry-btn" onclick="location.reload()">Try Again</button>
        </div>
      `;
    },
  });
}

/**
 * Builds hero block and prepends to main in a new section.
 * @param {Element} main The container element
 */
function buildHeroBlock(main) {
  const h1 = main.querySelector('h1');
  const picture = main.querySelector('picture');
  // eslint-disable-next-line no-bitwise
  if (h1 && picture && (h1.compareDocumentPosition(picture) & Node.DOCUMENT_POSITION_PRECEDING)) {
    // Check if h1 or picture is already inside a hero block
    if (h1.closest('.hero') || picture.closest('.hero')) {
      return; // Don't create a duplicate hero block
    }
    const section = document.createElement('div');
    section.append(buildBlock('hero', { elems: [picture, h1] }));
    main.prepend(section);
  }
}

/**
 * load fonts.css and set a session storage flag
 */
async function loadFonts() {
  await loadCSS(`${window.hlx.codeBasePath}/styles/fonts.css`);
  try {
    if (!window.location.hostname.includes('localhost')) sessionStorage.setItem('fonts-loaded', 'true');
  } catch (e) {
    // do nothing
  }
}

/**
 * Builds all synthetic blocks in a container element.
 * @param {Element} main The container element
 */
function buildAutoBlocks(main) {
  try {
    // auto block `*/fragments/*` references
    const fragments = main.querySelectorAll('a[href*="/fragments/"]');
    if (fragments.length > 0) {
      // eslint-disable-next-line import/no-cycle
      import('../blocks/fragment/fragment.js').then(({ loadFragment }) => {
        fragments.forEach(async (fragment) => {
          try {
            const { pathname } = new URL(fragment.href);
            const frag = await loadFragment(pathname);
            fragment.parentElement.replaceWith(frag.firstElementChild);
          } catch (error) {
            // eslint-disable-next-line no-console
            console.error('Fragment loading failed', error);
          }
        });
      });
    }

    buildHeroBlock(main);
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('Auto Blocking failed', error);
  }
}

/**
 * Decorates the main element.
 * @param {Element} main The main element
 */
// eslint-disable-next-line import/prefer-default-export
export function decorateMain(main) {
  // hopefully forward compatible button decoration
  decorateButtons(main);
  decorateIcons(main);
  buildAutoBlocks(main);
  decorateSections(main);
  decorateBlocks(main);
}

/**
 * Loads everything needed to get to LCP.
 * @param {Element} doc The container element
 */
async function loadEager(doc) {
  document.documentElement.lang = 'en';
  decorateTemplateAndTheme();
  const main = doc.querySelector('main');
  if (main) {
    decorateMain(main);
    document.body.classList.add('appear');
    await loadSection(main.querySelector('.section'), waitForFirstImage);
  }

  try {
    /* if desktop (proxy for fast connection) or fonts already loaded, load fonts.css */
    if (window.innerWidth >= 900 || sessionStorage.getItem('fonts-loaded')) {
      loadFonts();
    }
  } catch (e) {
    // do nothing
  }
}

/**
 * Loads everything that doesn't need to be delayed.
 * @param {Element} doc The container element
 */
async function loadLazy(doc) {
  loadHeader(doc.querySelector('header'));

  const main = doc.querySelector('main');
  await loadSections(main);

  const { hash } = window.location;
  const element = hash ? doc.getElementById(hash.substring(1)) : false;
  if (hash && element) element.scrollIntoView();

  loadFooter(doc.querySelector('footer'));

  loadCSS(`${window.hlx.codeBasePath}/styles/lazy-styles.css`);
  loadFonts();
}

/**
 * Loads everything that happens a lot later,
 * without impacting the user experience.
 */
function loadDelayed() {
  // eslint-disable-next-line import/no-cycle
  window.setTimeout(() => import('./delayed.js'), 3000);
  // load anything that can be postponed to the latest here
}

async function loadPage() {
  // Check if this is a generation request
  if (isGenerationRequest()) {
    // Load header/footer first, then render generation page
    document.documentElement.lang = 'en';
    decorateTemplateAndTheme();
    document.body.classList.add('appear', 'generating-mode');

    loadHeader(document.querySelector('header'));
    loadFooter(document.querySelector('footer'));

    await loadCSS(`${window.hlx.codeBasePath}/styles/lazy-styles.css`);
    loadFonts();

    await renderGenerationPage();
    loadDelayed();
  } else {
    // Normal page load
    await loadEager(document);
    await loadLazy(document);
    loadDelayed();
  }
}

loadPage();
