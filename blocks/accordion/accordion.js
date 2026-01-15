/**
 * Accordion Block for Dyson
 * Expandable FAQ/content sections with smooth animations
 */

export default function decorate(block) {
  const items = [...block.children];

  items.forEach((item) => {
    const header = item.children[0];
    const content = item.children[1];

    if (!header || !content) return;

    // Set up accordion structure
    item.classList.add('accordion-item');
    header.classList.add('accordion-header');
    content.classList.add('accordion-content');

    // Create toggle button
    const button = document.createElement('button');
    button.className = 'accordion-toggle';
    button.setAttribute('aria-expanded', 'false');
    button.innerHTML = `
      <span class="accordion-title">${header.innerHTML}</span>
      <span class="accordion-icon">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M6 9l6 6 6-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </span>
    `;

    // Wrap content for animation
    const contentWrapper = document.createElement('div');
    contentWrapper.className = 'accordion-content-wrapper';
    contentWrapper.innerHTML = content.innerHTML;
    content.innerHTML = '';
    content.appendChild(contentWrapper);
    content.setAttribute('aria-hidden', 'true');

    // Replace header with button
    header.innerHTML = '';
    header.appendChild(button);

    // Toggle functionality
    button.addEventListener('click', () => {
      const isExpanded = button.getAttribute('aria-expanded') === 'true';

      // Close other items if single-expand mode
      if (block.classList.contains('single-expand') && !isExpanded) {
        block.querySelectorAll('.accordion-item.active').forEach((activeItem) => {
          if (activeItem !== item) {
            activeItem.classList.remove('active');
            activeItem.querySelector('.accordion-toggle').setAttribute('aria-expanded', 'false');
            activeItem.querySelector('.accordion-content').setAttribute('aria-hidden', 'true');
          }
        });
      }

      // Toggle current item
      item.classList.toggle('active');
      button.setAttribute('aria-expanded', !isExpanded);
      content.setAttribute('aria-hidden', isExpanded);
    });
  });

  // Open first item if specified
  if (block.classList.contains('first-open')) {
    const firstItem = block.querySelector('.accordion-item');
    if (firstItem) {
      firstItem.classList.add('active');
      firstItem.querySelector('.accordion-toggle').setAttribute('aria-expanded', 'true');
      firstItem.querySelector('.accordion-content').setAttribute('aria-hidden', 'false');
    }
  }
}
