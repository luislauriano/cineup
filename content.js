let config = {
  kickChannel: 'jeielup',
  odyseeChannel: '@ojeielup',
  enabled: true
};

let latestVideo = null;
let displayMode = 'kick'; // Default: Kick full screen. Toggle cycles: kick ↔ split (Mini Cam)
let checkInterval = null;

// Kick video element reference and saved position for mini cam mode
let kickVideoEl = null;
let kickVideoOriginalParent = null;
let kickVideoOriginalNext = null;
let theaterModeObserver = null;
let fullscreenChangeHandler = null;
let repositionBtnFn = null;
let toggleBtnEl = null;

// Load settings from storage
function loadSettings(callback) {
  chrome.storage.local.get(['kickChannel', 'odyseeChannel', 'enabled'], (data) => {
    config.kickChannel = (data.kickChannel || config.kickChannel).toLowerCase().trim();
    config.odyseeChannel = ((data.odyseeChannel && data.odyseeChannel !== '@jeielup:a') ? data.odyseeChannel : config.odyseeChannel).trim();
    config.enabled = data.enabled !== undefined ? data.enabled : config.enabled;
    if (callback) callback();
  });
}

// Fetch video details via background script
function fetchOdyseeVideo(callback) {
  if (latestVideo && latestVideo.channel === config.odyseeChannel) {
    if (callback) callback(latestVideo.data);
    return;
  }

  try {
    chrome.runtime.sendMessage({
      type: 'FETCH_ODYSEE_LATEST',
      channelName: config.odyseeChannel
    }, (response) => {
      if (chrome.runtime.lastError) {
        console.warn('cineUP: Connection to background script failed:', chrome.runtime.lastError.message);
        if (callback) callback(null);
        return;
      }
      if (response && response.success && response.video) {
        latestVideo = {
          channel: config.odyseeChannel,
          data: response.video
        };
        if (callback) callback(response.video);
      } else {
        console.warn('cineUP: Could not fetch video from Odysee.', response ? response.error : 'No response');
        if (callback) callback(null);
      }
    });
  } catch (err) {
    console.warn('cineUP: Error sending message to background script:', err.message);
    if (callback) callback(null);
  }
}

// Determine if we are on the target channel main page
function isOnTargetChannel() {
  const path = window.location.pathname.replace(/^\/|\/$/g, '').toLowerCase();
  console.log('cineUP: Checking channel path. Current URL path:', path, '| Configured Kick channel:', config.kickChannel);
  // Handle empty path or pages like 'search', 'following', etc.
  const ignoredPaths = ['', 'search', 'following', 'browse', 'videos', 'clips', 'chat', 'settings'];
  if (ignoredPaths.includes(path)) return false;
  
  // Must be exactly the channel name (e.g. 'jeielup')
  return path === config.kickChannel;
}

// Find Kick player or offline banner
function findTargetContainer() {
  console.log('cineUP: Looking for target container...');
  // 1. Live player container (Kick video player)
  const videoEl = document.getElementById('video-player') || document.querySelector('video');
  if (videoEl) {
    const container = videoEl.closest('.relative') || videoEl.parentElement;
    console.log('cineUP: Live video player element found!', videoEl, 'Container:', container);
    return { element: container, type: 'live' };
  }

  // 2. Offline banner
  // Find any element containing the text 'está off-line' or 'OFFLINE'
  // and has classes resembling the banner.
  const divs = document.querySelectorAll('div');
  for (const div of divs) {
    if (div.children.length === 0 && div.textContent && 
        (div.textContent.includes('está off-line') || div.textContent.includes('OFFLINE'))) {
      
      // Get the main banner wrapper (usually has bg-background-light or border/rounded classes)
      const bannerWrapper = div.closest('.relative.flex.w-full.items-center');
      if (bannerWrapper) {
        console.log('cineUP: Offline banner found!', bannerWrapper);
        return { element: bannerWrapper, type: 'offline' };
      }
    }
  }

  console.log('cineUP: No target container (player or offline banner) found on page yet.');
  return null;
}

