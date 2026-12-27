# LUMERA — Plan Your Day with AI

A beautiful, **private, offline-first daily planner** with a built-in **AI day-planning assistant**, habit tracking, streaks and analytics — shipped as a **100% static website** (plain HTML, CSS and JavaScript). No build step, no npm install, no server, no tracking. Your tasks and habits live in your browser's local storage and never leave your device.

- Works from **GitHub Pages**, any static host, or even by double-clicking `index.html`
- **PWA**: installable to your Android/iPhone home screen, works offline
- **Optional** Firebase cloud backup — disabled by default, clearly marked, never fakes a success
- Optional hook-up point for a **real AI API**, with the offline engine as the default

---

## Features

| Area | What you get |
| --- | --- |
| **Dashboard** | Time-aware greeting, today's progress ring, done-today / streak / habits / planned-minutes stats, top-3 focus list, daily AI coach tip |
| **Planner** | Tasks with priority (high/med/low), time estimate, due date and tags; inline edit; Today / Upcoming / All open / Done filters; overdue warnings |
| **AI day plan** | One tap builds a realistic time-blocked schedule (work blocks, lunch, micro-breaks, overflow warnings) plus coach notes — generated **offline** by the built-in engine, no API key needed |
| **Habits** | Daily check-offs, streak counters, 7-day consistency dots |
| **Analytics** | 7-day completion bar chart, habit consistency bars, all-time stats — hand-drawn SVG, zero chart libraries |
| **Settings** | Name, day-start time, light/dark theme, JSON export/import, erase-all, **optional Firebase cloud backup** |
| **PWA** | `manifest.json` + service worker: installable, offline-capable app shell caching |

Keyboard shortcuts: `N` new task · `P` plan my day · `1`–`5` switch tabs · `Esc` close dialogs.

---

## Project structure

```
LUMERA/  (completely flat — 46 files, no subfolders)
├── index.html                # App shell (single-page app, 5 tabs)
├── style.css                 # Dark "aura" theme + light theme, fully responsive
├── script.js                 # App logic + offline AI engine + AI API placeholder
├── firebase-config.js        # [OPTIONAL] Firebase configuration (clearly marked, OFF by default)
├── firebase-storage.js       # [OPTIONAL] Cloud backup module (loads Firebase SDK on demand)
├── firebase-storage.rules    # Secure Storage rules for the cloud backup feature
├── manifest.json             # PWA manifest
├── sw.js                     # Service worker (offline app shell)
├── .gitignore                # Keeps secrets & junk out of your repository
├── README.md                 # This file
├── lumera-logo.png           # Generated brand logo (1024×1024)
├── lumera-hero.png           # Aurora hero art (1344×768)
├── og-cover.png              # Social sharing cover (1200×630)
├── logo.svg                  # Vector brand mark
├── favicon.svg               # SVG favicon
├── favicon-32x32.png         # PNG favicon
├── icon-192.png              # PWA icon
├── icon-512.png              # PWA icon
├── icon-maskable-512.png     # PWA icon (maskable)
├── apple-touch-icon.png      # iOS home-screen icon
└── icon-*.svg                # 26 UI icons (dashboard, planner, habits, …)
```

---

## Quick start

**Option A — just open it**

1. Unzip `LUMERA-Complete-Project.zip`
2. Double-click `index.html`

> The ZIP is completely flat — **46 files, zero subfolders**. Windows' "Extract All" still wraps them in a folder named after the ZIP; when uploading to GitHub, upload the *contents* of that folder, not the folder itself.

Everything works from disk (the service worker and some PWA features need `https://` or `localhost`, which is why Option B exists).

**Option B — local server (recommended for the full PWA experience)**

```bash
cd LUMERA            # the unzipped folder
python3 -m http.server 8080     # or: npx serve .
# open http://localhost:8080
```

---

## Deploy to GitHub Pages

1. Create a new repository on GitHub (e.g. `lumera`), public or private.
2. Upload the **contents** of this folder to the repository root:
   - Web UI: *Add file → Upload files* → drag **all 46 files** (the archive is completely flat — no folders) → Commit, **or**
   - Command line:
     ```bash
     git init
     git add .
     git commit -m "LUMERA v1.0.0"
     git branch -M main
     git remote add origin https://github.com/<your-username>/lumera.git
     git push -u origin main
     ```
3. Enable Pages: *Settings → Pages → Build and deployment → Source: **Deploy from a branch*** → Branch: `main`, folder `/ (root)` → Save.
4. Wait ~1 minute, then open `https://<your-username>.github.io/lumera/`.

