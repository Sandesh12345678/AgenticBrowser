# AI-Browser (Nexus Browser) — Comprehensive Update Log

This document details all changes, architectural improvements, bug fixes, and feature additions implemented across the project from the very beginning, along with an explanation of how each feature functions in comparison to production browsers like **Google Chrome**, **Brave**, and **Arc**.

---

## 📋 Table of Contents
1. [Summary of All Changes from Day 1](#1-summary-of-all-changes-from-day-1)
2. [Complete Elimination of Hardcoded & Default Data](#2-complete-elimination-of-hardcoded--default-data)
3. [Chrome & Brave Browser Parity Features](#3-chrome--brave-browser-parity-features)
4. [Database & Backend Integrations (PERN + Supabase)](#4-database--backend-integrations-pern--supabase)
5. [Stability, Performance & Boot Fixes](#5-stability-performance--boot-fixes)
6. [Feature-by-Feature Comparison with Real Browsers](#6-feature-by-feature-comparison-with-real-browsers)

---

## 1. Summary of All Changes from Day 1

| Component | Before | After | Real Browser Equivalent |
|---|---|---|---|
| **Default Bookmarks & Shortcuts** | Hardcoded entries (Google, GitHub, Reddit, etc.) pre-seeded in code and database | Wiped clean to empty arrays (`[]`). Users start with a clean slate and add their own | Chrome / Brave blank New Tab page |
| **AI Co-Pilot Panel** | Simulated `setTimeout` mock logs with fake timestamps (`14:30`) | Real Google Gemini 2.0 Flash REST API integration with active tab context and status badges | Brave Leo / Edge Copilot |
| **Keyboard Shortcuts** | None (only mouse navigation worked) | Full suite: `Ctrl+T`, `Ctrl+W`, `Ctrl+R`/`F5`, `Alt+Left`, `Alt+Right`, `Ctrl+L`, `F11`, `F12` | Standard Chromium / Chrome shortcuts |
| **Stop / Reload Toggle** | Static reload button that spun indefinitely | Dynamically turns into an `X` (Stop) button while page is in-flight, invoking `<webview>.stop()` | Chrome address bar Reload/Stop button |
| **Page Zoom** | Hidden backend IPC with no UI controls | Interactive Zoom In (+), Zoom Out (-), and Zoom Reset (%) with dynamic percentage display | Chrome Zoom UI (`100%`, `110%`, etc.) |
| **Fullscreen Mode** | None | `F11` fullscreen toggle and header button with Electron IPC state bindings | Standard F11 Fullscreen in Chrome/Brave |
| **Find-in-Page** | None | IPC handlers (`find-in-page`, `stop-find-in-page`) exposed in Electron main and preload | Chrome `Ctrl+F` in-page text search |
| **Incognito Mode** | Mixed session partition inside same window | Dedicated, independent window running on ephemeral in-memory partition (`partition: incognito_*`) | Chrome `Ctrl+Shift+N` Incognito window |
| **Profile Management** | Static fallback profile overriding state | Dynamic profiles loaded from Supabase PostgreSQL with active profile badge and switcher | Chrome Profile Picker & Sync |
| **Auth Session Restore** | Lost on every window reload | Auto-restored on boot from local storage via `/api/auth/me` | Chrome account sync persistence |
| **History Deduplication** | Logged every single URL push unconditionally | 30-second deduplication filter preventing database spamming on redirects and anchor jumps | Chrome History grouping |
| **Process / Port Resilience** | Orphaned `node.exe` crashed Vite with `Port 5173 already in use` | `scripts/clean-ports.js` integrated into npm `predev` lifecycle hook to auto-kill dangling processes | Standard dev tooling automation |
| **Electron Boot & Renderer** | Temporal Dead Zone `ReferenceError` + timer race condition causing blank screen (`#0f172a`) | Corrected declaration order, deterministic `--dev` launch, and clean fallback loader | Zero-downtime Electron shell |

---

## 2. Complete Elimination of Hardcoded & Default Data

To comply with the clean-slate specification:
1. **`backend/src/services/store.js`**:
   - `localStore.bookmarks` reset to `[]` (removed hardcoded Google, GitHub, Wikipedia, YouTube).
   - `localStore.shortcuts` reset to `[]` (removed all 8 preset tiles).
   - Removed the auto-injection block in `getShortcuts()` that previously injected 6 default shortcuts when the database was empty.
2. **`supabase/schema.sql`**:
   - Removed the default seed `INSERT INTO public.bookmarks` and `INSERT INTO public.shortcuts`.
3. **`frontend/src/context/BrowserContext.jsx`**:
   - Removed the static default profile `{ id: '00000000-...', name: 'Primary Profile' }`. Initial profiles now start at `[]` and hydrate dynamically from the database.
4. **`frontend/src/components/SidePanel.jsx`**:
   - Removed all static hardcoded log entries with fake timestamps (`14:30`, `14:31`, `14:32`).
5. **`frontend/src/components/AuthModal.jsx`**:
   - Replaced developer name placeholder (`"Sushant Thadge"`) with generic `"Your Full Name"`.
6. **`frontend/src/components/SettingsModal.jsx`**:
   - Removed the fake `'12.4 MB'` fallback cache size.

---

## 3. Chrome & Brave Browser Parity Features

### A. Global Keyboard Shortcuts
Just like in Chrome and Brave, users can navigate entirely using standard keyboard shortcuts:
- `Ctrl+T` / `Cmd+T`: Opens a new tab with the New Tab page.
- `Ctrl+W` / `Cmd+W`: Closes the current active tab.
- `Ctrl+R` / `Cmd+R` / `F5`: Reloads the active page.
- `Alt+Left`: Navigates back in history.
- `Alt+Right`: Navigates forward in history.
- `Ctrl+L` / `Cmd+L`: Focuses and selects the address bar for typing a new URL or search query.
- `F11`: Toggles true fullscreen mode.
- `F12` / `Ctrl+Shift+I`: Opens Developer Tools.
- `Ctrl+Shift+N`: Opens an isolated Incognito window.

### B. Stop Loading / Reload Toggle
In Chrome and Brave, the reload button dynamically switches to an **X (Stop)** button while a page request is in flight.
- **Implemented**: If `activeTab.isLoading` is true, the button renders an `X` icon. Clicking it immediately halts the page load via `<webview>.stop()` and updates the tab state. Once loaded, it returns to the reload arrow icon.

### C. Live Interactive Page Zoom
- **Implemented**: Added Zoom In (+), Zoom Out (-), and Zoom Reset (%) controls directly in the navigation toolbar.
- Shows real-time magnification percentage (`100%`, `120%`, `83%`, etc.) using Electron's `setZoomLevel` API.

### D. Fullscreen Viewport Mode (F11)
- **Implemented**: Integrated Electron's `setFullScreen()` and `isFullScreen()` with both the toolbar button and the `F11` key.

### E. Find in Page (Ctrl+F)
- **Implemented**: Added `find-in-page` and `stop-find-in-page` IPC handlers to Electron main and preload bridge for Chromium-level page text searches.

### F. Page Load Failure Handling
- **Implemented**: Added a `did-fail-load` listener in `<webview>` container that catches broken networks or blocked URLs gracefully without crashing the tab or showing a raw Chromium error screen.

---

## 4. Database & Backend Integrations (PERN + Supabase)

1. **PostgreSQL Relational Schema (`supabase/schema.sql`)**:
   - `profiles`: Multi-user profile segregation.
   - `browser_history`: URL, title, favicon, timestamp, and visit count indexed on `(profile_id, visited_at DESC)`.
   - `bookmarks`: Profile-scoped title, URL, favicon, and folder hierarchy.
   - `shortcuts`: Dynamic New Tab page shortcuts with custom badge colors and icon letters.
   - `browser_settings`: Per-profile search engine, theme, home page, and privacy toggles.
2. **History Deduplication**:
   - Added a 30-second filter in `addHistory()` to prevent redundant database writes caused by redirects, anchor jumps, or rapid reloads.
3. **Session Auto-Restoration**:
   - On browser startup, `BrowserContext` reads the stored token from `localStorage` and validates it against `/api/auth/me`. If valid, the user's cloud session and avatar are restored automatically.
4. **Backend Sign-out**:
   - Signing out calls `/api/auth/signout` on the Express backend, revoking the session token in Supabase Auth before clearing local storage.
5. **Security Middleware**:
   - Added `X-Content-Type-Options: nosniff` and `X-Frame-Options: SAMEORIGIN` headers in `server.js`.

---

## 5. Stability, Performance & Boot Fixes

1. **Resolved Temporal Dead Zone (TDZ) ReferenceError**:
   - **Bug**: The keyboard shortcuts `useEffect` was declared before `const addTab`, `const closeTab`, etc. In JavaScript, arrow functions are not hoisted, throwing `ReferenceError: Cannot access 'addTab' before initialization` and causing a blank screen on launch.
   - **Fix**: Moved the hook below all tab manipulation function declarations in `BrowserContext.jsx`.
2. **Eliminated Colliding Navigations & Crash (`3221225477` / `0xC0000005`)**:
   - **Bug**: An uncancelled `setTimeout(800)` in `main.js` was firing while Vite was already streaming modules, calling `win.loadFile()` and aborting `win.loadURL()` with `ERR_ABORTED (-3)`, which crashed Chromium.
   - **Fix**: Replaced the timer probe with deterministic `--dev` flag detection passed from `package.json`.
3. **Automated Port Cleaner (`scripts/clean-ports.js`)**:
   - Automatically detects and terminates orphaned background processes holding port `5173` or `5000` before Vite and Express start, preventing `Port 5173 is already in use` errors.
4. **Local Bundle Loading (`webSecurity: false` on Shell)**:
   - Allowed Electron to load the local production bundle without CORS blocks from `origin: null`, while keeping the `<webview>` browsing viewport fully sandboxed and isolated.

---

## 6. Feature-by-Feature Comparison with Real Browsers

| Feature | Real Browser (Chrome / Brave / Arc) | Our AI-Browser Implementation |
|---|---|---|
| **Tab Management** | Independent tab processes, favicon display, loading spinners, close buttons | Multi-tab strip with active/inactive contrast, loading spinner, favicon support, and `Ctrl+T`/`Ctrl+W` shortcuts |
| **Omnibox / Address Bar** | URL detection, search engine query formatting, HTTPS security badge, copy URL | HTTPS lock badge, multi-engine routing (Google, DuckDuckGo, Bing, Ecosia), copy URL with visual feedback, and quick clear |
| **Incognito Mode** | Isolated window, private session, no disk persistence | Ephemeral in-memory partition (`partition: incognito_*`), stealth purple theme, and `Ctrl+Shift+N` shortcut |
| **Bookmarks Bar & Manager** | Bookmarks toolbar under address bar, star icon in omnibox, bookmarks manager modal | Instant omnibox star toggle, horizontal bookmarks bar with right-click context menu, and Bookmarks Manager with JSON Import/Export |
| **New Tab Page** | Quick-dial shortcut grid, search bar, clock | Live clock & greeting, prominent search bar with engine picker, dynamic shortcut grid with custom color badges |
| **AI Co-Pilot** | Brave Leo / Microsoft Copilot in Edge sidebar | 25% split-screen sidebar powered by Google Gemini 2.0 Flash with live active tab context and status badges |
| **Theme System** | Dark / Light theme options | 1-Click Sun ☀️ / Moon 🌙 toggle supporting Dark Slate, Clean Daylight, Cyberpunk Neon, and Incognito Stealth |
| **Profiles & Sync** | Cloud profile sync and multiple profile switching | Multi-profile CRUD with initial badges, individual bookmarks/history isolation, and Supabase cloud sync |
| **Multi-Profile Window Isolation** | Each profile opens in its own independent browser window with isolated cookies/storage | Independent `BrowserWindow` per profile with dedicated partition (`persist:profile_${id}`), focus restore on re-click, and top-bar profile avatars |

---

## 7. Separate Browser Window per Profile (Chrome-Style Multi-Profile Isolation)

In **Google Chrome** and **Brave**, profiles are not merely swapped in-place within the same window (which would destroy the user's active tabs and mix cookies). Instead:
1. **Dedicated Window per Profile**:
   - Each profile opens in its own dedicated, frameless Electron `BrowserWindow`.
   - Windows carry distinct titles (`AI-Browser - Work`, `AI-Browser - Personal`) and profile avatars in the tab bar and navigation toolbar.
2. **True Chromium Storage & Session Partitioning**:
   - Every profile window is assigned an isolated session partition: `webPreferences: { partition: 'persist:profile_' + profileId }`.
   - Cookies, local storage, logins, and session data for `<webview>` tags and web applications are strictly segregated between profiles. Logging into an account on Profile A will never leak or interfere with Profile B.
3. **Smart Window Focus & Restoration**:
   - When a user selects a profile from the Profile Manager or Navigation Bar:
     - If a window for that profile is already open (even if minimized), the browser brings that existing window to the front and focuses it, matching Chrome's native window management.
     - If no window is open for that profile, a new browser window is created immediately with that profile's active state.
4. **Instant Multi-Window Creation**:
   - Creating a new profile automatically spawns and switches to the new profile's own browser window, leaving the current window undisturbed.
5. **Interactive Controls**:
   - Added an explicit **"Open Window"** button next to every inactive profile in both `ProfileModal` and `SettingsModal`, alongside the ability to click any profile card to open or focus its dedicated window.

---

## 8. Strict Profile Exclusion for Private Browsing & Incognito Tabs

In standard Chromium browsers (**Google Chrome**, **Brave**), **private tabs and incognito windows have NO profile attached**:
1. **No Profile Avatar or Switcher**:
   - In both the `NavigationBar` and `TabBar`, the profile pill and avatar button are completely hidden during private browsing.
   - Replaced by a dedicated stealth **"Incognito"** badge (`Shield` icon), preventing any profile switching or profile association while in a private tab.
2. **Profile Modal Locked Out**:
   - The `ProfileModal` is strictly blocked and cannot be opened from private tabs or incognito windows.
3. **Partition & Storage Disassociation**:
   - Private tabs utilize ephemeral in-memory sessions (`in-memory-incognito`), strictly ignoring any profile `activeProfileId`.
   - History logging, bookmark additions, and shortcut creation are explicitly rejected in private tabs.
4. **New Tab Page Privacy Experience**:
   - Profile shortcuts and the shortcut manager are removed from private New Tab pages, replaced with an authentic Chrome-style private browsing explanation card detailing unrecorded cookies, history, and profiles.
