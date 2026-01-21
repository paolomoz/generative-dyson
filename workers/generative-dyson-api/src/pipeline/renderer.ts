/**
 * Block Renderer for Dyson
 * Renders content atoms into EDS-compatible HTML blocks
 */

import type { ContentAtom, AtomType } from './generator';

export interface RenderedBlock {
  type: string;
  html: string;
  sectionStyle?: 'light' | 'dark' | 'accent';
}

export interface RenderOptions {
  baseUrl?: string;
  imageBaseUrl?: string;
}

/**
 * Render content atoms into HTML blocks
 */
export function renderBlocks(
  atoms: ContentAtom[],
  options: RenderOptions = {}
): RenderedBlock[] {
  const blocks: RenderedBlock[] = [];
  let isFirstTextBlock = true;

  for (const atom of atoms) {
    // Track if this is the first text block for intro styling
    const isFirst = atom.type === 'text_block' && isFirstTextBlock;
    if (atom.type === 'text_block') {
      isFirstTextBlock = false;
    }

    const block = renderAtom(atom, options, isFirst);
    if (block && !isEmptyBlock(block)) {
      blocks.push(block);
    }
  }

  return blocks;
}

/**
 * Check if a block is empty/invalid
 */
function isEmptyBlock(block: RenderedBlock): boolean {
  if (!block.html) return true;

  // Check for blocks with only whitespace
  const stripped = block.html.replace(/<[^>]*>/g, '').trim();
  if (!stripped) return true;

  return false;
}

/**
 * Render a single content atom to HTML
 */
function renderAtom(atom: ContentAtom, options: RenderOptions, isFirst = false): RenderedBlock | null {
  const { type, content } = atom;

  // Guard against undefined or null content
  if (!content || typeof content !== 'object') {
    console.warn(`[Renderer] Atom type '${type}' has invalid content:`, content);
    return null;
  }

  switch (type) {
    case 'hero':
      return renderHero(content, options);
    case 'heading':
      return renderHeading(content);
    case 'product_card':
      return renderProductCards(content, options);
    case 'product_comparison':
      return renderComparison(content, options);
    case 'product_detail_card':
      return renderProductDetailCard(content, options);
    case 'feature_list':
      return renderFeatureList(content);
    case 'specs_table':
      return renderSpecsTable(content);
    case 'cleaning_guide':
      return renderCleaningGuide(content);
    case 'troubleshooting':
      return renderTroubleshooting(content);
    case 'faq_list':
      return renderFAQList(content);
    case 'video_embed':
      return renderVideo(content);
    case 'verdict':
      return renderVerdict(content);
    case 'cta':
      return renderCTA(content);
    case 'text_block':
      return renderTextBlock(content, isFirst);
    case 'contextual_hero':
      return renderContextualHero(content, options);
    case 'personalized_recommendation':
      return renderPersonalizedRecommendation(content, options);
    default:
      console.warn(`Unknown atom type: ${type}`);
      return null;
  }
}

/**
 * Render hero block
 */
function renderHero(
  content: Record<string, unknown>,
  options: RenderOptions
): RenderedBlock {
  const { heading, subheading, image, style = 'dark' } = content as {
    heading?: string;
    subheading?: string;
    image?: string;
    style?: 'light' | 'dark';
  };

  const imageHtml = image
    ? `<div class="hero-image"><picture><img src="${image}" alt="${heading || ''}"></picture></div>`
    : '';

  return {
    type: 'hero',
    html: `<div class="hero ${style}">
  <div class="hero-content">
    ${heading ? `<h1>${escapeHtml(heading)}</h1>` : ''}
    ${subheading ? `<p class="hero-subheading">${escapeHtml(subheading)}</p>` : ''}
  </div>
  ${imageHtml}
</div>`,
    sectionStyle: style,
  };
}

/**
 * Render heading block
 */
function renderHeading(content: Record<string, unknown>): RenderedBlock {
  const { text, level = 2 } = content as { text?: string; level?: number };
  const tag = `h${Math.min(Math.max(level, 1), 6)}`;

  return {
    type: 'heading',
    html: `<${tag}>${escapeHtml(text || '')}</${tag}>`,
  };
}

/**
 * Render product cards block
 */
