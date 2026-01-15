/**
 * Verdict Card Block for Dyson
 * Highlighted recommendation/conclusion card with product highlight
 */

export default function decorate(block) {
  const rows = [...block.children];

  // Create card structure
  const card = document.createElement('div');
  card.className = 'verdict-card-inner';

  rows.forEach((row, index) => {
    const cells = [...row.children];

    // First row: Badge/label and title
    if (index === 0) {
      const header = document.createElement('div');
      header.className = 'verdict-header';

      // Check for badge text
      if (cells.length > 1) {
        const badge = document.createElement('span');
        badge.className = 'verdict-badge';
        badge.textContent = cells[0].textContent.trim();
        header.appendChild(badge);

        const title = document.createElement('h3');
        title.className = 'verdict-title';
        title.textContent = cells[1].textContent.trim();
        header.appendChild(title);
      } else {
        // Default badge
        const badge = document.createElement('span');
        badge.className = 'verdict-badge';
        badge.textContent = 'Our Recommendation';
        header.appendChild(badge);

        const title = document.createElement('h3');
        title.className = 'verdict-title';
        title.textContent = cells[0].textContent.trim();
        header.appendChild(title);
      }

      card.appendChild(header);
      return;
    }

    // Second row: Product image and name (optional)
    if (index === 1 && cells[0].querySelector('img')) {
      const product = document.createElement('div');
      product.className = 'verdict-product';

      const img = cells[0].querySelector('img');
      if (img) {
        const imageWrapper = document.createElement('div');
        imageWrapper.className = 'verdict-product-image';
        imageWrapper.appendChild(img.cloneNode(true));
        product.appendChild(imageWrapper);
      }

      if (cells.length > 1) {
        const productInfo = document.createElement('div');
        productInfo.className = 'verdict-product-info';
        productInfo.innerHTML = cells[1].innerHTML;
        product.appendChild(productInfo);
      }

      card.appendChild(product);
      return;
    }

    // Main content/reasoning
    const content = document.createElement('div');
    content.className = 'verdict-content';
    content.innerHTML = cells[0].innerHTML;
    card.appendChild(content);
  });

  // Check for CTA link
  const ctaLink = card.querySelector('a');
  if (ctaLink) {
    const ctaWrapper = document.createElement('div');
    ctaWrapper.className = 'verdict-cta';
    ctaLink.className = 'verdict-button';
    ctaWrapper.appendChild(ctaLink.cloneNode(true));

    // Remove original link from content
    card.querySelector('a')?.remove();
    card.appendChild(ctaWrapper);
  }

  // Replace block content
  block.innerHTML = '';
  block.appendChild(card);
}
