/**
 * Carousel Block for Dyson
 * Smooth sliding carousel with navigation and touch support
 */

export default function decorate(block) {
  const slides = [...block.children];
  if (slides.length < 2) return;

  // Create carousel structure
  const wrapper = document.createElement('div');
  wrapper.className = 'carousel-wrapper';

  const track = document.createElement('div');
  track.className = 'carousel-track';

  slides.forEach((slide, index) => {
    slide.className = 'carousel-slide';
    slide.setAttribute('data-index', index);
    track.appendChild(slide);
  });

  wrapper.appendChild(track);

  // Navigation arrows
  const prevBtn = document.createElement('button');
  prevBtn.className = 'carousel-btn carousel-btn-prev';
  prevBtn.setAttribute('aria-label', 'Previous slide');
  prevBtn.innerHTML = `
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
      <path d="M15 18l-6-6 6-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
  `;

  const nextBtn = document.createElement('button');
  nextBtn.className = 'carousel-btn carousel-btn-next';
  nextBtn.setAttribute('aria-label', 'Next slide');
  nextBtn.innerHTML = `
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
      <path d="M9 18l6-6-6-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
  `;

  // Dots navigation
  const dotsContainer = document.createElement('div');
  dotsContainer.className = 'carousel-dots';

  slides.forEach((_, index) => {
    const dot = document.createElement('button');
    dot.className = `carousel-dot${index === 0 ? ' active' : ''}`;
    dot.setAttribute('aria-label', `Go to slide ${index + 1}`);
    dot.setAttribute('data-index', index);
    dotsContainer.appendChild(dot);
  });

  // Assemble carousel
  block.innerHTML = '';
  block.appendChild(wrapper);
  block.appendChild(prevBtn);
  block.appendChild(nextBtn);
  block.appendChild(dotsContainer);

  // State
  let currentIndex = 0;
  const slideCount = slides.length;

  function updateCarousel(animate = true) {
    if (!animate) {
      track.style.transition = 'none';
    } else {
      track.style.transition = 'transform 0.4s ease';
    }
    track.style.transform = `translateX(-${currentIndex * 100}%)`;

    // Update dots
    dotsContainer.querySelectorAll('.carousel-dot').forEach((dot, i) => {
      dot.classList.toggle('active', i === currentIndex);
    });

    // Update button states
    prevBtn.disabled = currentIndex === 0 && !block.classList.contains('loop');
    nextBtn.disabled = currentIndex === slideCount - 1 && !block.classList.contains('loop');
  }

  function goToSlide(index) {
    if (block.classList.contains('loop')) {
      currentIndex = (index + slideCount) % slideCount;
    } else {
      currentIndex = Math.max(0, Math.min(index, slideCount - 1));
    }
    updateCarousel();
  }

  // Event listeners
  prevBtn.addEventListener('click', () => goToSlide(currentIndex - 1));
  nextBtn.addEventListener('click', () => goToSlide(currentIndex + 1));

  dotsContainer.querySelectorAll('.carousel-dot').forEach((dot) => {
    dot.addEventListener('click', () => {
      goToSlide(parseInt(dot.getAttribute('data-index'), 10));
    });
  });

  // Touch support
  let touchStartX = 0;
  let touchEndX = 0;

  wrapper.addEventListener('touchstart', (e) => {
    touchStartX = e.changedTouches[0].screenX;
  }, { passive: true });

  wrapper.addEventListener('touchend', (e) => {
    touchEndX = e.changedTouches[0].screenX;
    const diff = touchStartX - touchEndX;
    if (Math.abs(diff) > 50) {
      if (diff > 0) {
        goToSlide(currentIndex + 1);
      } else {
        goToSlide(currentIndex - 1);
      }
    }
  }, { passive: true });

  // Keyboard navigation
  block.setAttribute('tabindex', '0');
  block.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') {
      goToSlide(currentIndex - 1);
    } else if (e.key === 'ArrowRight') {
      goToSlide(currentIndex + 1);
    }
  });

  // Auto-play if specified
  if (block.classList.contains('autoplay')) {
    const interval = parseInt(block.dataset.interval, 10) || 5000;
    setInterval(() => goToSlide(currentIndex + 1), interval);
  }

  // Initial state
  updateCarousel(false);
}