// Main engine: check page, find container, fetch video, inject player
function runEngine() {
  if (!config.enabled) {
    console.log('cineUP: Extension is disabled.');
    return;
  }

  if (!isOnTargetChannel()) {
    console.log('cineUP: Not on target channel page. Skipping injection.');
    return;
  }

  const target = findTargetContainer();
  if (!target) {
    console.log('cineUP: Target container not found yet, will retry...');
    return;
  }

  if (document.getElementById('cineup-wrapper')) {
    console.log('cineUP: Already injected.');
    return;
  }

  fetchOdyseeVideo((video) => {
    if (!video) {
      console.warn('cineUP: No Odysee video available to inject.');
      return;
    }
    console.log('cineUP: Injecting Odysee player for video:', video.name);
    injectOdyseePlayer(target, video);
  });
}

// Inject Odysee video iframe
function injectOdyseePlayer(target, video) {
  // Check if already injected
  if (document.getElementById('cineup-wrapper')) {
    return;
  }

  const container = target.element;
  const isLive = target.type === 'live';

  // Tag original children
  Array.from(container.children).forEach(child => {
    child.setAttribute('data-cineup-original', 'true');
  });

  // Create Odysee wrapper
  const wrapper = document.createElement('div');
  wrapper.id = 'cineup-wrapper';
  wrapper.className = isLive ? 'cineup-live-wrapper' : 'cineup-offline-wrapper';

  // Create iframe
  const iframe = document.createElement('iframe');
  iframe.id = 'cineup-player-iframe';
  const name = video.name;
  const claimId = video.claim_id;
  iframe.src = `https://odysee.com/$/embed/${name}/${claimId}?autoplay=true`;
  iframe.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
  iframe.setAttribute('allowfullscreen', 'true');

  wrapper.appendChild(iframe);

  // White rectangle / Mini Cam box
  const greenBox = document.createElement('div');
  greenBox.id = 'cineup-green-box';

  // Find and store Kick video reference for mini cam mode
  kickVideoEl = container.querySelector('video');
  kickVideoOriginalParent = null;
  kickVideoOriginalNext = null;

  // Create floating toggle button — all styles inline to bypass Kick's CSS resets
  const toggleBtn = document.createElement('button');
  toggleBtn.id = 'cineup-toggle-btn';

  function applyBtnBaseStyles() {
    Object.assign(toggleBtn.style, {
      position: 'fixed',
      zIndex: '2147483647',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      width: '32px',
      height: '32px',
      padding: '0',
      borderRadius: '50%',
      border: '1.5px solid rgba(83,252,24,0.5)',
      background: 'rgba(11,13,16,0.80)',
      backdropFilter: 'blur(10px)',
      color: '#ffffff',
      cursor: 'pointer',
      boxShadow: '0 2px 10px rgba(0,0,0,0.5)',
      transition: 'all 0.2s ease',
      outline: 'none',
      userSelect: 'none',
      boxSizing: 'border-box',
      visibility: 'visible',
      opacity: '1',
      pointerEvents: 'auto'
    });
  }

  applyBtnBaseStyles();
  updateToggleButtonText(toggleBtn);

  toggleBtn.addEventListener('mouseenter', () => {
    toggleBtn.style.boxShadow = '0 6px 24px rgba(83,252,24,0.35)';
    toggleBtn.style.borderColor = '#53fc18';
    toggleBtn.style.color = '#53fc18';
    toggleBtn.style.transform = 'translateY(-2px)';
  });
  toggleBtn.addEventListener('mouseleave', () => {
    applyBtnBaseStyles();
    updateToggleButtonText(toggleBtn);
  });

  toggleBtn.addEventListener('click', () => {
    // First click leaves 'odysee' init state; after that, toggles between 'split' and 'kick'
    if (displayMode === 'odysee' || displayMode === 'kick') {
      displayMode = 'split';
    } else {
      displayMode = 'kick';
    }
    updateVisibility(container, wrapper, isLive);
    applyBtnBaseStyles();
    updateToggleButtonText(toggleBtn);
  });

  // Position container elements
  container.style.position = 'relative';

  container.appendChild(wrapper);
  container.appendChild(greenBox);

  // Append button to body but position it inside the content area using container's rect
  document.body.appendChild(toggleBtn);
  toggleBtnEl = toggleBtn;

  function repositionBtn() {
    const rect = container.getBoundingClientRect();
    toggleBtn.style.top = (rect.top + 12) + 'px';
    toggleBtn.style.left = (rect.left + 12) + 'px';
    toggleBtn.style.bottom = '';
    toggleBtn.style.right = '';
  }
  repositionBtnFn = repositionBtn;

  repositionBtn();
  window.addEventListener('resize', repositionBtn);
  window.addEventListener('scroll', repositionBtn, { passive: true });

  // Detect theater mode (chat minimizado) and adjust mini cam positioning
  setupTheaterModeDetection(container);

  // Apply initial visibility
  updateVisibility(container, wrapper, isLive);
}

