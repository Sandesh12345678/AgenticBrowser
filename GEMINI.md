# Workspace Agent Rules (Nexus Browser / AgenticBrowser)

## Project Context
- **Repository**: Nexus Browser (`ai-browser`), an Electron v35 + React 19 + Vite + Express + Supabase desktop browser.
- **Key Commands**:
  - `npm run dev`: Cleans ports `5000`/`5173` and starts backend, frontend, and Electron.
  - `npm run build`: Builds the React frontend (`frontend/dist/`).
  - `npm --prefix backend test`: Runs backend Node tests (`node --test`).
- **In-App AI Co-Pilot**: `backend/src/routes/agent.js`, `frontend/src/components/SidePanel.jsx`, `frontend/src/services/browserAgent.js`, and `frontend/src/context/BrowserContext.jsx` implement a multi-step autonomous browser agent (`navigate`, `search_web`, `click`, `type`, `scroll`, `wait`, `tab`, `scrape`, `play_media`, `ask_user`, `done`) across any website.

## Autonomous Execution Workflow
1. **Plan -> Execute -> Verify**: For any clear request, proceed directly from discovery to execution and verification without asking unnecessary confirmation questions.
2. **When to Pause**: Stop and ask the user only when:
   - Requirements are genuinely ambiguous and guessing could lead to the wrong outcome.
   - A target is gated by login, CAPTCHA/anti-bot verification, or network/permission blocks.
   - An action is destructive or sensitive (e.g., purchases, account/credential changes, irreversible form submissions, deleting user data, or pushing to remote git).
3. **Verify Before Reporting**: Always confirm results from actual tool output (test output, generated files, or browser subagent state) before concluding.

## Browser, Web Search & Scraping Routing
- **Web Search & Summarization**: Use `search_web` directly for factual queries, documentation, comparisons, and multi-source summaries with links.
- **Browser Automation**: For interactive sites, JS-rendered pages, local app UI verification, or media playback (such as opening YouTube, searching for a song/video, and playing it), immediately delegate to the `browser` subagent (`invoke_subagent` with `TypeName: "browser"`). Follow `.agents/skills/browser-and-search/SKILL.md`.
- **Web Scraping & Structured Extraction**: Follow `.agents/skills/web-scraping/SKILL.md`. Use the `browser` subagent for dynamic/JS-rendered websites or `.agents/skills/web-scraping/scripts/scrape.mjs` for static/local HTML files, and present or save results cleanly in JSON, CSV, or Markdown.

## Safety & Repository Hygiene
- Never print, commit, or expose secrets from `.env`.
- Never attempt to bypass CAPTCHAs, authentication prompts, or sandbox/access boundaries.
- Keep output files organized; store temporary scratch files in the conversation scratch directory rather than cluttering the repo root unless the user asks for a workspace file.
