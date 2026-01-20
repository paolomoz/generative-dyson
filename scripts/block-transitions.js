/**
 * Block Transitions for Dyson
 * Animation utilities for smooth block updates during refinement
 * Includes FLIP animations, morph transitions, and progressive disclosure
 */

// ============================================
// FLIP Animation Utilities
// ============================================

/**
 * Calculate FLIP (First, Last, Invert, Play) animation parameters
 * @param {HTMLElement} element - The element to animate
 * @returns {Object} Initial position/size measurements
 */
export function measureElement(element) {
  const rect = element.getBoundingClientRect();
  return {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
    opacity: parseFloat(getComputedStyle(element).opacity) || 1,
  };
}

/**
 * Apply FLIP animation between two states
 * @param {HTMLElement} element - The element to animate
 * @param {Object} firstMeasure - Initial measurements
 * @param {Object} options - Animation options
 */
export function applyFlipAnimation(element, firstMeasure, options = {}) {
  const {
    duration = 400,
    easing = 'cubic-bezier(0.4, 0, 0.2, 1)',
    onComplete = () => {},
  } = options;

  const lastMeasure = measureElement(element);

  // Calculate the delta
  const deltaX = firstMeasure.left - lastMeasure.left;
  const deltaY = firstMeasure.top - lastMeasure.top;
  const deltaWidth = firstMeasure.width / lastMeasure.width;
  const deltaHeight = firstMeasure.height / lastMeasure.height;

  // Apply inverted transform
  element.style.transform = `translate(${deltaX}px, ${deltaY}px) scale(${deltaWidth}, ${deltaHeight})`;
  element.style.transformOrigin = 'top left';

  // Force reflow
  element.offsetHeight;

  // Animate to final state
  element.style.transition = `transform ${duration}ms ${easing}, opacity ${duration}ms ${easing}`;
  element.style.transform = '';

  // Cleanup after animation
  const cleanup = () => {
    element.style.transition = '';
    element.style.transformOrigin = '';
    onComplete();
  };

  element.addEventListener('transitionend', cleanup, { once: true });

  // Fallback cleanup
  setTimeout(cleanup, duration + 50);
}

// ============================================
// Block Transition Functions
// ============================================

/**
 * Update a block with morphing animation
 * @param {string} blockId - The block ID to update
 * @param {string} newHtml - The new HTML content
 * @param {string} transition - Transition type: 'morph' | 'fade' | 'slide'
 * @returns {Promise} Resolves when animation completes
 */
export function updateBlock(blockId, newHtml, transition = 'morph') {
  return new Promise((resolve) => {
    const block = document.querySelector(`[data-block-id="${blockId}"]`);

    if (!block) {
      console.warn(`Block not found: ${blockId}`);
      resolve(false);
      return;
    }

    switch (transition) {
      case 'morph':
        animateMorph(block, newHtml, resolve);
        break;
      case 'fade':
        animateFade(block, newHtml, resolve);
        break;
      case 'slide':
        animateSlide(block, newHtml, resolve);
        break;
      default:
        block.innerHTML = newHtml;
        resolve(true);
    }
  });
}

/**
 * Remove a block with animation
 * @param {string} blockId - The block ID to remove
 * @param {string} transition - Transition type: 'fade' | 'collapse'
 * @returns {Promise} Resolves when animation completes
 */
export function removeBlock(blockId, transition = 'collapse') {
  return new Promise((resolve) => {
    const block = document.querySelector(`[data-block-id="${blockId}"]`);

    if (!block) {
      console.warn(`Block not found: ${blockId}`);
      resolve(false);
      return;
    }

    block.classList.add(`removing-${transition}`);

    const onComplete = () => {
      block.remove();
      resolve(true);
    };

    // Duration matches CSS animation
    setTimeout(onComplete, 400);
  });
}

/**
 * Add a new block with animation
 * @param {HTMLElement} container - Container to add block to
 * @param {string} html - Block HTML
 * @param {number} index - Position to insert
 * @param {string} transition - Transition type
 * @returns {HTMLElement} The new block element
 */
