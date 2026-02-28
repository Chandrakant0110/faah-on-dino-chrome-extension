/**
 * FAAH on Dino - Popup Script
 *
 * This script powers the extension popup (the little window that
 * appears when you click the extension icon in Chrome's toolbar).
 *
 * HOW POPUP ↔ CONTENT SCRIPT COMMUNICATION WORKS:
 * - Popup uses chrome.storage.sync to persist settings
 * - Popup uses chrome.tabs.sendMessage() to notify the active tab's
 *   content script about setting changes in real-time
 */

document.addEventListener('DOMContentLoaded', async () => {
  // ── Grab DOM elements ────────────────────────────────────
  const toggleEl       = document.getElementById('toggleEnabled');
  const volumeSlider   = document.getElementById('volumeSlider');
  const volumeDisplay  = document.getElementById('volumeDisplay');
  const statusDot      = document.getElementById('statusDot');
  const statusText     = document.getElementById('statusText');
  const testBtn        = document.getElementById('testBtn');
  const openDinoLink   = document.getElementById('openDino');

  // ── Load saved settings ─────────────────────────────────
  // chrome.storage.sync stores data in the user's Chrome profile (synced across devices)
  const settings = await chrome.storage.sync.get({ faahEnabled: true, faahVolume: 85 });

  toggleEl.checked     = settings.faahEnabled;
  volumeSlider.value   = settings.faahVolume;
  volumeDisplay.textContent = `${settings.faahVolume}%`;
  updateStatus(settings.faahEnabled);

  // ── Toggle handler ───────────────────────────────────────
  toggleEl.addEventListener('change', async () => {
    const enabled = toggleEl.checked;
    const volume  = parseInt(volumeSlider.value);

    // Save to Chrome storage
    await chrome.storage.sync.set({ faahEnabled: enabled });

    // Update UI
    updateStatus(enabled);

    // Notify the active tab's content script immediately
    notifyContentScript({ type: 'FAAH_SETTINGS_CHANGED', enabled, volume });
  });

  // ── Volume handler ───────────────────────────────────────
  volumeSlider.addEventListener('input', () => {
    const volume = parseInt(volumeSlider.value);
    volumeDisplay.textContent = `${volume}%`;
  });

  volumeSlider.addEventListener('change', async () => {
    const volume  = parseInt(volumeSlider.value);
    const enabled = toggleEl.checked;

    await chrome.storage.sync.set({ faahVolume: volume });
    notifyContentScript({ type: 'FAAH_SETTINGS_CHANGED', enabled, volume });
  });

  // ── Test Button ──────────────────────────────────────────
  testBtn.addEventListener('click', () => {
    const volume = parseInt(volumeSlider.value) / 100;
    // Play the sound directly from the popup context
    const audio = new Audio(chrome.runtime.getURL('sounds/faah.mp3'));
    audio.volume = volume;
    audio.play().catch(console.error);

    // Fun button feedback
    testBtn.textContent = '🔊 FAAAH!';
    testBtn.style.transform = 'scale(0.95)';
    setTimeout(() => {
      testBtn.innerHTML = '💥 Test FAAH Sound';
      testBtn.style.transform = '';
    }, 800);
  });

  // ── Open chrome://dino ───────────────────────────────────
  openDinoLink.addEventListener('click', (e) => {
    e.preventDefault();
    // chrome.tabs.create opens a new tab — this requires the "tabs" permission in manifest
    chrome.tabs.create({ url: 'chrome://dino' });
  });

  // ── Helper: Update status badge UI ──────────────────────
  function updateStatus(enabled) {
    if (enabled) {
      statusDot.className = 'status-dot active';
      statusText.textContent = 'Active — dino crash = FAAH! 🔥';
    } else {
      statusDot.className = 'status-dot inactive';
      statusText.textContent = 'Disabled — toggle to re-enable';
    }
  }

  // ── Helper: Send message to the active tab's content script
  async function notifyContentScript(message) {
    try {
      // Get the currently active tab
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

      if (!tab) return;

      // chrome.tabs.sendMessage sends a message to that tab's content script
      // This only works if the content script is loaded on that tab's URL
      await chrome.tabs.sendMessage(tab.id, message);
    } catch (err) {
      // This is normal if the user isn't on the dino game tab
      console.log('[FAAH Popup] Content script not reachable on this tab (normal):', err.message);
    }
  }
});