Notes:

- All 46 files sit in the repository root and every path is relative (`./`), so it works from a repository sub-path like `/lumera/` without any configuration.
- Custom domain? Add a `CNAME` file with your domain and enable it in Settings → Pages → Custom domain.
- After future edits, bump the `CACHE_NAME` version inside `sw.js` so returning visitors get the new build (or just hard-refresh once).

---

## Firebase cloud backup (optional)

The app is fully functional **without** Firebase. Cloud backup is a separate, clearly marked, opt-in feature that uploads your planner data — or the LUMERA project ZIP — to **your own** Firebase Storage bucket, inside the dedicated folder `project-archives/LUMERA/`.

### Enable it (~5 minutes)

1. Create or open a project at [console.firebase.google.com](https://console.firebase.google.com) (the provided configuration points at the project `planning-with-ai-b0018` — replace the values with your own if needed).
2. **Build → Storage → Get started** (creates the bucket). Skip if it exists.
3. **Build → Authentication → Sign-in method → enable *Anonymous*.** The app signs in anonymously so the secure rules below can be satisfied — LUMERA has no accounts and stores no personal data in Firebase.
4. Deploy the rules: **Storage → Rules** → paste the contents of `firebase-storage.rules` → **Publish**.
5. Open `firebase-config.js`:
   - verify the values in the `[FIREBASE CONFIGURATION]` block,
   - set `FIREBASE_STORAGE_ENABLED: true`.
6. Save, push to GitHub Pages, reload the site. In **Settings → Cloud backup** the status turns **ON** and two actions appear:
   - **Back up now** — uploads `lumera-backup-<date>.json` with all your tasks/habits/history to `project-archives/LUMERA/`,
   - **Choose ZIP → Upload archive** — uploads `LUMERA-Complete-Project.zip` (or any `.zip`) to the same folder.
7. After a successful upload the **real cloud download URL** is shown (with a copy button). Progress is displayed live during the transfer. Failures show an honest error message — the app never pretends an upload succeeded.

### Security model

- The web config values (`apiKey`, `appId`, …) are **public client identifiers** by design — they are safe to commit and are not secrets.
- **Never** commit real secrets: no Admin SDK service-account JSON, no server keys, no `.env` files. The included `.gitignore` blocks the common ones.
- Storage rules require a signed-in user and restrict uploads to `project-archives/LUMERA/` with a 200 MB size cap and type checks.
- With the toggle `false` (default), the Firebase SDK is never fetched and zero network calls to Google are made.

---

## Upgrade the AI (optional)

The **offline engine** works out of the box: it time-blocks your day by priority, inserts lunch and micro-breaks, flags what will not fit before 9 PM and writes coach notes. To use a real AI model instead:

1. Open `script.js` — the marked **[PLACEHOLDER] REAL AI API CONFIGURATION** section is at the very top.
2. Fill in `endpoint` (any OpenAI-compatible chat-completions URL), `apiKey`, `model`, and set `enabled: true`.
3. "Plan my day" now calls your model first and automatically **falls back to the offline engine** if the API is unreachable or errors.

Keep the key private: if you host on GitHub Pages, do **not** commit a real key — set the values locally or behind a proxy you control.

---

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| Old version after an update | Hard refresh (Ctrl/Cmd+Shift+R); the service worker updates on next visit |
| Cloud backup says "disabled" | Expected until you set `FIREBASE_STORAGE_ENABLED = true` in `firebase-config.js` |
| Upload fails: "Permission denied" | Publish `firebase-storage.rules` and enable Anonymous authentication |
| Fonts look plain offline | Expected — the app falls back to system fonts until you are back online |
| Opened from `file://` and no install prompt | PWA/service worker require `https://` or `localhost` — deploy to GitHub Pages or use the local server |

---

## Tech notes

- Zero runtime dependencies: hand-rolled SVG charts, icons and components.
- `script.js`, `firebase-config.js`, `firebase-storage.js` are plain classic scripts (no bundler needed, work from `file://` too). The Firebase SDK itself is loaded via dynamic `import()` **only** when an upload is requested while the feature is enabled.
- Data lives under the localStorage key `lumera-data-v1`; use Settings → Export JSON for backups.
- Built and packaged as `LUMERA-Complete-Project.zip` — ready for direct upload to GitHub.

---

## License & credits

Free to use, modify and ship. Brand art (`lumera-logo.png`, `lumera-hero.png`) was AI-generated for this project. Icon set is original SVG work (26 UI icons, all flat in the project root). LUMERA v1.0.0.
