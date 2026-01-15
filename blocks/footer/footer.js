import { getMetadata } from '../../scripts/aem.js';
import { loadFragment } from '../fragment/fragment.js';

/**
 * loads and decorates the footer
 * @param {Element} block The footer block element
 */
export default async function decorate(block) {
  // load footer as fragment
  const footerMeta = getMetadata('footer');
  const footerPath = footerMeta ? new URL(footerMeta, window.location).pathname : '/footer';
  const fragment = await loadFragment(footerPath);

  // decorate footer DOM
  block.textContent = '';
  const footer = document.createElement('div');
  while (fragment.firstElementChild) footer.append(fragment.firstElementChild);

  // Add classes to footer sections for styling
  const sections = footer.querySelectorAll(':scope > div');
  if (sections.length >= 1) {
    // First section contains the link columns
    sections[0].classList.add('footer-links');
    // Make the inner divs into columns
    const columns = sections[0].querySelectorAll(':scope > div');
    columns.forEach((col) => col.classList.add('footer-column'));
  }
  if (sections.length >= 2) {
    sections[1].classList.add('footer-legal');
  }
  if (sections.length >= 3) {
    sections[2].classList.add('footer-copyright');
  }

  block.append(footer);
}
