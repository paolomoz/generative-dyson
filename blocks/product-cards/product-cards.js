/**
 * Product Cards Block for Dyson
 * Grid of product cards with images, specs, and CTAs
 */

export default function decorate(block) {
  const rows = [...block.children];

  // Create grid container
  const grid = document.createElement('div');
  grid.className = 'product-cards-grid';

  rows.forEach((row) => {
    const cells = [...row.children];
    const card = document.createElement('article');
    card.className = 'product-card';

    // Parse card content
    cells.forEach((cell, index) => {
      const content = cell.innerHTML.trim();
      const text = cell.textContent.trim();

      // First cell: Product image
      if (index === 0) {
        const img = cell.querySelector('img');
        if (img) {
          const imageWrapper = document.createElement('div');
          imageWrapper.className = 'product-card-image';
          imageWrapper.appendChild(img.cloneNode(true));
          card.appendChild(imageWrapper);
        }
        return;
      }

      // Second cell: Product name/title
      if (index === 1) {
        const title = document.createElement('h3');
        title.className = 'product-card-title';
        title.textContent = text;
        card.appendChild(title);
        return;
      }

      // Third cell: Price or key spec
      if (index === 2) {
        const priceWrapper = document.createElement('div');
        priceWrapper.className = 'product-card-price';

        // Check if it's a price (starts with currency symbol or number)
        if (/^[$£€\d]/.test(text)) {
          priceWrapper.innerHTML = `<span class="price">${text}</span>`;
        } else {
          priceWrapper.innerHTML = `<span class="spec-highlight">${text}</span>`;
        }
        card.appendChild(priceWrapper);
        return;
      }

      // Fourth cell: Description/features
      if (index === 3) {
        const desc = document.createElement('div');
        desc.className = 'product-card-description';
        desc.innerHTML = content;
        card.appendChild(desc);
        return;
      }

      // Fifth cell: CTA link
      if (index === 4) {
        const link = cell.querySelector('a');
        if (link) {
          const cta = document.createElement('div');
          cta.className = 'product-card-cta';
          link.className = 'product-card-button';
          cta.appendChild(link.cloneNode(true));
          card.appendChild(cta);
        }
      }
    });

    grid.appendChild(card);
  });

  // Replace block content
  block.innerHTML = '';
  block.appendChild(grid);
}
