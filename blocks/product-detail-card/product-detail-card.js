/**
 * Product Detail Card Block
 * Rich product card with image, badges, ratings, color options, accessories, and purchase CTAs
 * Based on "Choose your model" pattern from product pages
 */

export default function decorate(block) {
  const rows = [...block.children];

  // Create cards container
  const cardsContainer = document.createElement('div');
  cardsContainer.className = 'product-detail-cards-container';

  rows.forEach((row) => {
    const cells = [...row.children];
    const card = document.createElement('article');
    card.className = 'product-detail-card';

    // Data object to collect card info
    const cardData = {
      image: null,
      videoUrl: null,
      badges: [],
      title: '',
      rating: null,
      ratingCount: null,
      features: [],
      colors: [],
      accessories: { count: 0, items: [] },
      price: '',
      originalPrice: '',
      paymentInfo: '',
      inStock: true,
      ctaText: 'Add to basket',
      detailsUrl: '',
    };

    // Parse cells - expected order:
    // 0: Image/Video, 1: Badges, 2: Title, 3: Rating, 4: Features,
    // 5: Colors, 6: Accessories, 7: Price, 8: CTA Link
    cells.forEach((cell, index) => {
      const content = cell.innerHTML.trim();
      const text = cell.textContent.trim();

      switch (index) {
        case 0: // Image with optional video
          {
            const img = cell.querySelector('img');
            if (img) cardData.image = img.cloneNode(true);
            const videoLink = cell.querySelector('a[href*="youtube"], a[href*="vimeo"], a[href*=".mp4"]');
            if (videoLink) cardData.videoUrl = videoLink.href;
          }
          break;

        case 1: // Badges (comma-separated or list)
          if (text) {
            const badgeList = cell.querySelector('ul, ol');
            if (badgeList) {
              cardData.badges = [...badgeList.querySelectorAll('li')].map((li) => li.textContent.trim());
            } else {
              cardData.badges = text.split(',').map((b) => b.trim()).filter(Boolean);
            }
          }
          break;

        case 2: // Title
          cardData.title = text;
          break;

        case 3: // Rating (format: "4.6/5 (17310)")
          {
            const ratingMatch = text.match(/([\d.]+)\s*\/\s*5/);
            const countMatch = text.match(/\((\d+)\)/);
            if (ratingMatch) cardData.rating = parseFloat(ratingMatch[1]);
            if (countMatch) cardData.ratingCount = parseInt(countMatch[1], 10);
          }
          break;

        case 4: // Features (bullet list)
          {
            const featureList = cell.querySelector('ul, ol');
            if (featureList) {
              cardData.features = [...featureList.querySelectorAll('li')].map((li) => li.innerHTML.trim());
            } else if (text) {
              cardData.features = text.split('\n').map((f) => f.trim()).filter(Boolean);
            }
          }
          break;

        case 5: // Colors (format: "Yellow|#FFD700, Gold|#D4AF37" or with images)
          {
            const colorLinks = cell.querySelectorAll('a');
            if (colorLinks.length > 0) {
              colorLinks.forEach((link) => {
                const img = link.querySelector('img');
                const colorName = link.textContent.trim() || img?.alt || 'Option';
                cardData.colors.push({
                  name: colorName,
                  image: img ? img.src : null,
                  url: link.href,
                });
              });
            } else if (text) {
              text.split(',').forEach((colorStr) => {
                const [name, hex] = colorStr.split('|').map((s) => s.trim());
                if (name) {
                  cardData.colors.push({ name, hex: hex || null, image: null });
                }
              });
            }
          }
          break;

        case 6: // Accessories (format: "2 cleaner heads, 4 accessories" or list)
          {
            const countMatch = text.match(/(\d+)\s*(cleaner heads?|accessories?)/gi);
            if (countMatch) {
              cardData.accessories.count = countMatch.map((m) => parseInt(m, 10) || 0).reduce((a, b) => a + b, 0);
            }
            const accessoryList = cell.querySelector('ul, ol');
            if (accessoryList) {
              cardData.accessories.items = [...accessoryList.querySelectorAll('li')].map((li) => ({
                name: li.textContent.trim(),
                image: li.querySelector('img')?.src || null,
              }));
            }
            // Store raw text for display
            cardData.accessories.label = text.split('\n')[0].trim();
          }
          break;

        case 7: // Price (format: "£649.99" or "£649.99|was £749.99|Pay in 3: £216.67")
          {
            const priceParts = text.split('|').map((p) => p.trim());
            cardData.price = priceParts[0] || '';
            if (priceParts[1]?.toLowerCase().includes('was')) {
              cardData.originalPrice = priceParts[1].replace(/was\s*/i, '');
            }
            if (priceParts[2]) {
              cardData.paymentInfo = priceParts[2];
            }
            // Check for "Out of stock" indicator
            if (text.toLowerCase().includes('out of stock')) {
              cardData.inStock = false;
            }
          }
          break;

        case 8: // CTA and details link
          {
            const links = cell.querySelectorAll('a');
            links.forEach((link) => {
              const linkText = link.textContent.trim().toLowerCase();
              if (linkText.includes('detail') || linkText.includes('learn') || linkText.includes('see')) {
                cardData.detailsUrl = link.href;
              } else {
                cardData.ctaText = link.textContent.trim();
                if (!cardData.detailsUrl) cardData.detailsUrl = link.href;
              }
            });
            // Check for out of stock text
            if (text.toLowerCase().includes('out of stock') || text.toLowerCase().includes('notify')) {
              cardData.inStock = false;
              cardData.ctaText = 'Keep me updated';
            }
          }
          break;

        default:
          break;
      }
    });

    // Build card HTML
    card.innerHTML = buildCardHTML(cardData);

    // Add interactivity
    setupCardInteractions(card, cardData);

    cardsContainer.appendChild(card);
  });

  // Replace block content
  block.innerHTML = '';
  block.appendChild(cardsContainer);
}