function renderProductCards(
  content: Record<string, unknown>,
  options: RenderOptions
): RenderedBlock {
  const { products } = content as {
    products?: Array<{
      sku: string;
      name: string;
      price: number;
      image?: string;
      features?: string[];
      url?: string;
    }>;
  };

  if (!products?.length) {
    return { type: 'product-cards', html: '' };
  }

  const cardsHtml = products.map(p => `
    <div class="product-card" data-sku="${escapeHtml(p.sku)}">
      <div class="product-card-image">
        ${p.image ? `<img src="${p.image}" alt="${escapeHtml(p.name)}">` : ''}
      </div>
      <div class="product-card-info">
        <h3 class="product-card-name">${escapeHtml(p.name)}</h3>
        ${p.price != null ? `<p class="product-card-price">£${p.price.toFixed(2)}</p>` : ''}
        ${p.features?.length ? `
          <ul class="product-card-features">
            ${p.features.map(f => `<li>${escapeHtml(f)}</li>`).join('')}
          </ul>
        ` : ''}
        <a href="${p.url || `https://www.dyson.co.uk/search?q=${encodeURIComponent(p.name)}`}" class="button">View Product</a>
      </div>
    </div>
  `).join('');

  return {
    type: 'product-cards',
    html: `<div class="product-cards">${cardsHtml}</div>`,
  };
}

/**
 * Render product detail card block - rich cards for small result sets (≤3 products)
 */
function renderProductDetailCard(
  content: Record<string, unknown>,
  options: RenderOptions
): RenderedBlock {
  const { products } = content as {
    products?: Array<{
      sku: string;
      name: string;
      price: number;
      image?: string;
      features?: string[];
      rating?: number;
      url?: string;
      description?: string;
    }>;
  };

  if (!products?.length) {
    return { type: 'product-detail-cards', html: '' };
  }

  const cardsHtml = products.map(p => `
    <article class="product-detail-card" data-sku="${escapeHtml(p.sku)}">
      <div class="product-detail-media">
        ${p.image ? `<img src="${p.image}" alt="${escapeHtml(p.name)}">` : '<div class="product-detail-placeholder"></div>'}
      </div>
      <div class="product-detail-content">
        <h3 class="product-detail-title">${escapeHtml(p.name)}</h3>
        ${p.rating ? `<div class="product-detail-rating">
          <span class="rating-stars">${'★'.repeat(Math.round(p.rating))}${'☆'.repeat(5 - Math.round(p.rating))}</span>
          <span class="rating-value">${p.rating}/5</span>
        </div>` : ''}
        ${p.description ? `<p class="product-detail-description">${escapeHtml(p.description.slice(0, 150))}${p.description.length > 150 ? '...' : ''}</p>` : ''}
        ${p.features?.length ? `
          <ul class="product-detail-features">
            ${p.features.slice(0, 4).map(f => `<li>${escapeHtml(f)}</li>`).join('')}
          </ul>
        ` : ''}
        ${p.price != null ? `
        <div class="product-detail-price">
          <span class="price-current">£${p.price.toFixed(2)}</span>
        </div>
        ` : ''}
        <div class="product-detail-actions">
          <a href="${p.url || `https://www.dyson.co.uk/search?q=${encodeURIComponent(p.name)}`}" class="btn-primary">See details</a>
        </div>
      </div>
    </article>
  `).join('');

  return {
    type: 'product-detail-cards',
    html: `<div class="product-detail-cards-grid">${cardsHtml}</div>`,
    sectionStyle: 'light',
  };
}

/**
 * Render comparison table block
 */
function renderComparison(content: Record<string, unknown>, options: RenderOptions): RenderedBlock {
  const { products, features } = content as {
    products?: Array<{
      name: string;
      sku: string;
      image?: string;
      price?: number;
    }>;
    features?: Array<{
      name: string;
      values: Record<string, string>;
      winner?: string;
    }>;
  };

  if (!products?.length || !features?.length) {
    return { type: 'comparison-table', html: '' };
  }

  // Header row with product images, names, and prices
  const headerCells = products.map(p => `
    <th class="comparison-product">
      ${p.image ? `<img src="${p.image}" alt="${escapeHtml(p.name)}" class="comparison-product-image">` : '<div class="comparison-product-image-placeholder"></div>'}
      <span class="comparison-product-name">${escapeHtml(p.name)}</span>
      ${p.price ? `<span class="comparison-product-price">£${p.price.toFixed(2)}</span>` : ''}
    </th>
  `).join('');

  const rows = features.map(f => {
    const cells = products.map(p => {
      const value = f.values[p.sku] || '-';
      const isWinner = f.winner === p.sku;
      return `<td${isWinner ? ' class="winner"' : ''}>${escapeHtml(value)}</td>`;
    }).join('');
    return `<tr><th>${escapeHtml(f.name)}</th>${cells}</tr>`;
  }).join('');

  return {
    type: 'comparison-table',
    html: `<div class="comparison-table">
  <table>
    <thead>
      <tr><th>Feature</th>${headerCells}</tr>
    </thead>
    <tbody>
      ${rows}
    </tbody>
  </table>
</div>`,
  };
}

/**
 * Render feature list block
 */
function renderFeatureList(content: Record<string, unknown>): RenderedBlock {
  const { heading, features } = content as {
    heading?: string;
    features?: Array<{ title: string; description: string; icon?: string }>;
  };

  if (!features?.length) {
    return { type: 'feature-list', html: '' };
  }

  const featuresHtml = features.map(f => `
    <div class="feature-item">
      ${f.icon ? `<div class="feature-icon">${f.icon}</div>` : ''}
      <h4>${escapeHtml(f.title)}</h4>
      <p>${escapeHtml(f.description)}</p>
    </div>
  `).join('');

  return {
    type: 'feature-list',
    html: `<div class="feature-list">
  ${heading ? `<h3>${escapeHtml(heading)}</h3>` : ''}
  <div class="feature-grid">${featuresHtml}</div>
</div>`,
  };
}

/**
 * Render specs table block
 */
function renderSpecsTable(content: Record<string, unknown>): RenderedBlock {
  const { heading, specs } = content as {
    heading?: string;
    specs?: Array<{ label: string; value: string }>;
  };

  if (!specs?.length) {
    return { type: 'specs-table', html: '' };
  }

  const rows = specs.map(s => `
    <tr>
      <th>${escapeHtml(s.label)}</th>
      <td>${escapeHtml(s.value)}</td>
    </tr>
  `).join('');

  return {
    type: 'specs-table',
    html: `<div class="specs-table">
  ${heading ? `<h3>${escapeHtml(heading)}</h3>` : ''}
  <table>
    <tbody>${rows}</tbody>
  </table>
</div>`,
  };
}

/**
 * Render cleaning guide block
 */
function renderCleaningGuide(content: Record<string, unknown>): RenderedBlock {
  const { title, steps, tips } = content as {
    title?: string;
    steps?: Array<{ step: number; instruction: string; tip?: string }>;
    tips?: string;
  };

  if (!steps?.length) {
    return { type: 'cleaning-guide', html: '' };
  }

  const stepsHtml = steps.map(s => `
    <li class="guide-step">
      <span class="step-number">${s.step}</span>
      <div class="step-content">
        <p>${escapeHtml(s.instruction)}</p>
        ${s.tip ? `<p class="step-tip"><strong>Tip:</strong> ${escapeHtml(s.tip)}</p>` : ''}
      </div>
    </li>
  `).join('');

  return {
    type: 'cleaning-guide',
    html: `<div class="cleaning-guide">
  ${title ? `<h3>${escapeHtml(title)}</h3>` : ''}
  <ol class="guide-steps">${stepsHtml}</ol>
  ${tips ? `<div class="guide-tips"><h4>Pro Tips</h4><p>${escapeHtml(tips)}</p></div>` : ''}
</div>`,
  };
}

/**
 * Render troubleshooting block
 */
function renderTroubleshooting(content: Record<string, unknown>): RenderedBlock {
  const { title, steps, contactInfo } = content as {
    title?: string;
    steps?: Array<{ problem: string; solution: string }>;
    contactInfo?: { phone?: string; url?: string };
  };

  if (!steps?.length) {
    return { type: 'troubleshooting', html: '' };
  }

  const stepsHtml = steps.map(s => `
    <div class="troubleshoot-item">
      <h4>${escapeHtml(s.problem)}</h4>
      <p>${escapeHtml(s.solution)}</p>
    </div>
  `).join('');

  const contactHtml = contactInfo ? `
    <div class="troubleshoot-contact">
      <h4>Still need help?</h4>
      ${contactInfo.phone ? `<p>Call us: <a href="tel:${contactInfo.phone}">${contactInfo.phone}</a></p>` : ''}
      ${contactInfo.url ? `<p><a href="${contactInfo.url}" class="button secondary">Contact Support</a></p>` : ''}
    </div>
  ` : '';

  return {
    type: 'troubleshooting',
    html: `<div class="troubleshooting">
  ${title ? `<h3>${escapeHtml(title)}</h3>` : ''}
  <div class="troubleshoot-steps">${stepsHtml}</div>
  ${contactHtml}
</div>`,
  };
}

/**
 * Render FAQ list block (accordion)
 */
function renderFAQList(content: Record<string, unknown>): RenderedBlock {
  const { heading, faqs } = content as {
    heading?: string;
    faqs?: Array<{ question: string; answer: string }>;
  };

  if (!faqs?.length) {
    return { type: 'accordion', html: '' };
  }

  const faqsHtml = faqs.map(f => `
    <details class="accordion-item">
      <summary>${escapeHtml(f.question)}</summary>
      <div class="accordion-content">
        <p>${escapeHtml(f.answer)}</p>
      </div>
    </details>
  `).join('');

  return {
    type: 'accordion',
    html: `<div class="accordion">
  ${heading ? `<h3>${escapeHtml(heading)}</h3>` : ''}
  ${faqsHtml}
</div>`,
  };
}

/**
 * Render video embed block
 */
function renderVideo(content: Record<string, unknown>): RenderedBlock {
  const { videoId, title, platform = 'youtube' } = content as {
    videoId?: string;
    title?: string;
    platform?: 'youtube' | 'vimeo';
  };

  if (!videoId) {
    return { type: 'video', html: '' };
  }

  const embedUrl = platform === 'youtube'
    ? `https://www.youtube.com/embed/${videoId}`
    : `https://player.vimeo.com/video/${videoId}`;

  return {
    type: 'video',
    html: `<div class="video-embed">
  ${title ? `<h3>${escapeHtml(title)}</h3>` : ''}
  <div class="video-container">
    <iframe src="${embedUrl}" frameborder="0" allowfullscreen loading="lazy"></iframe>
  </div>
</div>`,
  };
}

/**
 * Render verdict card block
 */
function renderVerdict(content: Record<string, unknown>): RenderedBlock {
  const { heading, recommendation, product, reasons } = content as {
    heading?: string;
    recommendation?: string;
    product?: { name: string; price: number; image?: string; url?: string };
    reasons?: string[];
  };

  const reasonsHtml = reasons?.length
    ? `<ul class="verdict-reasons">${reasons.map(r => `<li>${escapeHtml(r)}</li>`).join('')}</ul>`
    : '';

  const productHtml = product
    ? `<div class="verdict-card-product">
        ${product.image ? `<img src="${product.image}" alt="${escapeHtml(product.name)}">` : ''}
        <div>
          <strong>${escapeHtml(product.name)}</strong>
          ${product.price != null ? `<span>£${product.price.toFixed(2)}</span>` : ''}
        </div>
        ${product.url ? `<a href="${product.url}" class="button">Buy Now</a>` : ''}
      </div>`
    : '';

  return {
    type: 'verdict-card',
    html: `<div class="verdict-card">
  <div class="verdict-card-header">
    <div class="verdict-card-icon">✓</div>
    <h3 class="verdict-card-title">${escapeHtml(heading || 'Our Recommendation')}</h3>
  </div>
  ${recommendation ? `<p class="verdict-card-recommendation">${escapeHtml(recommendation)}</p>` : ''}
  ${reasonsHtml}
  ${productHtml}
</div>`,
  };
}

/**
 * Render CTA block
 */
function renderCTA(content: Record<string, unknown>): RenderedBlock {
  const { heading, text, primaryButton, secondaryButton } = content as {
    heading?: string;
    text?: string;
    primaryButton?: { label: string; url: string };
    secondaryButton?: { label: string; url: string };
  };

  return {
    type: 'cta',
    html: `<div class="cta-block">
  ${heading ? `<h3>${escapeHtml(heading)}</h3>` : ''}
  ${text ? `<p>${escapeHtml(text)}</p>` : ''}
  <div class="cta-buttons">
    ${primaryButton ? `<a href="${primaryButton.url}" class="button">${escapeHtml(primaryButton.label)}</a>` : ''}
    ${secondaryButton ? `<a href="${secondaryButton.url}" class="button secondary">${escapeHtml(secondaryButton.label)}</a>` : ''}
  </div>
</div>`,
  };
}

/**
 * Render text block
 */
function renderTextBlock(content: Record<string, unknown>, isFirst = false): RenderedBlock {
  const { text, format = 'paragraph', isIntro } = content as {
    text?: string;
    format?: 'paragraph' | 'blockquote';
    isIntro?: boolean;
  };

  if (!text) {
    return { type: 'text', html: '' };
  }

  // Use intro styling if marked as intro or if it's the first block
  const shouldStyleAsIntro = isIntro || isFirst;

  if (format === 'blockquote') {
    return {
      type: 'text',
      html: `<blockquote>${escapeHtml(text)}</blockquote>`,
    };
  }

  if (shouldStyleAsIntro) {
    return {
      type: 'intro-summary',
      html: `<div class="intro-summary"><p>${escapeHtml(text)}</p></div>`,
      sectionStyle: 'accent',
    };
  }

  return {
    type: 'text',
    html: `<p>${escapeHtml(text)}</p>`,
  };
}

/**
 * Render contextual hero block
 * A personalized hero with headline reflecting user's specific situation
 */
function renderContextualHero(
  content: Record<string, unknown>,
  options: RenderOptions
): RenderedBlock {
  const { heading, subheading, context, image, style = 'dark' } = content as {
    heading?: string;
    subheading?: string;
    context?: string; // User's situation context
    image?: string;
    style?: 'light' | 'dark';
  };

  const imageHtml = image
    ? `<div class="hero-image"><picture><img src="${image}" alt="${heading || ''}"></picture></div>`
    : '';

  const contextHtml = context
    ? `<div class="hero-context"><p class="context-badge">${escapeHtml(context)}</p></div>`
    : '';

  return {
    type: 'contextual-hero',
    html: `<div class="hero contextual ${style}">
  ${contextHtml}
  <div class="hero-content">
    ${heading ? `<h1>${escapeHtml(heading)}</h1>` : ''}
    ${subheading ? `<p class="hero-subheading">${escapeHtml(subheading)}</p>` : ''}
  </div>
  ${imageHtml}
</div>`,
    sectionStyle: style,
  };
}

/**
 * Render personalized recommendation block
 * Explains WHY specific products fit user's needs with reasoning
 */
function renderPersonalizedRecommendation(
  content: Record<string, unknown>,
  options: RenderOptions
): RenderedBlock {
  const { heading, introduction, recommendations } = content as {
    heading?: string;
    introduction?: string;
    recommendations?: Array<{
      product: {
        name: string;
        sku?: string;
        price?: number;
        image?: string;
        url?: string;
      };
      reason: string;
      keyFeatures?: string[];
    }>;
  };

  if (!recommendations?.length) {
    return { type: 'personalized-recommendation', html: '' };
  }

  const recommendationsHtml = recommendations.map(rec => {
    const featuresHtml = rec.keyFeatures?.length
      ? `<ul class="rec-features">${rec.keyFeatures.map(f => `<li>${escapeHtml(f)}</li>`).join('')}</ul>`
      : '';

    return `<div class="personalized-rec-item">
      <div class="rec-product">
        ${rec.product.image ? `<img src="${rec.product.image}" alt="${escapeHtml(rec.product.name)}">` : ''}
        <div class="rec-product-info">
          <h4>${escapeHtml(rec.product.name)}</h4>
          ${rec.product.price != null ? `<span class="rec-price">£${rec.product.price.toFixed(2)}</span>` : ''}
        </div>
      </div>
      <div class="rec-reason">
        <p class="why-label"><strong>Why it's perfect for you:</strong></p>
        <p>${escapeHtml(rec.reason)}</p>
        ${featuresHtml}
      </div>
      ${rec.product.url ? `<a href="${rec.product.url}" class="button secondary">View Details</a>` : ''}
    </div>`;
  }).join('');

  return {
    type: 'personalized-recommendation',
    html: `<div class="personalized-recommendation">
  ${heading ? `<h3>${escapeHtml(heading)}</h3>` : ''}
  ${introduction ? `<p class="rec-intro">${escapeHtml(introduction)}</p>` : ''}
  <div class="rec-items">${recommendationsHtml}</div>
</div>`,
  };
}

/**
 * Build full page HTML from blocks
 */
export function buildPageHtml(
  title: string,
  description: string,
  blocks: RenderedBlock[]
): string {
  const blocksHtml = blocks.map(block => {
    const sectionClass = block.sectionStyle ? ` ${block.sectionStyle}` : '';
    return `<section class="section${sectionClass}">
  <div class="section-content">
    ${block.html}
  </div>
</section>`;
  }).join('\n');

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}">
</head>
<body>
  <main>
    ${blocksHtml}
  </main>
</body>
</html>`;
}

/**
 * Escape HTML special characters
 */
function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
