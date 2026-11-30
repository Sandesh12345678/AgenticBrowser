# Autonomous Agentic Web Browser (Nexus Browser)
> **Vishwakarma Institute of Technology | Department of Computer Engineering**  
> **Academic Year 2026-27 | Semester III | Group No: SEDA-A Group No. 11**  
> **Project Area:** Artificial Intelligence, Systems Engineering, Web Technologies

---

## 🌟 Overview
**Nexus Browser** is an autonomous agentic desktop web browser built on an **Electron** shell with a full **PERN (PostgreSQL, Express.js, React, Node.js)** architecture. 

It provides a Chrome-grade browsing experience with tab management, incognito mode, multi-engine search, profile management, and cache control, while laying the architectural foundation for an autonomous AI co-pilot powered by **Chrome DevTools Protocol (CDP)** and **Google Gemini 2.0 Flash**.

---

## 🏗️ Architecture & Technology Stack

| Layer | Technology | Description |
|---|---|---|
| **Desktop Shell** | Electron (v35) | Native desktop shell, frameless window, session partitioning, and `<webview>` security |
| **Frontend UI** | React 19 + Vite | High-performance browser chrome, customizable tab strip, omnibox, and glassmorphism styling |
| **Backend API** | Express.js (Node.js) | RESTful API for history, bookmarks, user settings, profile synchronization, and session handling |
| **Database** | PostgreSQL (Supabase) | Cloud PostgreSQL database with Row Level Security (RLS) and real-time synchronization |
| **Browser Driver** | CDP / puppeteer-core | DevTools protocol connection for dispatching real clicks and keystrokes (Phase 2) |
| **AI Engine** | Google Gemini 2.0 Flash | Multimodal vision and reasoning for the autonomous ReAct loop (Phase 2) |

---

## 🚀 Key Features Implemented

1. **Dynamic Shortcuts**:
   - Customizable shortcut tiles on the New Tab page.
   - Real-time Add, Edit, and Delete with custom titles, URLs, and preset badge colors.
   - Synchronized per active profile in the database and local resilient store.

2. **Dynamic Bookmarks**:
   - Interactive Bookmarks Bar with quick `+` Add Bookmark and right-click context menu (Open in new tab, Edit, Delete).
   - Full-featured Bookmarks Manager modal with search, inline edit, delete, and JSON Import/Export capabilities.
   - Address bar instant star bookmarking and profile-isolated synchronization.

3. **Dark & Light Mode (Instant 1-Click Toggle)**:
   - 1-Click Sun ☀️ / Moon 🌙 toggle button conveniently accessible directly on the Navigation Bar.
   - High-contrast, meticulously crafted CSS design system supporting **Dark Slate**, **Clean Daylight (Light Mode)**, **Cyberpunk Neon**, and **Incognito Stealth**.
   - Smooth CSS transitions across all elements, cards, and modals.

4. **Separate Browser Window in Incognito Mode**:
   - Opens an independent, isolated browser window (not just a tab) via Electron IPC and `Ctrl+Shift+N`.
   - Ephemeral in-memory partition (`partition: incognito_*`) ensuring zero disk cache, cookies, or history leakage.
   - Distinct stealth purple theme and active Incognito badge.

5. **Dynamic Profile Management**:
   - Multi-profile management allowing users to create, customize avatar colors/initials, edit/rename, and delete profiles.
   - Active profile switcher in the top navigation bar with 1-click seamless profile switching.
   - Strict data isolation per profile for history, bookmarks, shortcuts, and preferences.

6. **Enhanced Professional UI**:
   - Modern browser aesthetics inspired by Google Chrome and Arc with glassmorphism and subtle borders.
   - Omnibox with HTTPS security lock, copy URL with visual feedback, quick clear button, and autocomplete suggestions.
   - Clean New Tab Page with live time and date, multi-engine search, and shortcut grid.
   - Desktop window controls (minimize, maximize, close) with smooth transitions.

7. **25% Split-Screen AI Side Panel**:
   - Dedicated side panel layout matching the autonomous agentic architecture.
   - Observes active tab URL, title, open tabs, media state, and indexed interactive DOM elements.
   - Visual status badges for the multi-step ReAct loop: **Observe → Reason → Act → Verify**.
   - Autonomously executes full-browser workflows across any site: navigation, web search, clicking, typing/form submission, scrolling, tab management, media playback, and structured web scraping (JSON, CSV, Markdown) with human-in-the-loop pauses for logins, OTPs, payments, and CAPTCHAs.

8. **Multi-Tenant User Account & Email OTP Authentication**:
   - Isolated multi-tenant account architecture ensuring complete privacy between shared/hosted browser users.
   - Minimal registration details (Email & Password only).
   - Two-step Email OTP verification for sign-up and passwordless login.
   - Forgot password recovery via one-time 6-digit email verification.
   - Automated login security alert emails dispatched on every successful sign-in.
   - Form inputs with active profile color-matching and high-polish loading animations.

