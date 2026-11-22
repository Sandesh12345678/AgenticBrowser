# AI-Browser (Nexus Browser) — Complete Codebase Architecture & File Guide (`explainfile.md`)

This document provides a comprehensive, file-by-file breakdown of the entire **AI-Browser** project. It explains the purpose of each file, the exact logic and code it contains, why it is required, and how each component interacts across the **Electron**, **React Frontend**, **Express Backend**, and **PostgreSQL/Supabase** architecture.

---

## 🏗️ High-Level System Architecture

```mermaid
graph TD
    subgraph "Desktop Shell (Electron)"
        Main["electron/main.js\n(Window Manager, IPC, Downloads, Partitions)"]
        Preload["electron/preload.js\n(Secure IPC ContextBridge)"]
    end

    subgraph "Frontend UI (React 19 + Vite)"
        App["frontend/src/App.jsx"]
        Context["frontend/src/context/BrowserContext.jsx\n(Global State, Tabs, Shortcuts, Webview Refs)"]
        UI["Components\n(TabBar, NavigationBar, WebviewContainer, Modals)"]
        API_Client["frontend/src/services/api.js\n(Axios REST Client)"]
    end

    subgraph "Backend API (Node.js + Express)"
        Server["backend/src/server.js\n(Express Server, CORS, Router Mounting)"]
        Routes["backend/src/routes/*.js\n(Bookmarks, History, Settings, Profiles, Auth)"]
        Store["backend/src/services/store.js\n(In-Memory Resilience Cache)"]
        DB_Config["backend/src/config/supabase.js\n(Supabase Client Connection)"]
    end

    subgraph "Database (PostgreSQL / Supabase)"
        Schema["supabase/schema.sql\n(Profiles, Bookmarks, History, Settings Tables)"]
    end

    Main -->|Injects Bridge| Preload
    Preload -->|Exposes electronAPI| Context
    Context --> App
    App --> UI
    UI -->|Triggers Actions| Context
    Context -->|Webview Controls| Main
    Context -->|HTTP Requests| API_Client
    API_Client -->|REST API (Port 5000)| Server
    Server --> Routes
    Routes --> Store
    Routes --> DB_Config
    DB_Config --> Schema
```

---

## 📁 1. Root Configuration & Project Automation

### 1. `package.json`
- **Location**: `package.json`
- **Purpose**: Defines root-level lifecycle scripts, orchestrates concurrent execution of backend, frontend, and Electron, and manages shared dependencies.
- **Type of Code / Logic**:
  - `concurrently` command configuration to start `backend`, `frontend`, and `electron` in parallel with a single `npm run dev`.
  - `predev` lifecycle hook that automatically invokes `scripts/clean-ports.js` before booting servers.
  - Scripts for isolated package installations (`npm run install:all`) and production building (`npm run build`).
- **Why Required**: Without this file, developers would have to manually open three separate terminals, remember custom port flags, and execute `npm run dev` in each subfolder while risking port collisions.
- **Interactions**: Calls `scripts/clean-ports.js`, `backend/package.json`, `frontend/package.json`, and `electron/main.js`.

---

### 2. `scripts/clean-ports.js`
- **Location**: `scripts/clean-ports.js`
- **Purpose**: Diagnostic cleanup utility that detects and terminates orphaned background Node.js processes occupying ports `5000` (Backend API) and `5173` (Vite Frontend).
- **Type of Code / Logic**:
  - Executes Windows `netstat -ano -p tcp` to find listening PIDs on ports 5000 and 5173.
  - Runs `taskkill /F /PID <pid>` to forcefully release occupied network sockets.
  - Automatically runs before `npm run dev` via `npm run predev`.
- **Why Required**: On Windows, when Electron or nodemon is stopped abruptly, background Node processes often remain bound to ports 5000/5173, causing Vite to throw fatal `Error: Port 5173 is already in use` and crashing dev startup.
- **Interactions**: Executed automatically by the root `package.json` `predev` script before development servers start.

---

### 3. `.env` & `.env.example`
- **Location**: `.env` and `.env.example`
- **Purpose**: Environment configuration files defining backend server ports, Supabase credentials, and Google Gemini AI API keys.
- **Type of Code / Logic**:
  - Key-value pairs: `PORT=5000`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `GEMINI_API_KEY`.
- **Why Required**: Keeps sensitive database keys and API tokens out of hardcoded source code, allowing flexible configuration across local testing and production environments.
- **Interactions**: Loaded by `backend/src/server.js` and `backend/src/config/supabase.js` using `dotenv`.

---

### 4. `update.md`
- **Location**: `update.md`
- **Purpose**: Comprehensive, historical changelog documenting every enhancement, bug fix, architectural refactoring, and feature addition from day one with browser-parity comparisons.
- **Type of Code / Logic**: Markdown documentation detailing the elimination of hardcoded data, keyboard shortcuts, multi-window profiles, download management, and error pages.
- **Why Required**: Serves as the canonical engineering log and reference for current browser behaviors and past fixes.

---

## ⚡ 2. Electron Host Shell (Desktop Engine)

