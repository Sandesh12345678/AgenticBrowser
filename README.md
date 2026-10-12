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

1. **Multiple Tab Management**:
   - Open, switch, and close tabs dynamically.
   - Smooth navigation: Back, Forward, Reload, Home.
   - Live favicon resolution and animated loading spinners.
   - Tab persistence without reloading when switching tabs.

2. **Private / Incognito Browsing**:
   - Distinct purple incognito mode with isolated in-memory session partition (`partition: in-memory-incognito`).
   - Browsing history is never written to disk or PostgreSQL during incognito sessions.
   - Cookies and session caches automatically vanish upon tab close.

3. **Multi-Engine Omnibox**:
   - Intelligent URL detection vs search query parsing.
   - Dynamic search engines: **Google**, **DuckDuckGo**, **Microsoft Bing**, and **Ecosia**.
   - Live autocomplete and history suggestions dropdown.
   - SSL security state badge (`HTTPS` padlock).

4. **Browser Settings (Google Chrome Style)**:
   - Dedicated tabbed settings: Search Engine, Appearance, Privacy & Security, Cache & Storage, Profiles, and AI Co-Pilot.
   - Theme switcher: Dark Slate, Cyberpunk Neon, and Clean Daylight.
   - Toggleable Bookmarks Bar and "Do Not Track" protection.

5. **Cache & Browsing Data Management**:
   - Real-time cache size calculation via Electron IPC.
   - 1-click cache clearing using `session.defaultSession.clearCache()` and `clearStorageData()`.

6. **Browser History & Bookmarks**:
   - Searchable history modal with timestamps and visit tracking.
   - One-click deletion of individual items or full history wipe.
   - Omnibox star toggle for instant bookmarking with dedicated bookmarks bar.

7. **Profile Management & Supabase Auth**:
   - Multi-profile support (e.g., Personal, Work, College) with isolated session storage.
   - User Sign In / Sign Up dialog integrated with Supabase Authentication.

8. **25% Split-Screen AI Side Panel**:
   - Dedicated side panel layout matching Section 6 of the project proposal.
   - Observes active tab URL and title.
   - Visual status badges for the ReAct loop: **Observe → Reason → Act → Verify**.
   - Interactive prompt input and real-time action logs stream.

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

### Start Everything (Backend + Frontend + Electron)
In the root directory, run:
```bash
npm run dev
```
This runs `concurrently`:
1. Express Backend on `http://localhost:5000`
2. Vite Frontend on `http://localhost:5173`
3. Electron Desktop App once the frontend server is ready.

### Individual Commands
- **Backend API only**: `npm run dev:backend`
- **Frontend Web UI only**: `npm run dev:frontend`
- **Electron Shell only**: `npm run dev:electron`

---

## 👥 Project Team
- **Thadge Sushant Balkrushna** (SEDA-A / Roll No. 32 / GR No. 1262070138)
- **Urade Sandesh Damodhar** (SEDA-A / Roll No. 35 / GR No. 1262070162)
- **Kalburgi Archana Baburao** (SEDA-A / Roll No. 30 / GR No. 1262070135)
- **Patil Mahi Dipak** (SEDA-A / Roll No. 33 / GR No. 1262070150)
- **Internal Guide**: Prof. Anand Magar