// Update mini cam position class based on container width vs viewport or fullscreen
function updateMiniCamPosition(container) {
  const greenBox = document.getElementById('cineup-green-box');
  if (!greenBox) return;
  const isTheater = container.getBoundingClientRect().width / window.innerWidth > 0.85;
  const isFullscreen = !!document.fullscreenElement;
  greenBox.classList.toggle('cineup-theater-cam', isTheater || isFullscreen);
}

// Watch for container resize (theater/chat toggle) and fullscreen changes
function setupTheaterModeDetection(container) {
  if (theaterModeObserver) theaterModeObserver.disconnect();
  theaterModeObserver = new ResizeObserver(() => {
    updateMiniCamPosition(container);
    if (repositionBtnFn) repositionBtnFn();
  });
  theaterModeObserver.observe(container);

  // Fullscreen detection
  if (fullscreenChangeHandler) {
    document.removeEventListener('fullscreenchange', fullscreenChangeHandler);
  }
  fullscreenChangeHandler = () => {
    updateMiniCamPosition(container);
    if (repositionBtnFn) repositionBtnFn();
    // Move button inside/outside the fullscreen element so it stays visible
    if (document.fullscreenElement) {
      document.fullscreenElement.appendChild(toggleBtnEl);
    } else if (toggleBtnEl && toggleBtnEl.parentElement !== document.body) {
      document.body.appendChild(toggleBtnEl);
    }
  };
  document.addEventListener('fullscreenchange', fullscreenChangeHandler);

  updateMiniCamPosition(container); // check immediately
}

function updateToggleButtonText(btn) {
  // Tiny icon-only button — icon changes per mode
  if (displayMode === 'odysee' || displayMode === 'kick') {
    // Icon: picture-in-picture — clicking goes to Mini Cam
    btn.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="20" height="20" rx="2"/><rect x="13" y="13" width="7" height="7" rx="1"/></svg>`;
    btn.title = 'Mini Cam';
  } else {
    // Icon: play — clicking goes to Kick full screen
    btn.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 3 19 12 5 21 5 3"/></svg>`;
    btn.title = 'Assistir Kick';
  }
}