### 1. `electron/main.js`
- **Location**: `electron/main.js`
- **Purpose**: The main process entry point of the Electron application. Responsible for window lifecycle, Chromium webview security, multi-window profile partitions, keyboard shortcuts, download tracking, and IPC handlers.
- **Type of Code / Logic**:
  - **Window Creation & Management**: Spawns frameless `BrowserWindow` instances (`createWindow`, `createIncognitoWindow`, `createProfileWindow`).
  - **Partition & Session Isolation**: Configures persistent storage partitions (`persist:profile_${id}`) for separate profiles and ephemeral partitions (`incognito_${timestamp}`) for private browsing.
  - **Clean Chromium User-Agent**: Applies Chrome 131 User-Agent on `session.defaultSession` and `session-created` events to eliminate Google sign-in/Gemini `ERR_ABORTED (-3)` blocks.
  - **Chrome Downloads Interception**: Uses `sess.on('will-download')` to capture active downloads, compute transfer speeds, broadcast progress to renderers, and handle pause, resume, cancel, `shell.showItemInFolder`, and `shell.openPath`.
  - **IPC Handlers**: Handles window minimize, maximize, close, cache clearing, zoom level control, fullscreen toggle, in-page search (`findInPage`), and app quit.
  - **Window Lifecycle**: Enforces `app.on('window-all-closed')` to quit the browser when all windows/tabs are closed.
- **Why Required**: Electron applications cannot run without a main process. It acts as the bridge between operating system capabilities (file system, OS windows, native menus) and the web renderer.
- **Interactions**: Loads `frontend/dist/index.html` or `http://127.0.0.1:5173/`, injects `electron/preload.js`, and communicates with `frontend/src/context/BrowserContext.jsx`.

---

### 2. `electron/preload.js`
- **Location**: `electron/preload.js`
- **Purpose**: Secure IPC bridge executing in an isolated context between Node.js main process and the browser window DOM.
- **Type of Code / Logic**:
  - Uses Electron `contextBridge.exposeInMainWorld('electronAPI', { ... })` to expose safe, whitelisted IPC invocation functions.
  - Exposes window controls (`minimizeWindow`, `maximizeWindow`, `closeWindow`, `toggleFullscreen`).
  - Exposes download events and controls (`onDownloadStarted`, `onDownloadProgress`, `onDownloadCompleted`, `pauseDownload`, `resumeDownload`, `cancelDownload`, `openDownloadedFile`, `showInFolder`).
  - Exposes profile and window launchers (`openProfileWindow`, `openIncognitoWindow`, `openNewWindow`).
  - Exposes browser utilities (`clearCache`, `getCacheSize`, `openDevTools`, `setZoomLevel`, `findInPage`, `stopFindInPage`).
- **Why Required**: Chromium security forbids direct `nodeIntegration` in renderers to prevent XSS attacks from executing arbitrary OS shell commands. The preload script ensures safe, controlled communication.
- **Interactions**: Consumed by all React components and hooks via `window.electronAPI`.

---

## 🗄️ 3. Database Layer (Supabase / PostgreSQL)

### 1. `supabase/schema.sql`
- **Location**: `supabase/schema.sql`
- **Purpose**: Complete PostgreSQL database schema definition for user accounts, browser profiles, bookmarks, history, shortcuts, and settings.
- **Type of Code / Logic**:
  - Table schemas: `profiles`, `bookmarks`, `history`, `shortcuts`, `settings`.
  - Foreign key relations with `ON DELETE CASCADE` linked to `profiles(id)`.
  - Indexes on `url`, `created_at`, and `profile_id` for fast query performance.
  - Clean slate setup: Contains no hardcoded user data or dummy shortcuts/bookmarks.
- **Why Required**: Defines the persistent data contracts for the PERN architecture, enabling profile-specific synchronization and history storage.
- **Interactions**: Executed in Supabase SQL editor or PostgreSQL to provision database tables queried by `backend/src/routes/*.js`.

---

## 🖥️ 4. Backend Layer (Node.js & Express REST API)

### 1. `backend/src/server.js`
- **Location**: `backend/src/server.js`
- **Purpose**: Express HTTP server bootstrapper. Configures middleware, health checks, and mounts all REST routing modules.
- **Type of Code / Logic**:
  - Configures `cors()`, `express.json()`, and `express.urlencoded()`.
  - Mounts routes:
    - `/api/bookmarks` -> `routes/bookmarks.js`
    - `/api/history` -> `routes/history.js`
    - `/api/settings` -> `routes/settings.js`
    - `/api/profiles` -> `routes/profiles.js`
    - `/api/shortcuts` -> `routes/shortcuts.js`
    - `/api/auth` -> `routes/auth.js`
  - Health check endpoint `/api/health` returning uptime and status.
- **Why Required**: Acts as the central REST API coordinator that receives HTTP requests from the React frontend and routes them to appropriate database services.
- **Interactions**: Consumed by `frontend/src/services/api.js`.

---