---

## 📂 Project Structure

```
AI-Browser/
├── .env.example              # Environment variables template
├── .env                      # Local configuration
├── .gitignore                # Git ignore rules
├── package.json              # Root orchestration scripts
├── electron/
│   ├── main.js               # Electron main process (IPC, window, webview security, cache)
│   └── preload.js            # Secure contextBridge API for the renderer
├── backend/                  # Express.js REST API Server
│   ├── package.json
│   └── src/
│       ├── server.js         # Express app entry point
│       ├── config/
│       │   └── supabase.js   # Supabase client and Postgres connection
│       ├── services/
│       │   └── store.js      # Unified data store with offline/dev resilience
│       └── routes/
│           ├── auth.js       # Supabase Auth endpoints
│           ├── history.js    # History CRUD endpoints
│           ├── bookmarks.js  # Bookmarks CRUD endpoints
│           ├── settings.js   # Browser settings endpoints
│           └── profiles.js   # Profile management endpoints
├── frontend/                 # React + Vite Browser Chrome UI
│   ├── index.html
│   ├── vite.config.js
│   ├── package.json
│   └── src/
│       ├── index.css         # Modern design system & themes
│       ├── main.jsx          # React DOM entry
│       ├── App.jsx           # Root layout assembler
│       ├── context/
│       │   └── BrowserContext.jsx  # Global browser state manager
│       ├── services/
│       │   └── api.js        # Backend API service
│       └── components/
│           ├── TabBar.jsx           # Chrome tab strip & desktop window buttons
│           ├── NavigationBar.jsx    # Back/Forward, Omnibox, Star, AI button
│           ├── BookmarksBar.jsx     # Quick bookmarks bar
│           ├── WebviewContainer.jsx # Chromium webview rendering & partitions
│           ├── NewTabPage.jsx       # Custom home page with shortcuts & clock
│           ├── SettingsModal.jsx    # Chrome-style settings modal
│           ├── HistoryModal.jsx     # History manager modal
│           ├── BookmarksModal.jsx   # Bookmarks manager modal
│           ├── ProfileModal.jsx     # Profile switcher & account modal
│           ├── AuthModal.jsx        # Supabase login & registration
│           └── SidePanel.jsx        # 25% AI Co-Pilot sidebar
└── supabase/
    └── schema.sql            # Supabase PostgreSQL database tables & RLS policies
```

---

## 🛠️ Setup & Installation Instructions

### 1. Prerequisites
- **Node.js** (v18 or higher; v26 supported)
- **npm** (v9 or higher)
- Free account on [Supabase](https://supabase.com) (for PostgreSQL database)

### 2. Install All Dependencies
Run from the root directory:
```bash
npm run install:all
```
*(Or install in each directory: `npm install`, `cd backend && npm install`, `cd ../frontend && npm install`)*

### 3. Setup Supabase Database
1. Go to your Supabase project dashboard.
2. Open the **SQL Editor**.
3. Copy the contents of [`supabase/schema.sql`](./supabase/schema.sql) and click **Run**.
4. Copy your project **URL** and **Anon Key** from `Settings` -> `API`.
5. Update your `.env` file:
```env
SUPABASE_URL=https://your-project-id.supabase.co
SUPABASE_ANON_KEY=your-supabase-anon-key
DATABASE_URL=postgresql://postgres:your-db-password@db.your-project-id.supabase.co:5432/postgres
```
*(Note: If you run without Supabase credentials, the browser automatically operates with an in-memory resilient data store so all features work immediately out-of-the-box!)*

---

## 🖥️ Running the Application

### Recommended: Start Everything in Development Mode (Backend + Frontend + Electron)
In the root directory, run:
```bash
npm run dev
```
This automatically runs `concurrently`:
1. Express Backend on `http://localhost:5000`
2. Vite Frontend on `http://127.0.0.1:5173`
3. Electron Desktop App once the frontend server is ready.

### Production / Standalone Mode
To run the pre-built desktop application directly:
```bash
npm start
```
*(Or `npm run build && electron .`)*

### Individual Commands
- **Backend API only**: `npm run dev:backend`
- **Frontend Web UI only**: `npm run dev:frontend`
- **Electron Shell only**: `npm run dev:electron`
- **Build Frontend**: `npm run build`

---

## 👥 Project Team
- **Thadge Sushant Balkrushna** (SEDA-A / Roll No. 32 / GR No. 1262070138)
- **Urade Sandesh Damodhar** (SEDA-A / Roll No. 35 / GR No. 1262070162)
- **Kalburgi Archana Baburao** (SEDA-A / Roll No. 30 / GR No. 1262070135)
- **Patil Mahi Dipak** (SEDA-A / Roll No. 33 / GR No. 1262070150)
- **Internal Guide**: Prof. Anand Magar
