const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const players = new Map();
let viewerOpen = false;

function autoplayAllowed(container) {
  return container?.hasAttribute('data-autoplay') || !reducedMotion.matches;
}

function player(container) {
  const video = container.querySelector('video');
  const playButton = container.querySelector('[data-play]');
  const restartButton = container.querySelector('[data-replay]');
  const status = container.querySelector('.play-status');
  const disclosure = container.matches('details') ? container : null;
  let attempt = null;
  let wanted = container.hasAttribute('data-autoplay') && autoplayAllowed(container);
  const bounds = video.getBoundingClientRect();
  let visible = bounds.bottom > 0 && bounds.top < innerHeight && bounds.right > 0 && bounds.left < innerWidth;
  video.defaultMuted = true;
  video.muted = true;
  video.playsInline = true;

  function eligible() {
    return wanted && visible && !document.hidden && !viewerOpen && (!disclosure || disclosure.open);
  }

  function stop(message = '') {
    attempt = null;
    video.autoplay = false;
    video.pause();
    playButton.textContent = 'Play';
    playButton.disabled = restartButton.disabled = false;
    status.textContent = message;
  }

  function sync() {
    if (!eligible()) { stop(); return; }
    if (attempt || !video.paused) return;
    const current = {};
    attempt = current;
    video.muted = true;
    video.autoplay = true;
    video.preload = 'auto';
    playButton.textContent = 'Loading…';
    playButton.disabled = restartButton.disabled = true;
    status.textContent = 'Loading clip…';
    if (video.error) video.load();
    const failed = () => {
      if (attempt === current) {
        stop('Tap Play to start.');
      }
    };
    // Keep play() inside a button or touch handler when Safari needs a gesture.
    let playing;
    try { playing = video.play(); } catch { failed(); return; }
    Promise.resolve(playing).then(() => {
      if (attempt !== current) return;
      attempt = null;
      if (!eligible()) { stop(); return; }
      playButton.disabled = restartButton.disabled = false;
      playButton.textContent = 'Pause';
      status.textContent = '';
    }, failed);
  }

  playButton.addEventListener('click', () => { wanted = video.paused || !wanted; sync(); });
  restartButton.addEventListener('click', () => {
    stop();
    video.currentTime = 0;
    wanted = true;
    sync();
  });
  for (const event of ['loadeddata', 'canplay']) video.addEventListener(event, sync);
  video.addEventListener('pause', () => { if (!attempt && video.paused) playButton.textContent = 'Play'; });
  video.addEventListener('play', () => {
    if (!eligible()) stop();
    else if (!attempt) playButton.textContent = 'Pause';
  });
  video.addEventListener('error', () => {
    wanted = false;
    stop('The clip could not load. Use Play or open its MP4 link.');
  }, true);
  reducedMotion.addEventListener('change', () => {
    if (!autoplayAllowed(container)) { wanted = false; sync(); }
  });
  if (disclosure) disclosure.addEventListener('toggle', () => {
    wanted = disclosure.open && !reducedMotion.matches;
    sync();
  });
  const observer = new IntersectionObserver(entries => {
    visible = entries[0].isIntersecting;
    sync();
  });
  observer.observe(video);
  players.set(video, {sync});
}

document.querySelectorAll('[data-player]').forEach(player);
window.addEventListener('pageshow', () => players.forEach(controller => controller.sync()));
for (const type of ['touchend', 'click', 'keydown']) document.addEventListener(type, event => {
  if (event.target instanceof Element && event.target.closest('[data-play], [data-replay], .media-expand, .media-close')) return;
  players.forEach(controller => controller.sync());
}, {passive: true});
document.addEventListener('visibilitychange', () => {
  players.forEach(controller => controller.sync());
  if (document.hidden && activeMedia instanceof HTMLVideoElement) activeMedia.pause();
});

// A modal fills the viewport on every client. The Fullscreen API also hides
// browser chrome where supported. Direct image and MP4 links work without JS.
const viewer = document.createElement('dialog');
viewer.className = 'media-viewer';
viewer.setAttribute('aria-label', 'Full-screen media');
const closeButton = document.createElement('button');
closeButton.className = 'media-close';
closeButton.type = 'button';
closeButton.textContent = '×';
closeButton.setAttribute('aria-label', 'Close full-screen media');
const message = document.createElement('p');
message.setAttribute('role', 'status');
viewer.append(closeButton, message);
document.body.append(viewer);
let activeMedia = null;
let opener = null;
let nativeFullscreen = false;