### 2. `backend/src/config/supabase.js`
- **Location**: `backend/src/config/supabase.js`
- **Purpose**: Initializes and exports the official Supabase JavaScript client (`@supabase/supabase-js`).
- **Type of Code / Logic**:
  - Reads `SUPABASE_URL` and `SUPABASE_ANON_KEY` from process environment variables.
  - Validates presence of credentials; if missing, issues warnings and enables graceful fallback to in-memory store.
- **Why Required**: Centralizes database authentication and connection configuration in one file.
- **Interactions**: Imported by all route handlers in `backend/src/routes/*.js`.

---

### 3. `backend/src/services/store.js`
- **Location**: `backend/src/services/store.js`
- **Purpose**: Zero-dependency, in-memory local resilience store providing offline fallback whenever the external Supabase database is unreachable or unconfigured.
- **Type of Code / Logic**:
  - In-memory JavaScript arrays: `localStore.bookmarks = []`, `localStore.history = []`, `localStore.shortcuts = []`, `localStore.profiles = []`, `localStore.settings = {}`.
  - CRUD helper methods mirroring database operations with UUID generation (`crypto.randomUUID()`).
  - Contains strictly empty default arrays to preserve the clean-slate browser specification.
- **Why Required**: Guarantees that the browser remains fully operational even if the internet is down, Supabase credentials are missing, or database migrations are incomplete.
- **Interactions**: Used as a fallback by `backend/src/routes/*.js` inside `catch` blocks.

---

### 4. `backend/src/routes/bookmarks.js`
- **Location**: `backend/src/routes/bookmarks.js`
- **Purpose**: Express router handling bookmark CRUD operations scoped by `profile_id`.
- **Type of Code / Logic**:
  - `GET /`: Retrieves all bookmarks for the active profile ordered by creation date.
  - `POST /`: Creates a new bookmark (`title`, `url`, `favicon_url`, `profile_id`).
  - `PUT /:id`: Updates bookmark title or URL.
  - `DELETE /:id`: Deletes a bookmark.
  - Fallback logic forwarding to `store.js` if Supabase query fails.
- **Why Required**: Powers bookmark addition, deletion, and toolbar rendering in the UI.
- **Interactions**: Called by `frontend/src/services/api.js` (`getBookmarks`, `addBookmark`, etc.).

---

### 5. `backend/src/routes/history.js`
- **Location**: `backend/src/routes/history.js`
- **Purpose**: Express router handling browsing history logging and search.
- **Type of Code / Logic**:
  - `GET /`: Fetches historical navigation entries for a specific profile.
  - `POST /`: Records a visited URL, title, and favicon. Includes deduplication logic.
  - `DELETE /:id`: Removes a single history entry.
  - `DELETE /`: Clears all history for a profile.
- **Why Required**: Provides persistent navigation history across sessions.
- **Interactions**: Called by `BrowserContext.jsx` on webview navigation and by `HistoryModal.jsx`.

---

### 6. `backend/src/routes/settings.js`
- **Location**: `backend/src/routes/settings.js`
- **Purpose**: Express router managing user browser preferences per profile.
- **Type of Code / Logic**:
  - Manages `theme` ('dark', 'light', 'cyber', 'incognito'), `search_engine` ('google', 'duckduckgo', 'bing', 'ecosia'), `bookmarks_bar_visible`, `ad_block_enabled`, `sidebar_position`.
  - `GET /:profileId`: Reads profile settings.
  - `PUT /:profileId`: Updates and persists modified settings.
- **Why Required**: Retains user customization, theme choices, and search engine selections between sessions.
- **Interactions**: Consumed by `SettingsModal.jsx` and `BrowserContext.jsx`.

---

### 7. `backend/src/routes/profiles.js`
- **Location**: `backend/src/routes/profiles.js`
- **Purpose**: Express router managing browser profiles for multi-identity browsing.
- **Type of Code / Logic**:
  - `GET /`: Lists all profiles.
  - `POST /`: Creates a new profile (`name`, `avatar`, `color`).
  - `PUT /:id`: Updates profile name or icon.
  - `DELETE /:id`: Deletes profile and all associated cascaded data.
  - `POST /:id/switch`: Sets active profile flag.
- **Why Required**: Enables multi-profile architecture (Work, Personal, Developer) with isolated tabs and windows.
- **Interactions**: Consumed by `ProfileModal.jsx` and `BrowserContext.jsx`.

---

### 8. `backend/src/routes/shortcuts.js`
- **Location**: `backend/src/routes/shortcuts.js`
- **Purpose**: Express router managing quick-access speed dial tiles displayed on the New Tab Page (`about:blank`).
- **Type of Code / Logic**:
  - CRUD operations for speed-dial shortcuts (`title`, `url`, `icon_url`, `profile_id`).
  - Clean slate setup: returns empty list if no user shortcuts have been added.
- **Why Required**: Allows users to customize their New Tab Page with favorite sites.
- **Interactions**: Consumed by `NewTabPage.jsx` and `BrowserContext.jsx`.

---

