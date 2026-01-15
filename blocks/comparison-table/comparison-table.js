/**
 * Comparison Table Block for Dyson
 * Side-by-side product comparison with sticky headers
 */

export default function decorate(block) {
  const rows = [...block.children];
  if (rows.length < 2) return;

  // First row is headers (product names/images)
  const headerRow = rows[0];
  const featureRows = rows.slice(1);

  // Create table structure
  const table = document.createElement('div');
  table.className = 'comparison-table-inner';

  // Create header section
  const header = document.createElement('div');
  header.className = 'comparison-header';

  const headerCells = [...headerRow.children];
  headerCells.forEach((cell, index) => {
    const headerCell = document.createElement('div');
    headerCell.className = `comparison-header-cell${index === 0 ? ' comparison-label' : ' comparison-product'}`;

    // Check for images (product photos)
    const img = cell.querySelector('img');
    if (img) {
      const imgWrapper = document.createElement('div');
      imgWrapper.className = 'comparison-product-image';
      imgWrapper.appendChild(img.cloneNode(true));
      headerCell.appendChild(imgWrapper);
    }

    // Product name/title
    const title = document.createElement('div');
    title.className = 'comparison-product-name';
    title.innerHTML = cell.textContent.trim() || '&nbsp;';
    headerCell.appendChild(title);

    header.appendChild(headerCell);
  });

  table.appendChild(header);

  // Create body with feature rows
  const body = document.createElement('div');
  body.className = 'comparison-body';

  featureRows.forEach((row) => {
    const featureRow = document.createElement('div');
    featureRow.className = 'comparison-row';

    [...row.children].forEach((cell, index) => {
      const featureCell = document.createElement('div');
      featureCell.className = `comparison-cell${index === 0 ? ' comparison-feature-name' : ' comparison-feature-value'}`;

      // Check for checkmark/cross indicators
      const text = cell.textContent.trim().toLowerCase();
      if (text === 'yes' || text === '✓' || text === 'true') {
        featureCell.innerHTML = '<span class="comparison-check">✓</span>';
        featureCell.classList.add('has-feature');
      } else if (text === 'no' || text === '✗' || text === 'false' || text === '-') {
        featureCell.innerHTML = '<span class="comparison-cross">—</span>';
        featureCell.classList.add('no-feature');
      } else {
        featureCell.innerHTML = cell.innerHTML;
      }

      featureRow.appendChild(featureCell);
    });

    body.appendChild(featureRow);
  });

  table.appendChild(body);

  // Replace block content
  block.innerHTML = '';
  block.appendChild(table);

  // Add mobile scroll hint if many products
  if (headerCells.length > 3) {
    const scrollHint = document.createElement('div');
    scrollHint.className = 'comparison-scroll-hint';
    scrollHint.textContent = 'Scroll to see more →';
    block.appendChild(scrollHint);
  }
}
