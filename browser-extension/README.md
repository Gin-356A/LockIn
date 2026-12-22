# LockIn Focus Guard — Chrome & Firefox Extension

Blocks websites from your LockIn Distraction Guard list **only while a LockIn work session is actively running**.

## How it connects & stays secure
- **Loopback only (`127.0.0.1:47821`):** LockIn's local server binds strictly to `127.0.0.1` — it is unreachable from your Wi-Fi network or the internet.
- **Secret pairing token:** LockIn generates a random 40-character hex token stored in your local SQLite database. You paste it once into the extension popup (`X-LockIn-Token` header). Any request without the exact token gets `401 Unauthorized`. You can regenerate the token anytime in LockIn Settings.
- **Origin verification:** LockIn rejects requests whose `Origin` header comes from regular `http://` or `https://` websites — only `chrome-extension://` and `moz-extension://` origins are accepted.
- **Why blocking `youtube.com` won't break LockIn's in-app study player:** This extension only controls tabs inside Chrome or Firefox. LockIn's embedded study player runs inside LockIn's own desktop WebView, completely separate from your browser.

## Install in Chrome / Brave / Edge
1. Open `chrome://extensions` and turn on **Developer mode** (top right).
2. Click **Load unpacked** and select `browser-extension/chrome`.
3. Click the **LockIn Guard** extension icon, paste your pairing token from **LockIn → Settings → Distraction Guard**, and click **Save & Connect**.

## Install in Firefox
1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on…** and select `browser-extension/firefox/manifest.json`.
3. Click the **LockIn Guard** toolbar icon, paste your pairing token from **LockIn → Settings → Distraction Guard**, and click **Save & Connect**.