function closeViewer() {
  if (document.fullscreenElement === viewer) document.exitFullscreen().catch(() => {});
  viewer.close();
}
closeButton.addEventListener('click', closeViewer);
viewer.addEventListener('keydown', event => {
  // Native controls need the browser's Tab order when they are visible.
  if (event.key !== 'Tab' || activeMedia?.controls) return;
  const controls = activeMedia instanceof HTMLVideoElement ? [closeButton, activeMedia] : [closeButton];
  const current = controls.indexOf(document.activeElement);
  const next = (current + (event.shiftKey ? -1 : 1) + controls.length) % controls.length;
  event.preventDefault();
  controls[next].focus();
});
viewer.addEventListener('close', () => {
  if (activeMedia instanceof HTMLVideoElement) {
    activeMedia.pause();
    activeMedia.removeAttribute('src');
    activeMedia.load();
  }
  activeMedia?.remove();
  activeMedia = null;
  nativeFullscreen = false;
  viewerOpen = false;
  players.forEach(controller => controller.sync());
  opener?.focus({preventScroll: true});
});
document.addEventListener('fullscreenchange', () => {
  if (document.fullscreenElement === viewer) nativeFullscreen = true;
  else if (nativeFullscreen && viewer.open) viewer.close();
});

function openViewer(trigger, original, src) {
  opener = trigger;
  viewerOpen = true;
  players.forEach(controller => controller.sync());
  const isVideo = original instanceof HTMLVideoElement;
  message.textContent = isVideo ? 'Loading video…' : 'Loading image…';
  const media = document.createElement(isVideo ? 'video' : 'img');
  const label = original.getAttribute('alt') || original.getAttribute('aria-label') || 'Prototype view';
  if (isVideo) {
    media.setAttribute('aria-label', label);
    media.setAttribute('aria-description', 'Show playback controls');
    media.setAttribute('role', 'button');
    media.tabIndex = 0;

    const showControls = event => {
      event.preventDefault();
      media.controls = true;
      media.removeAttribute('role');
      media.removeAttribute('aria-description');
      media.removeEventListener('click', showControls);
    };
    media.addEventListener('click', showControls);
    media.addEventListener('keydown', event => {
      if (media.controls || (event.key !== 'Enter' && event.key !== ' ')) return;
      showControls(event);
    });

    media.autoplay = original.autoplay;
    media.preload = 'auto';
    media.loop = true;
    media.defaultMuted = true;
    media.muted = true;
    media.playsInline = true;
    media.addEventListener('loadedmetadata', () => { media.currentTime = original.currentTime; }, {once: true});
  } else {
    media.alt = label;
  }
  media.addEventListener(isVideo ? 'loadeddata' : 'load', () => {
    if (activeMedia === media && viewer.open) message.textContent = '';
  }, {once: true});
  media.addEventListener('error', () => {
    if (activeMedia === media && viewer.open) {
      message.textContent = 'This view could not load. Close it and use the direct file link to retry.';
    }
  });
  media.src = src;
  activeMedia = media;
  viewer.insertBefore(media, message);
  viewer.showModal();
  closeButton.focus();
  if (viewer.requestFullscreen) viewer.requestFullscreen().catch(() => {});
  if (isVideo && autoplayAllowed(original.closest('[data-player]'))) media.play().catch(() => {});
}

document.querySelectorAll('a:has(img)').forEach(link => {
  const image = link.querySelector('img');
  link.setAttribute('aria-haspopup', 'dialog');
  link.addEventListener('click', event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    openViewer(link, image, image.currentSrc || link.href);
  });
});
document.querySelectorAll('video').forEach(video => {
  video.classList.add('media-expand');
  video.tabIndex = 0;
  video.setAttribute('role', 'button');
  video.setAttribute('aria-description', 'Open full screen');
  video.setAttribute('aria-haspopup', 'dialog');
  const open = () => {
    // A poster can be visible before the browser selects the nested MP4.
    const src = video.currentSrc || video.src || video.querySelector('source[src]')?.src;
    openViewer(video, video, src);
  };
  video.addEventListener('click', open);
  video.addEventListener('keydown', event => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    open();
  });
});
