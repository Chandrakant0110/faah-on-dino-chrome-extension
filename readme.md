# FAAH on Dino Chrome Extension 🦕💥

A Chrome extension that plays the iconic **FAAH** sound effect whenever the Chrome Dino crashes!

## Features

- 🔊 **FAAH sound** plays instantly on every crash
- 💥 **Animated overlay** — "FAAH! DINO DOWN!" flashes on screen
- 🎚️ **Volume control** — adjust from the popup
- 🔘 **Toggle on/off** — easily enable/disable
- 🔥 **Multi-site support** — works on `chrome://dino` and `chromedino.com`

---

## 📦 Project Structure

```
faah-on-dino-chrome-extension/
├── manifest.json         # Extension configuration (THE most important file)
├── content_script.js     # Injected into the Dino page — detects crashes
├── popup.html            # The UI popup when you click the extension icon
├── popup.js              # Popup logic (settings, messaging)
├── sounds/
│   └── faah.wav          # The FAAH sound effect
└── icons/
    ├── icon16.png
    ├── icon48.png
    └── icon128.png
```

---

## 🚀 How to Install (Developer Mode)

1. Open Chrome and go to `chrome://extensions`
2. Toggle **Developer mode** ON (top-right switch)
3. Click **"Load unpacked"**
4. Select this folder (`faah-on-dino-chrome-extension/`)
5. The extension appears in your toolbar!

---

## 🎮 How to Use

1. Open `chrome://dino` in a new Chrome tab
2. Press **Space** to start the game
3. Crash into a cactus... 💥
4. **FAAH!** 🔊

---

## 🧠 Chrome Extension Concepts You'll Learn

| Concept | Where | What it does |
|---------|-------|-------------|
| `manifest.json` | Root | Declares extension identity, permissions, and scripts |
| `content_scripts` | manifest.json | Scripts Chrome injects into matching pages |
| `chrome.storage.sync` | popup.js | Persist settings across devices |
| `chrome.runtime.getURL()` | content_script.js | Access extension assets from injected scripts |
| `chrome.tabs.sendMessage()` | popup.js | Send messages FROM popup TO content script |
| `chrome.runtime.onMessage` | content_script.js | Receive messages in the content script |
| `web_accessible_resources` | manifest.json | Allow extension files to be loaded inside web pages |

---

## How Crash Detection Works

The Chrome Dino game exposes a global `Runner` object with a `Runner.instance_` reference.
This object has a `crashed` boolean property that becomes `true` when the dino hits an obstacle.

We poll this property every 50ms:
```js
setInterval(() => {
  if (runner.crashed && !hasCrashed) {
    hasCrashed = true;
    playFaahSound();  // 💥
  }
}, 50);
```

---

## 🔧 Customization

Want to change the sound? Replace `sounds/faah.wav` with any audio file and update the references in `content_script.js` and `manifest.json`.

Want to change the visual overlay? Edit the `showFaahOverlay()` function in `content_script.js`.

---

*Built with ❤️ as a fun Chrome extension learning project.*
