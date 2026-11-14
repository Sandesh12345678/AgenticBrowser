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
7. [Multi-Window Profile & Incognito Isolation](#7-multi-window-profile--incognito-isolation)
8. [UI/UX Refinements (NavigationBar & TabBar)](#8-uiux-refinements-navigationbar--tabbar)
9. [Resolution of Chromium ERR_ABORTED (-3) & Google Webview Compatibility](#9-resolution-of-chromium-err_aborted--3--google-webview-compatibility)
10. [Native Chrome "This site can't be reached" Error Page](#10-native-chrome-this-site-cant-be-reached-error-page)
11. [Complete Keyboard Shortcuts Suite & In-Page Find Bar](#11-complete-keyboard-shortcuts-suite--in-page-find-bar)
12. [Full-Featured Downloads Manager (Chrome Parity)](#12-full-featured-downloads-manager-chrome-parity)
13. [Auto-Quit on Last Tab Close (Standard Chrome Parity)](#13-auto-quit-on-last-tab-close-standard-chrome-parity)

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

### A. Comprehensive Global Keyboard Shortcuts Suite (Windows/Linux | macOS)

#### 1. Tab & Window Management
- **Open a new tab**: `Ctrl + T` | `Cmd + T`
- **Close the current tab**: `Ctrl + W` | `Cmd + W`
- **Reopen the last closed tab**: `Ctrl + Shift + T` | `Cmd + Shift + T` (powered by in-memory tab restoration stack)
- **Switch to next tab**: `Ctrl + Tab` / `Ctrl + PgDn` | `Cmd + Option + Right` / `Ctrl + Tab`
- **Switch to previous tab**: `Ctrl + Shift + Tab` / `Ctrl + PgUp` | `Cmd + Option + Left` / `Ctrl + Shift + Tab`
- **Jump to specific tab (1-8)**: `Ctrl + 1..8` | `Cmd + 1..8`
- **Jump to last tab**: `Ctrl + 9` | `Cmd + 9`
- **Open a new window**: `Ctrl + N` | `Cmd + N`
- **Open an Incognito / Private window**: `Ctrl + Shift + N` | `Cmd + Shift + N` (or `Cmd + Shift + P`)
- **Close the current window**: `Ctrl + Shift + W` / `Alt + F4` | `Cmd + Shift + W`
- **Minimize the current window**: `Alt + Space` then `N` | `Cmd + M`
- **Quit the browser completely**: `Ctrl + Shift + Q` | `Cmd + Q`

#### 2. Address Bar & Search
- **Highlight the address bar**: `Ctrl + L` / `Alt + D` / `F6` | `Cmd + L`
- **Open search in the address bar**: `Ctrl + K` / `Ctrl + E` | `Cmd + K`
- **Add www. and .com to typed text**: `Ctrl + Enter` | `Cmd + Enter`
- **Open address bar URL in a new tab**: `Alt + Enter` | `Option + Enter`
- **Find text on the current page**: `Ctrl + F` | `Cmd + F` (floating Chrome Find-in-page bar with live match counts)
- **Jump to next match in Find bar**: `Enter` / `Ctrl + G` / `F3`
- **Jump to previous match in Find bar**: `Shift + Enter` / `Ctrl + Shift + G` / `Shift + F3`

#### 3. Page Navigation & Scrolling
- **Go back one page**: `Alt + Left Arrow` | `Cmd + Left Arrow` / `Cmd + [`
- **Go forward one page**: `Alt + Right Arrow` | `Cmd + Right Arrow` / `Cmd + ]`
- **Reload the current page**: `F5` / `Ctrl + R` | `Cmd + R`
- **Hard reload (ignore cache)**: `Ctrl + F5` / `Ctrl + Shift + R` | `Cmd + Shift + R`
- **Stop loading the page**: `Esc`
- **Scroll down one screen**: `Space` / `PgDn` (smooth viewport scroll)
- **Scroll up one screen**: `Shift + Space` / `PgUp`
- **Jump to bottom of page**: `End` | `Cmd + Down Arrow`
- **Jump to top of page**: `Home` | `Cmd + Up Arrow`
- **Link click modifiers**: `Ctrl + Click` (new background tab), `Ctrl + Shift + Click` (new foreground tab), `Shift + Click` (new window)

#### 4. Browser Features, Bookmarks & Zoom
- **Bookmark current page**: `Ctrl + D` | `Cmd + D`
- **Bookmark all open tabs**: `Ctrl + Shift + D` | `Cmd + Shift + D`
- **Show / hide Bookmarks bar**: `Ctrl + Shift + B` | `Cmd + Shift + B`
- **Open Bookmark Manager**: `Ctrl + Shift + O` | `Cmd + Option + B`
- **Open browsing History**: `Ctrl + H` | `Cmd + Y`
- **Open Downloads page**: `Ctrl + J` | `Cmd + Shift + J`
- **Open Clear Browsing Data dialog**: `Ctrl + Shift + Delete` | `Cmd + Shift + Delete`
- **Zoom In**: `Ctrl + +` / `Ctrl + =` | `Cmd + +`
- **Zoom Out**: `Ctrl + -` | `Cmd + -`
- **Reset zoom to 100%**: `Ctrl + 0` | `Cmd + 0`
- **Toggle full-screen mode**: `F11` | `Ctrl + Cmd + F`
- **Print current page**: `Ctrl + P` | `Cmd + P`
- **Save current page**: `Ctrl + S` | `Cmd + S`

#### 5. Developer Tools
- **Open Developer Tools**: `F12` / `Ctrl + Shift + I` | `Cmd + Option + I`
- **Inspect specific element**: `Ctrl + Shift + C` | `Cmd + Shift + C`
- **Open JavaScript Console**: `Ctrl + Shift + J` | `Cmd + Option + J`
- **View page source code**: `Ctrl + U` | `Cmd + Option + U` (opens `view-source:` in new tab)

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

---

## 9. Resolution of Chromium `ERR_ABORTED (-3)` & Google Webview Compatibility

When navigating to sites with HTTP 302/303 redirects or security checks (e.g., `https://gemini.google.com/app?hl=en-IN` redirecting to Google Accounts):
1. **Handling Redirect Aborts (`ERR_ABORTED -3`)**:
   - In Chromium and Electron, following an HTTP redirect aborts the original request with `errno: -3` (`net::ERR_ABORTED`).
   - Wrapped `webview.loadURL()` and `webview.reload()` inside `BrowserContext.jsx` with Promise rejection handlers that intercept and gracefully swallow harmless `(-3)` redirects rather than raising unhandled `GUEST_VIEW_MANAGER_CALL` exceptions.
2. **Google Accounts & Gemini User-Agent Parity**:
   - Google blocks embedded Electron webviews from accessing Gemini and Google accounts when `Electron/` appears in headers.
   - Configured `app.on('session-created')` and `session.defaultSession` to apply a clean Chrome 131 User-Agent across all partitions and webview instances, stripping any `Electron/` footprint.
   - Added direct `useragent` attribute to `<webview>` components in `WebviewContainer.jsx`.

---

## 10. Native Chrome "This site can’t be reached" Error Page

When web navigation fails (DNS resolution failure, connection refused, host unreachable, offline, or timeout):
1. **Authentic Chrome Layout & Typography**:
   - Folded document with sad face icon SVG matching Google Chrome's native error page.
   - Prominent heading: **"This site can’t be reached"**.
   - Contextual error message mapping:
     - `DNS_PROBE_FINISHED_NXDOMAIN` / `ERR_NAME_NOT_RESOLVED`: *"Check if there is a typo in [hostname]."*
     - `ERR_CONNECTION_REFUSED`: *"[hostname] refused to connect."*
     - `ERR_CONNECTION_TIMED_OUT`: *"[hostname] took too long to respond."*
     - `ERR_INTERNET_DISCONNECTED`: *"Try: Checking the network cables, modem, and router."*
2. **Actionable Suggestions & Monospace Code**:
   - Detailed "Try:" suggestions for checking the proxy, firewall, Wi-Fi, and Windows Network Diagnostics.
   - Standard Chromium error code displayed in monospace at the bottom.
3. **Interactive "Reload" Button**:
   - Blue Chrome-style "Reload" button that resets error state and re-invokes navigation.
   - Re-attempting navigation via address bar, `F5`, or `Ctrl+R` automatically clears the error state and retries the connection.

---

## 11. Complete Keyboard Shortcuts Suite & In-Page Find Bar

Full parity with standard Chromium/Chrome/Brave and macOS keyboard combinations across 5 core categories:
1. **Tab & Window Management**:
   - `Ctrl+T` / `Cmd+T`: New tab
   - `Ctrl+W` / `Cmd+W`: Close tab
   - `Ctrl+Shift+T` / `Cmd+Shift+T`: Reopen last closed tab (via historical stack)
   - `Ctrl+Tab` / `Ctrl+Shift+Tab`: Switch to next / previous tab
   - `Ctrl+1..8` / `Cmd+1..8`: Jump to specific tab; `Ctrl+9` / `Cmd+9`: Jump to last tab
   - `Ctrl+N` / `Cmd+N`: Open new window
   - `Ctrl+Shift+N` / `Cmd+Shift+N`: Open separate incognito window
   - `Ctrl+Shift+W` / `Alt+F4`: Close window
   - `Alt+Space then N` / `Cmd+M`: Minimize window
   - `Ctrl+Shift+Q` / `Cmd+Q`: Quit application
2. **Address Bar & Search**:
   - `Ctrl+L` / `Alt+D` / `F6`: Focus and highlight address bar
   - `Ctrl+K` / `Ctrl+E`: Focus address bar for search
   - `Ctrl+Enter`: Append `www.` and `.com` and navigate
   - `Alt+Enter`: Open typed URL in a new foreground tab
   - `Ctrl+F` / `Cmd+F`: Open floating Chrome-style Find-in-Page bar with live match counter, `Enter` (Next match), `Shift+Enter` (Previous match), and `Esc` (Dismiss)
3. **Page Navigation & Scrolling**:
   - `Alt+Left` / `Alt+Right`: Back / Forward
   - `F5` / `Ctrl+R`: Reload; `Ctrl+F5` / `Ctrl+Shift+R`: Hard reload
   - `Esc`: Stop loading page and dismiss modal overlays
   - `Space` / `Shift+Space`: Smooth scroll down / up
   - `Home` / `End`: Scroll to top / bottom of document
4. **Browser Features, Bookmarks & Zoom**:
   - `Ctrl+D`: Bookmark current page
   - `Ctrl+Shift+D`: Bookmark all open tabs
   - `Ctrl+Shift+B`: Toggle Bookmarks bar visibility
   - `Ctrl+Shift+O`: Open Bookmark Manager
   - `Ctrl+H`: Open Browsing History
   - `Ctrl+J` / `Cmd+Shift+J`: Open Downloads Manager
   - `Ctrl+Shift+Delete`: Open Clear Browsing Data modal
   - `Ctrl +` / `Ctrl -` / `Ctrl 0`: Zoom in, zoom out, reset zoom to 100%
   - `F11`: Toggle Fullscreen mode
   - `Ctrl+P`: Print active page
   - `Ctrl+S`: Save active page
5. **Developer Tools**:
   - `F12` / `Ctrl+Shift+I`: Toggle Chromium Developer Tools
   - `Ctrl+Shift+C`: Inspect page element
   - `Ctrl+Shift+J`: Open JavaScript console
   - `Ctrl+U`: View page source code

---

## 12. Full-Featured Downloads Manager (Chrome Parity)

Production-grade file download architecture integrated across Electron backend and React frontend:
1. **Multi-Session Electron Download Hooking**:
   - Hooks into `session.defaultSession` and dynamic profile partitions via `sess.on('will-download')`.
   - Tracks download states: `progressing`, `completed`, `cancelled`, and `interrupted`.
   - Calculates transfer speed (bytes/sec) and progress percentages in real time.
   - IPC broadcasting (`download-started`, `download-progress`, `download-completed`) to all browser windows.
2. **Download Controls (Pause / Resume / Cancel)**:
   - Full pause and resume capability using Electron's `DownloadItem.pause()` and `DownloadItem.resume()`.
   - Cancellation via `DownloadItem.cancel()`.
3. **File Explorer & Launch Integration**:
   - **Open File**: Safely executes downloaded files in native default OS applications using `shell.openPath()`.
   - **Show in Folder**: Highlights and reveals downloaded files directly in Windows File Explorer using `shell.showItemInFolder()`.
   - **Downloads Folder Shortcut**: 1-click button to open the user's system Downloads directory.
4. **Interactive Downloads UI (`DownloadsModal.jsx`) & Toolbar Badge**:
   - **Toolbar Download Button**: Positioned in `NavigationBar.jsx` with an active download counter badge that dynamically highlights when downloads are in progress.
   - **Chrome-style Downloads Manager**: Accessible via `Ctrl+J` / `Cmd+Shift+J` or clicking the toolbar icon.
   - **Smart File Type Icons**: Visual iconography for images, documents, archives, code files, videos, audio, and binaries.
   - **Live Progress Bars**: Cyan-to-indigo animated gradient progress bars showing transferred bytes, total size, speed, and percentages.
   - **Search & Filter**: Instant search filter for finding files by name or source domain.
   - **Privacy Isolation**: Downloads in normal mode persist across restarts in `localStorage`; downloads in Incognito mode are strictly ephemeral and never written to disk storage.

---

## 13. Auto-Quit on Last Tab Close (Standard Chrome Parity)

In standard desktop browsers (such as Google Chrome, Brave, and Edge on Windows/Linux):
1. **Closing the Last Tab Closes the Window**:
   - When closing the last remaining tab in a window (via the tab's close `x` button or `Ctrl+W` / `Cmd+W`), the browser no longer replaces it with an empty blank tab.
   - It directly invokes `window.electronAPI.closeWindow()`, closing that window instance.
2. **Quitting the Application**:
   - When all open windows are closed, Electron's `app.on('window-all-closed')` cleanly terminates the browser process (`app.quit()`).