/**
 * Build HTML structure for a product detail card
 */
function buildCardHTML(data) {
  const starsHtml = data.rating ? buildStarsHtml(data.rating) : '';
  const badgesHtml = data.badges.length
    ? `<div class="pdc-badges">${data.badges.map((b) => `<span class="pdc-badge">${b}</span>`).join('')}</div>`
    : '';

  const colorsHtml = data.colors.length
    ? `<div class="pdc-colors">
        <span class="pdc-colors-label">Colour: <strong class="pdc-selected-color">${data.colors[0]?.name || ''}</strong></span>
        <div class="pdc-color-options">
          ${data.colors.map((color, i) => `
            <button class="pdc-color-option ${i === 0 ? 'selected' : ''}"
                    data-color="${color.name}"
                    title="${color.name}"
                    ${color.hex ? `style="background-color: ${color.hex}"` : ''}>
              ${color.image ? `<img src="${color.image}" alt="${color.name}">` : ''}
              <span class="visually-hidden">${color.name}</span>
            </button>
          `).join('')}
        </div>
      </div>`
    : '';

  const accessoriesHtml = data.accessories.label
    ? `<button class="pdc-accessories-toggle" aria-expanded="false">
        <span class="pdc-accessories-label">${data.accessories.label}</span>
        <span class="pdc-accessories-action">See all</span>
        <svg class="pdc-chevron" viewBox="0 0 24 24" width="16" height="16">
          <path d="M7 10l5 5 5-5" fill="none" stroke="currentColor" stroke-width="2"/>
        </svg>
      </button>
      <div class="pdc-accessories-drawer" hidden>
        ${data.accessories.items.length
    ? `<ul class="pdc-accessories-list">
              ${data.accessories.items.map((acc) => `
                <li class="pdc-accessory-item">
                  ${acc.image ? `<img src="${acc.image}" alt="${acc.name}">` : ''}
                  <span>${acc.name}</span>
                </li>
              `).join('')}
            </ul>`
    : '<p>Accessories details available on product page.</p>'}
      </div>`
    : '';

  const priceHtml = `
    <div class="pdc-price-section">
      ${!data.inStock ? '<span class="pdc-out-of-stock">Out of stock</span>' : ''}
      <span class="pdc-price">${data.price}</span>
      ${data.originalPrice ? `<span class="pdc-original-price">was ${data.originalPrice}</span>` : ''}
      ${data.paymentInfo ? `<span class="pdc-payment-info">${data.paymentInfo}</span>` : ''}
    </div>
  `;

  const ctaHtml = `
    <div class="pdc-actions">
      <button class="pdc-cta-button ${!data.inStock ? 'secondary' : ''}" ${!data.inStock ? 'data-notify="true"' : ''}>
        ${data.ctaText}
      </button>
      ${data.detailsUrl ? `<a href="${data.detailsUrl}" class="pdc-details-link">See details</a>` : ''}
    </div>
  `;

  return `
    <div class="pdc-media">
      ${data.image ? `<div class="pdc-image-wrapper">${data.image.outerHTML}</div>` : ''}
      ${data.videoUrl ? `
        <button class="pdc-play-button" data-video-url="${data.videoUrl}" aria-label="Play video">
          <svg viewBox="0 0 48 48" width="48" height="48">
            <circle cx="24" cy="24" r="23" fill="rgba(0,0,0,0.6)" stroke="white" stroke-width="2"/>
            <polygon points="20,16 20,32 34,24" fill="white"/>
          </svg>
        </button>
      ` : ''}
      ${badgesHtml}
    </div>
    <div class="pdc-content">
      <h3 class="pdc-title">${data.title}</h3>
      ${data.rating ? `
        <button class="pdc-rating" aria-label="${data.rating} out of 5 stars from ${data.ratingCount || 0} ratings">
          ${starsHtml}
          <span class="pdc-rating-text">
            <span class="pdc-rating-value">${data.rating}/5</span>
            ${data.ratingCount ? `<span class="pdc-rating-count">(${data.ratingCount.toLocaleString()})</span>` : ''}
          </span>
        </button>
      ` : ''}
      ${data.features.length ? `
        <ul class="pdc-features">
          ${data.features.map((f) => `<li>${f}</li>`).join('')}
        </ul>
      ` : ''}
      ${colorsHtml}
      ${accessoriesHtml}
      ${priceHtml}
      ${ctaHtml}
    </div>
  `;
}