### 9. `backend/src/routes/auth.js`
- **Location**: `backend/src/routes/auth.js`
- **Purpose**: Full-featured Express authentication router implementing multi-tenant data isolation, email OTP verification, password hashing, and login alerts.
- **Type of Code / Logic**:
  - `POST /send-otp`: Generates a cryptographic 6-digit OTP code, stores it in `public.otp_codes`, and asynchronously dispatches a branded HTML email via background delivery for near-instant (<100ms) API response times.
  - `POST /verify-otp`: Validates the 6-digit OTP for either sign-up (creating user in `public.users` with PBKDF2-SHA512 password hash and auto-provisioning primary profile/settings) or passwordless login, issuing an HMAC-SHA256 JWT token.
  - `POST /login`: Validates password credentials, records `last_login_at`, and triggers an automated sign-in alert security email.
  - `POST /forgot-password/request` & `/forgot-password/reset`: Manages two-step secure password reset via email OTP verification.
  - `GET /me`: Authenticated endpoint validating JWT tokens to restore active user sessions.
- **Why Required**: Provides complete multi-tenant account security, ensuring different browser users cannot access each other's private data.
- **Interactions**: Consumed by `AuthModal.jsx` and `BrowserContext.jsx`; leverages `store.js`, `security.js`, and `mailer.js`.

---

### 10. `backend/src/services/mailer.js`
- **Location**: `backend/src/services/mailer.js`
- **Purpose**: Direct SMTP mail delivery client and HTML email template builder for OTP codes and security alerts.
- **Type of Code / Logic**:
  - Direct Node.js TLS/Net socket implementation supporting port 465 (implicit TLS) and port 587 (STARTTLS) with zero external npm dependencies.
  - Generates responsive, high-contrast HTML email templates (`buildOtpEmailHtml`, `buildLoginAlertEmailHtml`) styled with modern dark slate (`#0f172a`) and indigo (`#6366f1`) themes.
  - Includes local console fallback logger for offline development resilience.
- **Why Required**: Sends real verification OTP codes for signups/logins and automated security notifications on every sign-in.
- **Interactions**: Called by `backend/src/routes/auth.js`.

---

### 11. `backend/src/middleware/auth.js`
- **Location**: `backend/src/middleware/auth.js`
- **Purpose**: Express middleware for JWT authentication and multi-tenant request scoping.
- **Type of Code / Logic**:
  - `requireAuth`: Enforces valid Bearer JWT tokens in `Authorization` headers.
  - `optionalAuth`: Extracts and attaches authenticated `user` to `req.user` if a token is present, falling back cleanly to `DEFAULT_USER_ID` for guest sessions.
- **Why Required**: Ensures bookmarks, history, profiles, shortcuts, and settings are strictly partitioned per authenticated user.
- **Interactions**: Used across all backend routers (`bookmarks.js`, `history.js`, `settings.js`, `profiles.js`, `shortcuts.js`).

---

### 12. `backend/src/utils/security.js`
- **Location**: `backend/src/utils/security.js`
- **Purpose**: Cryptographic security utilities for passwords, tokens, and verification codes.
- **Type of Code / Logic**:
  - `hashPassword` & `verifyPassword`: PBKDF2-SHA512 key derivation with 10,000 iterations and 16-byte random salts.
  - `generateNumericOtp`: Cryptographically secure 6-digit numeric OTP generator using `crypto.randomInt()`.
  - `generateToken` & `verifyToken`: Stateless HMAC-SHA256 JWT creation and signature verification.
- **Why Required**: Powers zero-compromise credential security without external third-party authentication lock-in.
- **Interactions**: Used by `auth.js` and `middleware/auth.js`.

---

### 13. `backend/migrate.js`
- **Location**: `backend/migrate.js`
- **Purpose**: Direct database migration runner connecting to Supabase PostgreSQL using `pg.Pool`.
- **Type of Code / Logic**:
  - Connects to `DATABASE_URL` over SSL, reads `supabase/schema.sql`, executes all table creation and constraint queries, and notifies PostgREST (`NOTIFY pgrst, 'reload schema'`).
- **Why Required**: Ensures database tables (`users`, `otp_codes`, `profiles`, `bookmarks`, `history`, `shortcuts`, `settings`) and foreign keys are created and updated in the live database.
- **Interactions**: Reads `supabase/schema.sql` and connects to live PostgreSQL.

---

## 🎨 5. Frontend Core (React 19, Vite, Styling, State & API Client)

### 1. `frontend/vite.config.js`
- **Location**: `frontend/vite.config.js`
- **Purpose**: Vite build tool and development server configuration.
- **Type of Code / Logic**:
  - Uses `@vitejs/plugin-react` for Fast Refresh and JSX compilation.
  - Sets `base: './'` for relative asset paths required by Electron `file://` loading.
  - Configures dev server port `5173`.
- **Why Required**: Bundles and transpiles React 19 JSX code into optimized production JavaScript and CSS assets.
- **Interactions**: Executed by `npm run dev:frontend` and `npm run build:frontend`.

---