function updateVisibility(container, wrapper, isLive) {
  const originalChildren = container.querySelectorAll('[data-cineup-original="true"]');
  const greenBox = document.getElementById('cineup-green-box');

  // Helper: restore Kick video to its original DOM position
  function restoreKickVideo() {
    const v = greenBox ? greenBox.querySelector('video') : null;
    if (v && kickVideoOriginalParent) {
      v.style.cssText = '';
      v.removeAttribute('controls');
      if (kickVideoOriginalNext) {
        kickVideoOriginalParent.insertBefore(v, kickVideoOriginalNext);
      } else {
        kickVideoOriginalParent.appendChild(v);
      }
      kickVideoOriginalParent = null;
      kickVideoOriginalNext = null;
    }
  }

  // Reset wrapper display
  wrapper.className = isLive ? 'cineup-live-wrapper' : 'cineup-offline-wrapper';
  wrapper.style.display = '';

  if (greenBox) greenBox.style.display = 'none';

  // Reset original children visibility
  originalChildren.forEach(child => { child.style.display = ''; });

  if (displayMode === 'odysee') {
    // Odysee full screen, Kick hidden (initial load state)
    restoreKickVideo();
    const currentVideo = container.querySelector('video');
    if (currentVideo) currentVideo.pause();
    originalChildren.forEach(child => { child.style.display = 'none'; });

  } else if (displayMode === 'kick') {
    // Kick full screen, Odysee hidden
    restoreKickVideo();
    wrapper.style.display = 'none';
    originalChildren.forEach(child => { child.style.display = ''; });
    const currentVideo = container.querySelector('video');
    if (currentVideo) currentVideo.play().catch(() => {});

  } else if (displayMode === 'split') {
    // Mini Cam: Odysee full screen + Kick video in the mini box (no controls)
    originalChildren.forEach(child => { child.style.display = 'none'; });
    wrapper.style.display = '';

    if (greenBox && kickVideoEl && !greenBox.contains(kickVideoEl)) {
      // Save original position
      kickVideoOriginalParent = kickVideoEl.parentElement;
      kickVideoOriginalNext = kickVideoEl.nextSibling;

      // Style video to fill the box, no controls
      kickVideoEl.style.width = '100%';
      kickVideoEl.style.height = '100%';
      kickVideoEl.style.objectFit = 'cover';
      kickVideoEl.style.display = 'block';
      kickVideoEl.style.pointerEvents = 'none';
      kickVideoEl.removeAttribute('controls');
      greenBox.appendChild(kickVideoEl);
      kickVideoEl.play().catch(() => {});
    }

    if (greenBox) greenBox.style.display = 'block';
  }
}

// Remove extension elements from page
function removeInjectedElements() {
  const wrapper = document.getElementById('cineup-wrapper');
  const toggleBtn = document.getElementById('cineup-toggle-btn');
  const greenBox = document.getElementById('cineup-green-box');

  // Restore Kick video if it was moved into the mini cam box
  if (greenBox) {
    const movedVideo = greenBox.querySelector('video');
    if (movedVideo && kickVideoOriginalParent) {
      movedVideo.style.cssText = '';
      movedVideo.removeAttribute('controls');
      if (kickVideoOriginalNext) {
        kickVideoOriginalParent.insertBefore(movedVideo, kickVideoOriginalNext);
      } else {
        kickVideoOriginalParent.appendChild(movedVideo);
      }
      kickVideoOriginalParent = null;
      kickVideoOriginalNext = null;
    }
  }

  if (wrapper) {
    const container = wrapper.parentElement;
    if (container) {
      const originalChildren = container.querySelectorAll('[data-cineup-original="true"]');
      originalChildren.forEach(child => {
        child.removeAttribute('data-cineup-original');
        child.style.display = '';
      });
    }
    wrapper.remove();
  }

  if (toggleBtn) toggleBtn.remove();
  if (greenBox) greenBox.remove();
  if (theaterModeObserver) {
    theaterModeObserver.disconnect();
    theaterModeObserver = null;
  }
  if (fullscreenChangeHandler) {
    document.removeEventListener('fullscreenchange', fullscreenChangeHandler);
    fullscreenChangeHandler = null;
  }
  repositionBtnFn = null;
  toggleBtnEl = null;
}

// Listen to URL updates from background script
chrome.runtime.onMessage.addListener((message) => {
  if (message.type === 'KICK_URL_CHANGED') {
    // Quick reset and rerun
    removeInjectedElements();
    loadSettings(() => {
      runEngine();
    });
  }
});

// Initialization
loadSettings(() => {
  runEngine();
  
  // Set up periodic check to handle dynamic elements loading
  if (checkInterval) clearInterval(checkInterval);
  checkInterval = setInterval(() => {
    if (isOnTargetChannel() && !document.getElementById('cineup-wrapper')) {
      runEngine();
    }
  }, 1000);
});

// Listen for storage changes
chrome.storage.onChanged.addListener(() => {
  loadSettings(() => {
    removeInjectedElements();
    runEngine();
  });
});
