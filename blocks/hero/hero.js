/**
 * Hero Block
 * Supports both image and video backgrounds with overlay content
 */

export default function decorate(block) {
  const rows = [...block.children];
  if (rows.length === 0) return;

  // First row is the media (image or video)
  const mediaRow = rows[0];
  const contentRow = rows[1];

  // Check for video link in media row
  const videoLink = mediaRow.querySelector('a[href*=".mp4"], a[href*=".webm"], a[href*="video"]');
  const picture = mediaRow.querySelector('picture');

  // Create media container
  const mediaContainer = document.createElement('div');
  mediaContainer.className = 'hero-media';

  if (videoLink) {
    // Video hero
    block.classList.add('hero-video');

    const video = document.createElement('video');
    video.className = 'hero-video-element';
    video.src = videoLink.href;
    video.autoplay = true;
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.setAttribute('playsinline', '');

    // Use picture as poster if available
    const posterImg = mediaRow.querySelector('img');
    if (posterImg) {
      video.poster = posterImg.src;
    }

    mediaContainer.appendChild(video);

    // Add play/pause button
    const playPauseBtn = document.createElement('button');
    playPauseBtn.className = 'hero-play-pause';
    playPauseBtn.setAttribute('aria-label', 'Pause video');
    playPauseBtn.innerHTML = `
      <svg class="hero-pause-icon" viewBox="0 0 24 24" width="20" height="20">
        <rect x="6" y="4" width="4" height="16" fill="currentColor"/>
        <rect x="14" y="4" width="4" height="16" fill="currentColor"/>
      </svg>
      <svg class="hero-play-icon" viewBox="0 0 24 24" width="20" height="20" style="display:none">
        <polygon points="6,4 20,12 6,20" fill="currentColor"/>
      </svg>
    `;

    playPauseBtn.addEventListener('click', () => {
      if (video.paused) {
        video.play();
        playPauseBtn.querySelector('.hero-pause-icon').style.display = '';
        playPauseBtn.querySelector('.hero-play-icon').style.display = 'none';
        playPauseBtn.setAttribute('aria-label', 'Pause video');
      } else {
        video.pause();
        playPauseBtn.querySelector('.hero-pause-icon').style.display = 'none';
        playPauseBtn.querySelector('.hero-play-icon').style.display = '';
        playPauseBtn.setAttribute('aria-label', 'Play video');
      }
    });

    block.appendChild(playPauseBtn);
  } else if (picture) {
    // Image hero
    mediaContainer.appendChild(picture.cloneNode(true));
  }

  // Create content container
  const contentContainer = document.createElement('div');
  contentContainer.className = 'hero-content';

  if (contentRow) {
    // Move content from second row
    contentContainer.innerHTML = contentRow.innerHTML;
  }

  // Rebuild block structure
  block.innerHTML = '';
  block.appendChild(mediaContainer);
  block.appendChild(contentContainer);

  // Add overlay for video
  if (videoLink) {
    const overlay = document.createElement('div');
    overlay.className = 'hero-overlay';
    block.insertBefore(overlay, contentContainer);
  }
}