/**
 * Build star rating SVG
 */
function buildStarsHtml(rating) {
  const fullStars = Math.floor(rating);
  const hasHalf = rating % 1 >= 0.3 && rating % 1 <= 0.7;
  const emptyStars = 5 - fullStars - (hasHalf ? 1 : 0);

  let html = '<span class="pdc-stars">';
  for (let i = 0; i < fullStars; i += 1) {
    html += '<svg viewBox="0 0 24 24" width="16" height="16" class="star full"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" fill="currentColor"/></svg>';
  }
  if (hasHalf) {
    html += '<svg viewBox="0 0 24 24" width="16" height="16" class="star half"><defs><linearGradient id="half"><stop offset="50%" stop-color="currentColor"/><stop offset="50%" stop-color="#ddd"/></linearGradient></defs><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" fill="url(#half)"/></svg>';
  }
  for (let i = 0; i < emptyStars; i += 1) {
    html += '<svg viewBox="0 0 24 24" width="16" height="16" class="star empty"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" fill="#ddd"/></svg>';
  }
  html += '</span>';
  return html;
}

/**
 * Setup interactive behaviors
 */
function setupCardInteractions(card, data) {
  // Color selector
  const colorOptions = card.querySelectorAll('.pdc-color-option');
  const selectedColorLabel = card.querySelector('.pdc-selected-color');
  colorOptions.forEach((option) => {
    option.addEventListener('click', () => {
      colorOptions.forEach((o) => o.classList.remove('selected'));
      option.classList.add('selected');
      if (selectedColorLabel) {
        selectedColorLabel.textContent = option.dataset.color;
      }
    });
  });

  // Accessories drawer
  const accessoriesToggle = card.querySelector('.pdc-accessories-toggle');
  const accessoriesDrawer = card.querySelector('.pdc-accessories-drawer');
  if (accessoriesToggle && accessoriesDrawer) {
    accessoriesToggle.addEventListener('click', () => {
      const isExpanded = accessoriesToggle.getAttribute('aria-expanded') === 'true';
      accessoriesToggle.setAttribute('aria-expanded', !isExpanded);
      accessoriesDrawer.hidden = isExpanded;
      accessoriesToggle.querySelector('.pdc-accessories-action').textContent = isExpanded ? 'See all' : 'Hide';
    });
  }

  // Play button
  const playButton = card.querySelector('.pdc-play-button');
  if (playButton) {
    playButton.addEventListener('click', () => {
      const videoUrl = playButton.dataset.videoUrl;
      // Dispatch custom event for video modal
      card.dispatchEvent(new CustomEvent('play-video', {
        bubbles: true,
        detail: { url: videoUrl },
      }));
    });
  }

  // CTA button
  const ctaButton = card.querySelector('.pdc-cta-button');
  if (ctaButton) {
    ctaButton.addEventListener('click', () => {
      if (ctaButton.dataset.notify === 'true') {
        // Dispatch notify event
        card.dispatchEvent(new CustomEvent('notify-stock', {
          bubbles: true,
          detail: { productTitle: data.title },
        }));
      } else {
        // Dispatch add to cart event
        card.dispatchEvent(new CustomEvent('add-to-cart', {
          bubbles: true,
          detail: {
            title: data.title,
            price: data.price,
            color: card.querySelector('.pdc-selected-color')?.textContent,
          },
        }));
      }
    });
  }
}