### 2. `frontend/index.html`
- **Location**: `frontend/index.html`
- **Purpose**: The single-page application (SPA) HTML shell.
- **Type of Code / Logic**:
  - Defines viewport meta tags and mounts `#root` div.
  - Loads Google Inter font and `frontend/src/main.jsx`.
- **Why Required**: Browser and Electron renderers require an initial HTML file to mount the React component hierarchy.
- **Interactions**: Loaded by Electron's `win.loadURL()` / `win.loadFile()`.

---

### 3. `frontend/src/main.jsx`
- **Location**: `frontend/src/main.jsx`
- **Purpose**: React application mounting entry point.
- **Type of Code / Logic**:
  - Creates React 19 root using `createRoot(document.getElementById('root'))`.
  - Renders `<App />` inside `<React.StrictMode>`.
- **Why Required**: Initializes the React runtime and attaches the application to the DOM.
- **Interactions**: Imports `App.jsx` and `index.css`.

---

### 4. `frontend/src/App.jsx`
- **Location**: `frontend/src/App.jsx`
- **Purpose**: Top-level layout container organizing the browser chrome, web viewport, and modal overlays.
- **Type of Code / Logic**:
  - Wraps the entire hierarchy inside `<BrowserProvider>`.
  - Renders the browser chrome bars: `<TabBar />`, `<NavigationBar />`, `<BookmarksBar />`.
  - Renders the split viewport: `<FindInPage />`, `<WebviewContainer />`, and `<SidePanel />`.
  - Mounts all global modal dialogs: `<SettingsModal />`, `<HistoryModal />`, `<BookmarksModal />`, `<DownloadsModal />`, `<ProfileModal />`, `<AuthModal />`.
- **Why Required**: Defines the spatial arrangement of the browser interface.
- **Interactions**: Assembles all components from `frontend/src/components/`.

---

### 5. `frontend/src/index.css`
- **Location**: `frontend/src/index.css`
- **Purpose**: Global stylesheet defining design system tokens, CSS variables, glassmorphism effects, scrollbars, and animations.
- **Type of Code / Logic**:
  - CSS Custom Properties for theme switching (`--bg-base`, `--bg-chrome`, `--text-primary`, `--accent-primary`, etc.) supporting `dark`, `light`, `cyber`, and `incognito` themes.
  - Custom scrollbar styling and glass panel backdrop filters.
  - Keyframe animations (`spin`, `fadeIn`, `slideDown`, `pulse`).
  - Drag region utility classes (`-webkit-app-region: drag` and `no-drag`) for frameless window movement.
- **Why Required**: Provides the cohesive, polished, modern visual appearance across all browser themes.
- **Interactions**: Loaded by `main.jsx` and applied globally to all components.

---

### 6. `frontend/src/context/BrowserContext.jsx`
- **Location**: `frontend/src/context/BrowserContext.jsx`
- **Purpose**: The central brain and global state coordinator of the browser. Manages tabs, active navigation, keyboard shortcuts, history, bookmarks, downloads, zoom, themes, and webview references.
- **Type of Code / Logic**:
  - **Tabs Engine**: Manages `tabs` state array, `activeTabId`, `addTab()`, `closeTab()`, and `closedTabsStack` (for `Ctrl+Shift+T` tab restoration).
  - **Auto-Quit on Last Tab Close**: When closing the last remaining tab in a window, automatically triggers `window.electronAPI.closeWindow()`.
  - **Chromium Shortcuts Suite**: Comprehensive keyboard listener handling 38+ shortcuts across 5 categories (`Ctrl+T`, `Ctrl+W`, `Ctrl+Tab`, `Ctrl+1..9`, `Ctrl+F`, `Ctrl+J`, `F11`, `F12`, etc.).
  - **Downloads Engine**: Subscribes to Electron download IPC events (`onDownloadStarted`, `onDownloadProgress`, `onDownloadCompleted`), persists history to `localStorage` (except in incognito), and exposes download controls (`pauseDownload`, `resumeDownload`, `cancelDownload`, `openDownloadedFile`, `showInFolder`).
  - **Webview References**: Maintains `webviewRefs` map for direct DOM access to Electron `<webview>` elements.
  - **Private Browsing Isolation**: Strictly disallows profiles in incognito windows (`activeProfileId = null`).
- **Why Required**: Avoids prop-drilling by providing unified state management across the entire UI and Electron backend.
- **Interactions**: Consumed by virtually every component in `frontend/src/components/` via the `useBrowser()` hook.

---

### 7. `frontend/src/services/api.js`
- **Location**: `frontend/src/services/api.js`
- **Purpose**: Axios-based REST client communicating with the Express backend server on port `5000`.
- **Type of Code / Logic**:
  - Configures `axios.create({ baseURL: 'http://localhost:5000/api' })`.
  - Request interceptor injecting Bearer JWT auth tokens from `localStorage`.
  - API methods: `getBookmarks`, `addBookmark`, `getHistory`, `getSettings`, `getProfiles`, `getShortcuts`, `askAI`, `login`, `signUp`.
- **Why Required**: Decouples networking logic from React UI components.
- **Interactions**: Used by `BrowserContext.jsx`, `SidePanel.jsx`, and modal components.

