/**
 * Video Block for Dyson
 * Responsive video embeds with lazy loading and custom controls
 */

export default function decorate(block) {
  const content = block.querySelector('a')?.href || block.textContent.trim();
  const videoData = parseVideoUrl(content);

  if (!videoData) {
    block.innerHTML = '<p class="video-error">Invalid video URL</p>';
    return;
  }

  // Create video container
  const container = document.createElement('div');
  container.className = 'video-container';

  if (videoData.type === 'youtube') {
    createYouTubeEmbed(container, videoData.id, block.classList.contains('autoplay'));
  } else if (videoData.type === 'vimeo') {
    createVimeoEmbed(container, videoData.id, block.classList.contains('autoplay'));
  } else if (videoData.type === 'mp4') {
    createNativeVideo(container, videoData.url, block.classList.contains('autoplay'));
  }

  block.innerHTML = '';
  block.appendChild(container);
}

function parseVideoUrl(url) {
  // YouTube
  const youtubeMatch = url.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/
  );
  if (youtubeMatch) {
    return { type: 'youtube', id: youtubeMatch[1] };
  }

  // Vimeo
  const vimeoMatch = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if (vimeoMatch) {
    return { type: 'vimeo', id: vimeoMatch[1] };
  }

  // Direct MP4/video URL
  if (url.match(/\.(mp4|webm|ogg)(\?|$)/i)) {
    return { type: 'mp4', url };
  }

  return null;
}

function createYouTubeEmbed(container, videoId, autoplay) {
  // Create placeholder with thumbnail for lazy loading
  const placeholder = document.createElement('div');
  placeholder.className = 'video-placeholder';
  placeholder.style.backgroundImage = `url(https://img.youtube.com/vi/${videoId}/maxresdefault.jpg)`;

  const playButton = document.createElement('button');
  playButton.className = 'video-play-button';
  playButton.setAttribute('aria-label', 'Play video');
  playButton.innerHTML = `
    <svg width="68" height="48" viewBox="0 0 68 48">
      <path class="play-bg" d="M66.52,7.74c-0.78-2.93-2.49-5.41-5.42-6.19C55.79,.13,34,0,34,0S12.21,.13,6.9,1.55 C3.97,2.33,2.27,4.81,1.48,7.74C0.06,13.05,0,24,0,24s0.06,10.95,1.48,16.26c0.78,2.93,2.49,5.41,5.42,6.19 C12.21,47.87,34,48,34,48s21.79-0.13,27.1-1.55c2.93-0.78,4.64-3.26,5.42-6.19C67.94,34.95,68,24,68,24S67.94,13.05,66.52,7.74z" fill="#212121" fill-opacity="0.8"/>
      <path d="M 45,24 27,14 27,34" fill="#fff"/>
    </svg>
  `;

  placeholder.appendChild(playButton);
  container.appendChild(placeholder);

  // Load iframe on click
  placeholder.addEventListener('click', () => {
    const iframe = document.createElement('iframe');
    iframe.className = 'video-iframe';
    iframe.src = `https://www.youtube.com/embed/${videoId}?autoplay=1&rel=0&modestbranding=1`;
    iframe.setAttribute('frameborder', '0');
    iframe.setAttribute('allowfullscreen', '');
    iframe.setAttribute('allow', 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture');
    iframe.setAttribute('title', 'YouTube video player');
    container.innerHTML = '';
    container.appendChild(iframe);
  });

  // Auto-load if autoplay
  if (autoplay) {
    placeholder.click();
  }
}

function createVimeoEmbed(container, videoId, autoplay) {
  const iframe = document.createElement('iframe');
  iframe.className = 'video-iframe';
  iframe.src = `https://player.vimeo.com/video/${videoId}?${autoplay ? 'autoplay=1&' : ''}title=0&byline=0&portrait=0`;
  iframe.setAttribute('frameborder', '0');
  iframe.setAttribute('allowfullscreen', '');
  iframe.setAttribute('allow', 'autoplay; fullscreen; picture-in-picture');
  iframe.setAttribute('title', 'Vimeo video player');
  container.appendChild(iframe);
}

function createNativeVideo(container, url, autoplay) {
  const video = document.createElement('video');
  video.className = 'video-native';
  video.controls = true;
  video.preload = 'metadata';
  video.playsInline = true;

  if (autoplay) {
    video.autoplay = true;
    video.muted = true;
  }

  const source = document.createElement('source');
  source.src = url;
  source.type = `video/${url.split('.').pop().split('?')[0]}`;

  video.appendChild(source);
  video.innerHTML += 'Your browser does not support the video tag.';
  container.appendChild(video);
}