export function addBlock(container, html, index = -1, transition = 'fade') {
  const wrapper = document.createElement('div');
  wrapper.innerHTML = html;
  const block = wrapper.firstElementChild;

  if (!block) return null;

  // Set initial state
  block.classList.add(`entering-${transition}`);

  // Insert at position
  if (index >= 0 && index < container.children.length) {
    container.insertBefore(block, container.children[index]);
  } else {
    container.appendChild(block);
  }

  // Trigger reflow
  block.offsetHeight;

  // Animate in
  requestAnimationFrame(() => {
    block.classList.remove(`entering-${transition}`);
    block.classList.add('entered');
  });

  return block;
}

// ============================================
// Animation Implementations
// ============================================

/**
 * Morph animation - smoothly transforms content
 */
function animateMorph(block, newHtml, resolve) {
  // Measure initial state
  const firstMeasure = measureElement(block);
  const childMeasures = new Map();

  // Measure children for nested FLIP
  block.querySelectorAll('[data-product-sku], .card, .row').forEach((child) => {
    const key = child.dataset.productSku || child.className;
    childMeasures.set(key, measureElement(child));
  });

  // Update content
  block.innerHTML = newHtml;

  // Animate block container
  applyFlipAnimation(block, firstMeasure, {
    duration: 400,
    onComplete: () => resolve(true),
  });

  // Animate matching children
  block.querySelectorAll('[data-product-sku], .card, .row').forEach((child) => {
    const key = child.dataset.productSku || child.className;
    const firstChildMeasure = childMeasures.get(key);
    if (firstChildMeasure) {
      applyFlipAnimation(child, firstChildMeasure, { duration: 400 });
    } else {
      // New element - fade in
      child.style.opacity = '0';
      child.style.transition = 'opacity 400ms ease-out';
      requestAnimationFrame(() => {
        child.style.opacity = '1';
      });
    }
  });
}

/**
 * Fade animation - crossfade old and new content
 */
function animateFade(block, newHtml, resolve) {
  const duration = 300;

  // Fade out
  block.style.transition = `opacity ${duration}ms ease-out`;
  block.style.opacity = '0';

  setTimeout(() => {
    // Update content
    block.innerHTML = newHtml;

    // Fade in
    requestAnimationFrame(() => {
      block.style.opacity = '1';
    });

    setTimeout(() => {
      block.style.transition = '';
      resolve(true);
    }, duration);
  }, duration);
}

/**
 * Slide animation - slide out old content, slide in new
 */
function animateSlide(block, newHtml, resolve) {
  const duration = 300;

  // Slide out to left
  block.style.transition = `transform ${duration}ms ease-in, opacity ${duration}ms ease-in`;
  block.style.transform = 'translateX(-20px)';
  block.style.opacity = '0';

  setTimeout(() => {
    // Update content
    block.innerHTML = newHtml;

    // Position for slide in
    block.style.transition = 'none';
    block.style.transform = 'translateX(20px)';

    // Slide in from right
    requestAnimationFrame(() => {
      block.style.transition = `transform ${duration}ms ease-out, opacity ${duration}ms ease-out`;
      block.style.transform = 'translateX(0)';
      block.style.opacity = '1';
    });

    setTimeout(() => {
      block.style.transition = '';
      block.style.transform = '';
      resolve(true);
    }, duration);
  }, duration);
}

// ============================================
// Progressive Disclosure
// ============================================

/**
 * Set block density level
 * @param {string} blockId - The block ID
 * @param {string} density - Density level: 'summary' | 'default' | 'expanded'
 * @param {boolean} animate - Whether to animate the transition
 */
export function setBlockDensity(blockId, density, animate = true) {
  const block = document.querySelector(`[data-block-id="${blockId}"]`);

  if (!block) return;

  const currentDensity = block.dataset.density || 'default';
  if (currentDensity === density) return;

  if (animate) {
    // Measure current state
    const firstMeasure = measureElement(block);

    // Update density
    block.dataset.density = density;

    // Animate to new state
    applyFlipAnimation(block, firstMeasure, { duration: 400 });
  } else {
    block.dataset.density = density;
  }
}

/**
 * Expand block to show more details
 * @param {string} blockId - The block ID
 */
