/**
 * FAAH on Dino - Content Script
 *
 * This script is INJECTED by Chrome into the Dino game page.
 * It hooks into the game's internal state to detect crashes
 * and plays the FAAH sound effect. 🦕💥
 *
 * HOW CHROME EXTENSIONS WORK (for learning):
 * - content_script.js runs inside the TARGET web page's context
 * - It has access to the DOM (document, window) of that page
 * - It cannot directly access Chrome APIs like chrome.storage without message passing
 * - The manifest.json tells Chrome WHEN and WHERE to inject this script
 */

(function () {
  'use strict';

  // ──────────────────────────────────────────
  // 1. CONFIGURATION
  // ──────────────────────────────────────────
  // Try MP3 first, then fall back to WAV (WAV is generated locally)
  const SOUND_URL = chrome.runtime.getURL('sounds/faah.mp3');
  const SOUND_URL_WAV = chrome.runtime.getURL('sounds/faah.wav');
  // chrome.runtime.getURL() converts a relative path inside our extension
  // into a full URL that the browser can load. This is the correct way
  // to reference extension assets from a content script.

  let isEnabled = true;        // Can be toggled from the popup
  let hasCrashed = false;      // Track crash state to avoid repeat sounds
  let audio = null;            // Audio element we'll reuse
  let volumeLevel = 0.85;      // Default volume (0.0 to 1.0)
  let observerInterval = null; // Polling interval ID

  // ──────────────────────────────────────────
  // 2. LOAD SETTINGS FROM CHROME STORAGE
  // ──────────────────────────────────────────
  // chrome.storage.sync persists settings across devices (synced to Google account)
  // chrome.storage.local is device-only. We use sync for user preferences.
  chrome.storage.sync.get({ faahEnabled: true, faahVolume: 85 }, (settings) => {
    isEnabled = settings.faahEnabled;
    volumeLevel = settings.faahVolume / 100;
    console.log('[FAAH Dino] Settings loaded:', settings);
    initExtension();
  });

  // ──────────────────────────────────────────
  // 3. LISTEN FOR SETTINGS CHANGES FROM POPUP
  // ──────────────────────────────────────────
  // chrome.runtime.onMessage is how different parts of an extension communicate.
  // The popup sends a message → content script receives it here.
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'FAAH_SETTINGS_CHANGED') {
      isEnabled = message.enabled;
      volumeLevel = message.volume / 100;
      if (audio) audio.volume = volumeLevel;
      console.log('[FAAH Dino] Settings updated:', message);
      sendResponse({ ok: true });
    }
  });

  // ──────────────────────────────────────────
  // 4. INITIALIZE THE EXTENSION
  // ──────────────────────────────────────────
  function initExtension() {
    // Pre-create the audio element for instant playback (avoids loading delay)
    // Try MP3 first; if it errors (file not found), fall back to WAV
    audio = new Audio(SOUND_URL);
    audio.volume = volumeLevel;
    audio.preload = 'auto';
    
    // If MP3 fails to load, try WAV fallback
    audio.addEventListener('error', () => {
      console.log('[FAAH Dino] MP3 not found, falling back to WAV...');
      audio = new Audio(SOUND_URL_WAV);
      audio.volume = volumeLevel;
      audio.preload = 'auto';
    }, { once: true });

    console.log('[FAAH Dino] Extension initialized! Sound URL:', SOUND_URL);

    // The Chrome Dino game runs inside a <canvas> element.
    // We need to hook into the game's JS runner object.
    // The game is initialized a bit after page load, so we poll with an interval.
    waitForDinoGame();
  }

  // ──────────────────────────────────────────
  // 5. WAIT FOR THE DINO GAME TO INITIALIZE
  // ──────────────────────────────────────────
  function waitForDinoGame() {
    let attempts = 0;
    const MAX_ATTEMPTS = 60; // Wait up to 6 seconds (60 × 100ms)

    const checkInterval = setInterval(() => {
      attempts++;

      // The Chrome Dino game exposes `window.Runner` — the main game controller.
      // This is the internal game object we'll hook into.
      if (typeof window.Runner !== 'undefined' && window.Runner.instance_) {
        clearInterval(checkInterval);
        console.log('[FAAH Dino] Dino game found! 🦕 Attaching crash listener...');
        attachCrashListener(window.Runner.instance_);
      } else if (attempts >= MAX_ATTEMPTS) {
        clearInterval(checkInterval);
        // Fallback: try to find chromedino.com game
        tryChromeDinoFallback();
      }
    }, 100);
  }

  // ──────────────────────────────────────────
  // 6. ATTACH THE CRASH LISTENER TO THE GAME
  // ──────────────────────────────────────────
  function attachCrashListener(runner) {
    // Strategy: Poll the runner's `crashed` property every 50ms.
    // The Runner object has a boolean `crashed` that becomes true on collision.
    // This is more reliable than patching internal methods.

    observerInterval = setInterval(() => {
      if (!runner) return;

      const currentlyCrashed = runner.crashed;

      if (currentlyCrashed && !hasCrashed) {
        // NEW crash detected! 💥
        hasCrashed = true;
        onDinoCrash();
      } else if (!currentlyCrashed && hasCrashed) {
        // Game restarted — reset our crash flag
        hasCrashed = false;
        console.log('[FAAH Dino] Game restarted! Ready for next crash. 🟢');
      }
    }, 50);

    console.log('[FAAH Dino] Crash listener attached! ✅');
  }

  // ──────────────────────────────────────────
  // 7. FALLBACK FOR chromedino.com (third-party site)
  // ──────────────────────────────────────────
  function tryChromeDinoFallback() {
    // chromedino.com hosts the game as an open-source clone.
    // The Runner object may be slightly different.
    console.log('[FAAH Dino] Trying fallback for chromedino.com...');

    // Try accessing through canvas and game globals on this site
    if (typeof Runner !== 'undefined') {
      const runner = new Runner('.interstitial-wrapper');
      if (runner) {
        attachCrashListener(runner);
        return;
      }
    }

    // Last resort: watch for the "game over" panel visibility
    watchForGameOverPanel();
  }

  // ──────────────────────────────────────────
  // 8. DOM-BASED FALLBACK: Watch for the game-over overlay
  // ──────────────────────────────────────────
  function watchForGameOverPanel() {
    console.log('[FAAH Dino] Using DOM-based game-over detection as fallback.');

    // The game renders a "GAME OVER" message panel in the canvas area.
    // We use a MutationObserver to detect DOM changes (e.g., class additions).
    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        if (mutation.type === 'attributes' && mutation.attributeName === 'class') {
          const el = mutation.target;
          // The game adds a class or changes visibility when game over
          if (el.classList.contains('crashed') || el.classList.contains('game-over')) {
            if (!hasCrashed) {
              hasCrashed = true;
              onDinoCrash();
            }
          }
        }
      }
    });

    // Observe the entire body for class changes
    observer.observe(document.body, {
      attributes: true,
      subtree: true,
      attributeFilter: ['class']
    });

    // ALSO: listen for keydown (space/up arrow) after a crash = restart
    document.addEventListener('keydown', (e) => {
      if ((e.code === 'Space' || e.code === 'ArrowUp') && hasCrashed) {
        setTimeout(() => { hasCrashed = false; }, 300);
      }
    });
  }

  // ──────────────────────────────────────────
  // 9. THE CRASH HANDLER — Plays FAAH! 🔊
  // ──────────────────────────────────────────
  function onDinoCrash() {
    if (!isEnabled) {
      console.log('[FAAH Dino] Extension is disabled, skipping sound.');
      return;
    }

    console.log('[FAAH Dino] 💥 CRASH DETECTED! Playing FAAH!');

    // Stop and reset the audio (in case it's already playing from rapid crashes)
    audio.pause();
    audio.currentTime = 0;
    audio.volume = volumeLevel;

    // Play the sound!
    // .play() returns a Promise — we handle the rejection case
    // (browsers can block autoplay if the user hasn't interacted with the page)
    audio.play().then(() => {
      console.log('[FAAH Dino] 🔊 FAAAH! Sound played successfully!');
    }).catch((err) => {
      console.warn('[FAAH Dino] Could not play sound (autoplay policy?):', err);
      // Fallback: show a visual indicator
      showFaahOverlay();
    });

    // Show a fun visual effect too!
    showFaahOverlay();
  }

  // ──────────────────────────────────────────
  // 10. VISUAL FAAH OVERLAY EFFECT 🎨
  // ──────────────────────────────────────────
  function showFaahOverlay() {
    // Remove any existing overlay
    const existing = document.getElementById('faah-overlay');
    if (existing) existing.remove();

    const overlay = document.createElement('div');
    overlay.id = 'faah-overlay';
    overlay.innerHTML = `
      <div class="faah-text">F A A H 💥</div>
      <div class="faah-sub">DINO DOWN!</div>
    `;

    // Inject CSS styles directly (content scripts can't use external stylesheets easily)
    overlay.style.cssText = `
      position: fixed;
      top: 0; left: 0;
      width: 100vw; height: 100vh;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      background: rgba(0, 0, 0, 0.0);
      z-index: 999999;
      pointer-events: none;
      animation: faahFadeIn 0.1s ease-out forwards;
    `;

    const style = document.createElement('style');
    style.textContent = `
      @keyframes faahFadeIn {
        from { opacity: 0; transform: scale(0.5); }
        to   { opacity: 1; transform: scale(1); }
      }
      @keyframes faahShake {
        0%, 100% { transform: translateX(0) rotate(0deg); }
        10%       { transform: translateX(-8px) rotate(-3deg); }
        20%       { transform: translateX(8px) rotate(3deg); }
        30%       { transform: translateX(-6px) rotate(-2deg); }
        40%       { transform: translateX(6px) rotate(2deg); }
        50%       { transform: translateX(-4px) rotate(-1deg); }
        60%       { transform: translateX(4px) rotate(1deg); }
      }
      #faah-overlay .faah-text {
        font-family: 'Comic Sans MS', 'Chalkboard SE', fantasy;
        font-size: clamp(48px, 10vw, 120px);
        font-weight: 900;
        color: #ff4444;
        text-shadow:
          0 0 20px #ff0000,
          0 0 40px #ff6600,
          4px 4px 0 #000;
        letter-spacing: 0.2em;
        animation: faahShake 0.6s ease-out forwards;
      }
      #faah-overlay .faah-sub {
        font-family: monospace;
        font-size: clamp(16px, 3vw, 32px);
        color: #ff8800;
        letter-spacing: 0.3em;
        margin-top: 12px;
        text-shadow: 2px 2px 0 #000;
        animation: faahShake 0.6s 0.1s ease-out forwards;
      }
    `;

    document.head.appendChild(style);
    document.body.appendChild(overlay);

    // Auto-remove after 1.5 seconds
    setTimeout(() => {
      overlay.style.transition = 'opacity 0.4s ease-out';
      overlay.style.opacity = '0';
      setTimeout(() => overlay.remove(), 400);
    }, 1500);
  }

  console.log('[FAAH Dino] Content script loaded! Waiting for Dino game... 🦕');
})();
