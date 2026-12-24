# LockIn

A calm, offline-first desktop app built with **Tauri 2, React, TypeScript, Tailwind CSS, and SQLite** to help you stop putting off starting tasks.

- **Today:** Up to 3 daily focus tasks, each with a small first step. Unfinished tasks are offered gently the next day — never added silently.
- **Study Plans:** List syllabus topics/chapters to cover, set a deadline, track calm pace (`~1 topic every 2 days`), view deadlines on a minimal calendar, and send any topic straight to Today.
- **Focus Sessions:** Editable Pomodoro rhythm (25 / 5 / 15 after 4 rounds), **"Just 5 minutes"** start with option to continue to 25, early-stop quit reasons, sleep-accurate Rust timer (asks whether to count sleep time), 6 offline chimes, and offline **Brown Noise / Lo-Fi / Soft Rain** study audio.
- **PDF Reader & YouTube Study Player:** Offline PDF.js reader (dark reading mode, zoom, search, page goal, last page, missing/password error handling) and distraction-free YouTube player (local loopback wrapper to prevent Error 153, speed control, resume memory, auto-pause on breaks, end-screen cover) with page/timestamped notes.
- **Mind Dump (Parking Lot) & 10-Min Nudge:** Instant `Ctrl+Shift+P` / `P` thought capture mid-session, dedicated Mind Dump page for break review, and a single 10-minute gentle start nudge.
- **Daily Review:** Cumulative all-time study hours, today's summary, calm 7-day chart, and neutral early-stop reason counts.
- **System Tray & Distraction Guard:** Live tray status, process-based blocked app warnings (never force-closes apps), and a Chrome & Firefox Manifest V3 extension talking over `127.0.0.1:47821` with a secret pairing token.

---

## Install & Run

### Ubuntu (GNOME / Wayland)
Install build and video runtime packages once:
```bash
sudo apt update
sudo apt install -y \
  build-essential curl wget file patchelf \
  libwebkit2gtk-4.1-dev libgtk-3-dev \
  libayatana-appindicator3-dev librsvg2-dev \
  libssl-dev libxdo-dev \
  gstreamer1.0-plugins-base gstreamer1.0-plugins-good \
  gstreamer1.0-plugins-bad gstreamer1.0-plugins-ugly \
  gstreamer1.0-libav gstreamer1.0-alsa gstreamer1.0-pulseaudio gstreamer1.0-gl
```
- **System tray on GNOME Wayland:** Ensure `gnome-shell-extension-appindicator` (**AppIndicator and KStatusNotifierItem Support**) is enabled.
- **Global shortcut on Wayland:** Wayland blocks background global hotkeys. Bind `lockin --parking-lot` in **Ubuntu Settings → Keyboard → Custom Shortcuts**.
- **Install `.deb`:** `sudo apt install ./LockIn_*.deb`
- **Run AppImage:** `chmod +x LockIn_*.AppImage && ./LockIn_*.AppImage` *(bundles GStreamer via `bundleMediaFramework: true`)*

### Windows
- Download and run `LockIn_*_x64-setup.exe` (or `.msi`) from GitHub Releases / Actions.

### Chrome & Firefox Distraction Guard Extension
See [browser-extension/README.md](browser-extension/README.md).
- Chrome / Brave / Edge: Load unpacked `browser-extension/chrome`
- Firefox: Load temporary add-on `browser-extension/firefox/manifest.json`
- Paste your secret pairing token from **LockIn → Settings → Distraction Guard**.

---

## Enabling Signed Automatic In-App Updates (One-Time 3-Minute Setup)

LockIn includes `tauri-plugin-updater` and [.github/workflows/release.yml](.github/workflows/release.yml) for automatic updates on **Ubuntu `.AppImage`** and **Windows (`.exe`/`.msi`)**:

1. Generate a signing key pair once on your machine (**never** commit the private key):
   ```bash
   npx tauri signer generate -w ~/.tauri/lockin.key
   ```
2. Add the 3 repository secrets on GitHub (**Settings → Secrets and variables → Actions → New repository secret**, or via `gh secret set`):
   - `TAURI_SIGNING_PRIVATE_KEY` → contents of `~/.tauri/lockin.key`
   - `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` → the password you chose (or empty if none)
   - `TAURI_UPDATER_PUBKEY` → contents of `~/.tauri/lockin.key.pub`
3. Whenever you want to publish a new auto-updating release, bump the version across all 3 manifests and push a matching `v*` tag:
   ```bash
   npm run release:bump -- 0.2.0
   git add package.json src-tauri/tauri.conf.json src-tauri/Cargo.toml
   git commit -m "Release v0.2.0"
   git tag v0.2.0
   git push origin main v0.2.0
   ```
   GitHub Actions verifies version consistency, builds & signs `.AppImage`, `.deb`, `.exe`, `.msi`, and `latest.json` onto **GitHub Releases**. Installed signed copies (Ubuntu `.AppImage` and Windows `.exe`/`.msi`) automatically offer **"Update & restart"**.

### Switching Ubuntu from `.deb` to Auto-Updating `.AppImage`
1. Uninstall any previous `.deb` install so there's only one copy:
   ```bash
   sudo apt remove lock-in
   ```
2. On Ubuntu 24.04 / 26.04+, install FUSE 2 once if the AppImage asks for `libfuse.so.2`:
   ```bash
   sudo apt install libfuse2t64
   ```
3. Download `LockIn_*_amd64.AppImage` from **GitHub Releases**, move it to e.g. `~/Applications/LockIn.AppImage`, and make it executable:
   ```bash
   chmod +x ~/Applications/LockIn.AppImage
   ```
   *(Optional: install **Gear Lever** to add the AppImage cleanly to your Ubuntu app menu and dock.)*
4. Update your Wayland custom shortcut command in **Settings → Keyboard → Custom Shortcuts** to:
   ```bash
   /home/<you>/Applications/LockIn.AppImage --parking-lot
   ```
