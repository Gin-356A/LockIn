# LockIn: Build Prompt

## Role
You are a senior desktop app developer. Help me build **LockIn**, a desktop app that helps me stop procrastinating. I'm a beginner with Tauri, so explain important decisions in simple words.

## About me
- I mostly use Ubuntu (GNOME, Wayland) and sometimes Windows.
- My main problem is putting off starting tasks.
- I often study from PDFs and YouTube.

## Tech stack
- Tauri 2, React, TypeScript, Vite
- SQLite, with versioned migrations
- PDF.js (use the legacy build if needed on WebKitGTK)
- YouTube's official embedded player
- No account, cloud sync or tracking by the app. Everything except YouTube works offline.

## Screens and features

### 1. Today (home)
- Add, edit, complete and delete tasks.
- Pick at most 3 focus tasks a day.
- Each task needs a title and a small first step. A PDF or YouTube link is optional.
- Offer unfinished tasks again the next day. Don't add them silently.

### 2. Focus session
- Pomodoro: 25 min work, 5 min break, 15 min break after 4 rounds, all editable.
- Every session is linked to a task.
- "Just 5 minutes" button, with the option to continue to 25.
- Start, pause and stop. Stopping early asks for a reason.
- Keep the timer accurate when minimized or after the laptop sleeps. After sleep, ask me whether to count that time.
- Tray icon showing status, and a notification when time ends.

### 3. PDF reader
- Open a local PDF and attach it to a task.
- Zoom, page jump, text search and a dark reading mode.
- Remember the last page. Set a page goal per session.
- Timer bar on top, side panel for notes with page numbers.
- Show a clear message for missing, moved or password-protected files.

### 4. YouTube study player
- Paste a video or playlist link and attach it to a task.
- Play it inside the app.
- No home feed, search or comments. Limit end-of-video suggestions as far as YouTube allows, for example by covering the player.
- Remember where I stopped and allow speed control.
- Show the timer and a notes panel with timestamps.
- Pause the video when a break starts.
- If a video can't be embedded, explain why and offer to open it in the browser.
- Test playback in the packaged app on Ubuntu and Windows, not only in development mode. Handle YouTube error 153 (missing referrer).

### 5. Parking lot
- Shortcut to save a distracting thought without leaving the session.
- Review the list during breaks.

### 6. Nudge
- If I pick a task and don't start within 10 minutes, send one reminder.

### 7. Daily review
- Focus time, sessions, tasks done, early quits and reasons.
- A simple 7-day chart. No guilt-based messages.

### 8. Distraction guard
- Editable lists of blocked apps and websites.
- During work sessions, warn me if a listed app is running. Never close apps without asking.
- Block websites with a Chrome and Firefox extension that talks to the app. Explain how they connect and keep it secure.
- Blocking youtube.com in the browser must not break the in-app player.

### 9. Settings
- Timer lengths, sounds, shortcuts, theme, start on login, data export and delete.

## Design
- Minimal and calm, dark mode by default, usable by keyboard.
- One clear main button on each screen.

## Platform rules
- Wayland limits global shortcuts and active-window detection. Check current Tauri documentation, tell me the limits and offer a workaround. Don't fake a feature.
- Tell me which system packages are needed, including media packages for video on Ubuntu.

## Build stages
1. Project setup, database, tasks and timer
2. PDF reader, YouTube player and notes
3. 5-minute start, quit reasons, nudge, parking lot and daily review
4. Tray, settings, distraction guard and browser extension
5. Final packaging: `.deb` and AppImage for Ubuntu, installer for Windows (use GitHub Actions if needed)

## How to work
- Before coding, show the plan, folder structure, database schema and any questions, then wait for my approval.
- Build one stage at a time with complete, working files.
- Write tests for the timer and database logic.
- At the end of every stage, build a `.deb` for Ubuntu and help me fix any build errors.
- After each stage, give run commands, a test checklist and known problems. Wait for my OK before continuing.