---

## 🧩 6. Frontend UI Components

### 1. `frontend/src/components/TabBar.jsx`
- **Location**: `frontend/src/components/TabBar.jsx`
- **Purpose**: Chrome-like draggable top tab bar. Houses tabs, New Tab (+) button, profile avatar button, and native window control buttons (Minimize, Maximize, Close).
- **Type of Code / Logic**:
  - Draggable header bar (`-webkit-app-region: drag`) with non-draggable interactive buttons (`no-drag`).
  - Tab cards showing title, loading spinner, favicon, and close (`x`) button.
  - Window control buttons (minimize, maximize, close) mapped to `window.electronAPI`.
  - Profile avatar button placed beside window controls (strictly hidden in private/incognito mode).
- **Why Required**: Provides the primary tab switching and window management interface of the browser.
- **Interactions**: Consumes `tabs`, `activeTabId`, `addTab`, `closeTab` from `BrowserContext`.

---

### 2. `frontend/src/components/NavigationBar.jsx`
- **Location**: `frontend/src/components/NavigationBar.jsx`
- **Purpose**: Browser toolbar containing navigation buttons (Back, Forward, Reload/Stop, Home), Omnibox (address bar), bookmark toggle, zoom controls, downloads launcher, theme switch, incognito launcher, settings, and AI co-pilot toggle.
- **Type of Code / Logic**:
  - Dynamic Reload/Stop button: spins and turns to an `X` while a webview is loading.
  - Omnibox supporting search suggestions, `Ctrl+Enter` (`www..com`), and `Alt+Enter` (new tab navigation).
  - Zoom controls (`+`, `-`, and `%` reset).
  - Downloads button with real-time active download counter badge.
  - AI Co-Pilot toggle button with gradient glow.
- **Why Required**: Essential for user web navigation, URL entry, and quick tool access.
- **Interactions**: Uses `navigateTo`, `goBack`, `goForward`, `reloadTab`, `stopTabLoading`, `zoomIn`, `zoomOut`, `setIsDownloadsOpen`, and `setIsSidePanelOpen`.

---

### 3. `frontend/src/components/BookmarksBar.jsx`
- **Location**: `frontend/src/components/BookmarksBar.jsx`
- **Purpose**: Horizontal quick-access bookmarks strip under the navigation bar.
- **Type of Code / Logic**:
  - Renders horizontal row of user bookmarks with favicon and title.
  - Click navigates current tab; right-click / middle-click opens in a new tab.
  - Visibility toggled by settings or `Ctrl+Shift+B`.
- **Why Required**: Provides one-click access to frequently visited pages.
- **Interactions**: Reads `bookmarks` and `settings.bookmarks_bar_visible` from `BrowserContext`.

---

### 4. `frontend/src/components/WebviewContainer.jsx`
- **Location**: `frontend/src/components/WebviewContainer.jsx`
- **Purpose**: Renders the multi-tab web content using Electron `<webview>` tags and displays the native Chrome-style error page when a site cannot be reached.
- **Type of Code / Logic**:
  - Multi-tab rendering: keeps active tabs in the DOM and toggles visibility via `display: block / none` to prevent page reloads during tab switches.
  - Enforces `useragent={chromeUserAgent}` and partition isolation (`persist:profile_${id}`).
  - Binds Chromium webview events: `did-start-loading`, `did-stop-loading`, `did-fail-load`, `page-title-updated`, `page-favicon-updated`.
  - **Chrome "This site can’t be reached" Error Page**: Shows the sad document icon, failure explanation, troubleshooting checklist, and a blue Reload button upon connection failures (`DNS_PROBE_FINISHED_NXDOMAIN`, `ERR_CONNECTION_REFUSED`, etc.).
  - Fallback to `<NewTabPage />` when URL is `about:blank`.
- **Why Required**: The core browsing viewport where actual web pages are displayed.
- **Interactions**: Registers DOM instances into `webviewRefs.current[tab.id]` in `BrowserContext`.

---

### 5. `frontend/src/components/NewTabPage.jsx`
- **Location**: `frontend/src/components/NewTabPage.jsx`
- **Purpose**: Clean, elegant homepage displayed when opening a new tab (`about:blank`).
- **Type of Code / Logic**:
  - Displays greeting, digital clock, and centered search bar.
  - Customizable speed dial shortcuts grid.
  - Clean slate setup: displays only user-added shortcuts (no hardcoded sponsor links).
  - Incognito disclaimer banner when running in private browsing mode.
- **Why Required**: Provides the starting canvas for user web searches and speed dials.
- **Interactions**: Rendered by `WebviewContainer.jsx` when tab URL is `about:blank`.

---

### 6. `frontend/src/components/FindInPage.jsx`
- **Location**: `frontend/src/components/FindInPage.jsx`
- **Purpose**: Chrome-style floating in-page text search bar (`Ctrl+F` / `Cmd+F`).
- **Type of Code / Logic**:
  - Floating top-right overlay with input box, match count indicator (e.g. `2 / 7`), Next button (`Enter`), Previous button (`Shift+Enter`), and Close button (`Esc`).
  - Calls `webview.findInPage(text, options)` and listens to `found-in-page` webview events.
  - Calls `webview.stopFindInPage('clearSelection')` on dismiss.
