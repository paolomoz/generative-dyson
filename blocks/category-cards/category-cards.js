/**
 * Category Cards block - displays horizontal category tiles
 * @param {Element} block The block element
 */
export default function decorate(block) {
  // Each row in the block is a category card
  // Structure: image | label (with optional link)
  const rows = [...block.children];

  rows.forEach((row) => {
    const cols = [...row.children];
    if (cols.length >= 2) {
      // First column is image
      cols[0].classList.add('category-cards-image');
      // Second column is label
      cols[1].classList.add('category-cards-label');
    }
  });
}