export function expandBlock(blockId) {
  setBlockDensity(blockId, 'expanded');
}

/**
 * Collapse block to summary view
 * @param {string} blockId - The block ID
 */
export function collapseBlock(blockId) {
  setBlockDensity(blockId, 'summary');
}

/**
 * Reset block to default density
 * @param {string} blockId - The block ID
 */
export function resetBlockDensity(blockId) {
  setBlockDensity(blockId, 'default');
}

// ============================================
// Block Highlighting
// ============================================

/**
 * Highlight blocks that are being updated
 * @param {string[]} blockIds - Array of block IDs to highlight
 * @param {number} duration - Highlight duration in ms
 */
export function highlightBlocks(blockIds, duration = 1500) {
  blockIds.forEach((blockId) => {
    const block = document.querySelector(`[data-block-id="${blockId}"]`);
    if (block) {
      block.classList.add('updating');
      setTimeout(() => {
        block.classList.remove('updating');
      }, duration);
    }
  });
}

/**
 * Mark blocks as affected by refinement
 * @param {string[]} blockIds - Array of block IDs
 */
export function markAffectedBlocks(blockIds) {
  // Remove previous markers
  document.querySelectorAll('.refinement-affected').forEach((el) => {
    el.classList.remove('refinement-affected');
  });

  // Add new markers
  blockIds.forEach((blockId) => {
    const block = document.querySelector(`[data-block-id="${blockId}"]`);
    if (block) {
      block.classList.add('refinement-affected');
    }
  });
}

// ============================================
// Batch Operations
// ============================================

/**
 * Perform multiple block updates in sequence with stagger
 * @param {Array} updates - Array of {blockId, html, transition}
 * @param {number} stagger - Delay between animations in ms
 * @returns {Promise} Resolves when all animations complete
 */
export async function batchUpdateBlocks(updates, stagger = 100) {
  for (let i = 0; i < updates.length; i++) {
    const { blockId, html, transition } = updates[i];
    await updateBlock(blockId, html, transition);
    if (i < updates.length - 1) {
      await new Promise((resolve) => setTimeout(resolve, stagger));
    }
  }
}

/**
 * Remove multiple blocks with stagger
 * @param {Array} removals - Array of {blockId, transition}
 * @param {number} stagger - Delay between animations in ms
 * @returns {Promise} Resolves when all animations complete
 */
export async function batchRemoveBlocks(removals, stagger = 100) {
  // Animate all concurrently with stagger start
  const promises = removals.map(({ blockId, transition }, i) => {
    return new Promise((resolve) => {
      setTimeout(() => {
        removeBlock(blockId, transition).then(resolve);
      }, i * stagger);
    });
  });

  await Promise.all(promises);
}

// ============================================
// Utility Functions
// ============================================

/**
 * Generate a unique block ID
 * @param {string} type - Block type
 * @param {number} index - Block index
 * @returns {string} Generated ID
 */
export function generateBlockId(type, index) {
  const timestamp = Date.now().toString(36).slice(-4);
  const random = Math.random().toString(36).substring(2, 6);
  return `block-${type}-${index}-${timestamp}${random}`;
}

/**
 * Get all block states from the current page
 * @param {HTMLElement} container - The container element
 * @returns {Array} Array of block state objects
 */
export function getBlockStates(container) {
  const blocks = container.querySelectorAll('[data-block-id]');
  return Array.from(blocks).map((block, index) => ({
    id: block.dataset.blockId,
    type: block.dataset.blockType || 'unknown',
    index,
    productSkus: extractProductSkus(block),
    density: block.dataset.density || 'default',
  }));
}

/**
 * Extract product SKUs from a block
 * @param {HTMLElement} block - The block element
 * @returns {string[]} Array of SKUs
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

export default {
  updateBlock,
  removeBlock,
  addBlock,
  setBlockDensity,
  expandBlock,
  collapseBlock,
  resetBlockDensity,
  highlightBlocks,
  markAffectedBlocks,
  batchUpdateBlocks,
  batchRemoveBlocks,
  generateBlockId,
  getBlockStates,
  measureElement,
  applyFlipAnimation,
};