- **Why Required**: Allows users to find keywords inside active web pages without opening developer tools.
- **Interactions**: Activated by `isFindOpen` state from `BrowserContext`.

---

### 7. `frontend/src/components/DownloadsModal.jsx`
- **Location**: `frontend/src/components/DownloadsModal.jsx`
- **Purpose**: Full-featured Chrome-style Downloads Manager overlay (`Ctrl+J` / `Cmd+Shift+J`).
- **Type of Code / Logic**:
  - **Header**: File counter, "Open Downloads Folder" button, and "Clear List" button.
  - **Real-Time Progress**: Live cyan/blue animated progress bars, speed metrics (KB/s, MB/s), bytes transferred, and percentages.
  - **Interactive Controls**: Pause, Resume, and Cancel buttons for in-flight downloads.
  - **Completed Actions**: "Open File" and "Show in Folder" buttons using native OS integration.
  - **Smart Icons**: Visual file icons for images, code, archives, audio, video, and documents.
  - **Search Bar**: Instant filter to locate downloaded files by name or source URL.
- **Why Required**: Complete file download management matching desktop browser standards.
- **Interactions**: Uses download state and helper methods from `BrowserContext`.

---

### 8. `frontend/src/components/HistoryModal.jsx`
- **Location**: `frontend/src/components/HistoryModal.jsx`
- **Purpose**: Browsing history viewer modal (`Ctrl+H`).
- **Type of Code / Logic**:
  - Displays reverse-chronological list of visited pages with timestamps, titles, URLs, and favicons.
  - Real-time search filter and single-item delete or "Clear All History" button.
  - Clicking any history item navigates the current tab to that URL.
- **Why Required**: Lets users search, revisit, and delete past browsing records.
- **Interactions**: Uses `history`, `removeHistoryItem`, `clearAllHistory` from `BrowserContext`.

---

### 9. `frontend/src/components/BookmarksModal.jsx`
- **Location**: `frontend/src/components/BookmarksModal.jsx`
- **Purpose**: Bookmark manager dialog (`Ctrl+Shift+O`).
- **Type of Code / Logic**:
  - Searchable list of saved bookmarks with edit title/URL and delete actions.
  - "Add Bookmark" manually via dialog.
- **Why Required**: Provides full management of saved bookmarks beyond the simple toolbar strip.
- **Interactions**: Uses `bookmarks`, `addBookmark`, `updateBookmark`, `deleteBookmark` from `BrowserContext`.

---

### 10. `frontend/src/components/SettingsModal.jsx`
- **Location**: `frontend/src/components/SettingsModal.jsx`
- **Purpose**: Comprehensive browser configuration modal.
- **Type of Code / Logic**:
  - Sections for Appearance (Theme switcher), Default Search Engine (Google, DuckDuckGo, Bing, Ecosia), Bookmarks Bar toggle, Privacy & Security (Clear cache, cookies, and local storage), and About Browser info.
- **Why Required**: Central control panel for browser customization and maintenance.
- **Interactions**: Uses `settings`, `saveSettings`, `clearBrowsingCache` from `BrowserContext`.

---

### 11. `frontend/src/components/ProfileModal.jsx`
- **Location**: `frontend/src/components/ProfileModal.jsx`
- **Purpose**: Profile switcher and management modal (accessed from TabBar avatar).
- **Type of Code / Logic**:
  - Displays existing user profiles with badges.
  - **Open in Separate Browser**: Opens selected profile in an independent Electron window with its own isolated partition (`persist:profile_${id}`).
  - Add new profile and delete profile actions.
- **Why Required**: Powers the multi-window, multi-profile user experience.
- **Interactions**: Uses `profiles`, `activeProfileId`, `createNewProfile`, `deleteProfile`, `openProfileInSeparateBrowser` from `BrowserContext`.

---

### 12. `frontend/src/components/AuthModal.jsx`
- **Location**: `frontend/src/components/AuthModal.jsx`
- **Purpose**: Multi-tenant user account modal supporting Email OTP sign-up, password/OTP sign-in, forgot password recovery, and active profile color matching.
- **Type of Code / Logic**:
  - **Dynamic Theme Matching**: Automatically inherits active profile avatar color (`profileColor`) for headers, tabs, buttons, focus borders, and glow shadows in dark/light modes.
  - **Two-Step Sign Up with Email OTP**: Captures email and password in Step 1, displays a prominent Step 2 Confirmation Card with a 1-click "Edit" typo recovery button, and verifies the 6-digit code.
  - **Passwordless & Password Sign In**: Switchable between instant 6-digit Email OTP login and PBKDF2-SHA512 password login.
  - **Forgot Password Flow**: Request reset OTP code $\rightarrow$ verify code and define new password.
  - **Loading Micro-Interactions**: Indeterminate animated top progress shimmer bar (`authProgressShimmer`), button pulse glow (`authPulseGlow`), rotating spinner (`authSpinner`), and dynamic contextual step messages (*"Sending verification code..."*, *"Activating Account..."*).
  - **Lifecycle Hygiene**: Cleans input states on submit and resets fields on modal close without triggering Temporal Dead Zone reference errors.
- **Why Required**: Gives hosted and shared users an isolated browser workspace with email-verified accounts.
- **Interactions**: Consumes `useBrowser()`, interacts with `api.login`, `api.sendOtp`, `api.verifyOtp`, `api.forgotPasswordReset`, and manages `user` session state.

---

### 13. `frontend/src/components/SidePanel.jsx`
- **Location**: `frontend/src/components/SidePanel.jsx`
- **Purpose**: Split-screen Autonomous AI Co-Pilot sidebar powered by Google Gemini 2.0.
- **Type of Code / Logic**:
  - 25% split layout beside `<WebviewContainer />`.
  - Context awareness: automatically extracts active tab URL, title, and page content to answer questions.
  - Action presets: "Summarize this page", "Explain code", "Extract key points", and custom chat queries.
  - Status indicators (Thinking, Active, Completed).
- **Why Required**: Delivers the signature AI browsing capability of the application.
- **Interactions**: Uses `activeTab` from `BrowserContext` and sends requests via `api.askAI()`.

---

## 📊 Summary Table

| Category | File Path | Primary Technology | Core Purpose |
|---|---|---|---|
| **Root & Tooling** | `package.json` | npm / JSON | Lifecycle scripts & concurrent boot (`npm run dev`) |
| **Root & Tooling** | `scripts/clean-ports.js` | Node.js / PowerShell | Kills dangling processes on ports 5000 and 5173 |
| **Electron** | `electron/main.js` | Electron Main / Chromium | Windows, partitions, downloads, IPC, security |
| **Electron** | `electron/preload.js` | Electron Preload | Safe `contextBridge` IPC exposure (`electronAPI`) |
| **Database** | `supabase/schema.sql` | PostgreSQL | SQL schema for profiles, bookmarks, history, settings |
| **Backend** | `backend/src/server.js` | Express / Node.js | REST API server on port 5000 |
| **Backend** | `backend/src/config/supabase.js` | Supabase JS Client | Cloud database connection & auth client |
| **Backend** | `backend/src/services/store.js` | JavaScript In-Memory | Offline resilience store & zero-seed fallback |
| **Backend** | `backend/src/routes/*.js` | Express Routers | CRUD endpoints for bookmarks, history, profiles, etc. |
| **Frontend Core** | `frontend/vite.config.js` | Vite 6 / Rollup | Bundling, JSX transpilation, port 5173 config |
| **Frontend Core** | `frontend/src/App.jsx` | React 19 JSX | Main UI layout, chrome bars, viewport & modals |
| **Frontend Core** | `frontend/src/index.css` | CSS3 Variables | Design system, glassmorphism, themes, animations |
| **Frontend State**| `frontend/src/context/BrowserContext.jsx`| React Context / Hooks | Tabs, shortcuts, downloads, webview refs, auto-quit |
| **Frontend API**  | `frontend/src/services/api.js` | Axios HTTP Client | REST network requests to port 5000 backend |
| **UI Component**  | `frontend/src/components/TabBar.jsx` | React JSX | Tabs, new tab (+), window controls, profile avatar |
| **UI Component**  | `frontend/src/components/NavigationBar.jsx`| React JSX | Navigation, Omnibox, zoom, downloads, AI toggle |
| **UI Component**  | `frontend/src/components/BookmarksBar.jsx` | React JSX | Quick-access bookmark strip under Omnibox |
| **UI Component**  | `frontend/src/components/WebviewContainer.jsx`| React JSX / `<webview>` | Multi-tab web renderer & Chrome error page |
| **UI Component**  | `frontend/src/components/NewTabPage.jsx` | React JSX | Clean speed-dial homepage on `about:blank` |
| **UI Component**  | `frontend/src/components/FindInPage.jsx` | React JSX | In-page text search bar (`Ctrl+F`) |
| **UI Component**  | `frontend/src/components/DownloadsModal.jsx`| React JSX | Chrome-style downloads manager (`Ctrl+J`) |
| **UI Component**  | `frontend/src/components/HistoryModal.jsx` | React JSX | Browsing history manager (`Ctrl+H`) |
| **UI Component**  | `frontend/src/components/BookmarksModal.jsx`| React JSX | Bookmark management modal (`Ctrl+Shift+O`) |
| **UI Component**  | `frontend/src/components/SettingsModal.jsx` | React JSX | Theme, search engine, cache clearing dialog |
| **UI Component**  | `frontend/src/components/ProfileModal.jsx` | React JSX | Multi-window profile switcher & creator |
| **UI Component**  | `frontend/src/components/AuthModal.jsx` | React JSX | User account login & registration |
| **UI Component**  | `frontend/src/components/SidePanel.jsx` | React JSX / Gemini | AI Co-Pilot sidebar for active page analysis |
