---
name: browser-and-search
description: >-
  Use this skill when the user asks to search the web and summarize results, or
  automate live browser actions such as opening websites, searching YouTube and
  playing a video or song, clicking UI elements, filling forms, or inspecting
  rendered web pages.
---

# Browser Automation & Web Search

Follow this runbook to execute web searches and live browser workflows end-to-end without unnecessary back-and-forth.

## 1. Web Search & Summarization

Use `search_web` directly when the user asks to look up information, compare options, check docs, or summarize search results.

1. Run one or more focused `search_web` queries (add `domain` when targeting a specific site).
2. Synthesize the retrieved findings into a clear, concise summary with clickable source URLs.
3. Only state facts directly observed in the search results.

## 2. Live Browser Automation (`browser` subagent)

Delegate interactive, visual, authenticated, or JS-rendered browser tasks immediately to the `browser` subagent via `invoke_subagent` (`TypeName: "browser"`). Do not probe or curl the page with shell commands first.

### Standard Procedure
1. **Launch `browser` subagent** with a specific `Role` (e.g., `YouTube Media Navigator`) and a clear completion condition:
   - Target URL or starting site.
   - Exact sequence of actions (search query, button/result to click, form fields to fill).
   - What must be verified before reporting done (e.g., video player active and playing, target URL loaded, expected UI element visible).
2. **Wait reactively**: Stop calling tools after invoking the subagent so the system wakes you when it completes or pauses.
3. **Handle pauses cleanly**:
   - If the subagent pauses for login, CAPTCHA, or an unspecified user choice (e.g., product size/variant), ask the user and resume the **same** subagent using `send_message` with its `conversationId`.
   - Never ask the subagent to bypass CAPTCHAs or origin blocks.
   - Leave completed/idle browser subagents alone unless continuing the same flow.

### Example: YouTube Search & Play (e.g., "Doraemon song")
Invoke `browser` with:
- Navigate to `https://www.youtube.com`.
- Search for `"Doraemon song"` in the YouTube search bar and submit.
- Open the top relevant non-ad video result.
- Confirm the video watch page (`/watch?v=...`) loads and playback starts (clicking Play / unmuting if paused or muted).
- Return the video title, channel, URL, and confirmed playback state.

## 3. Local Nexus Browser App Note

If the user specifically asks to test or run the **Nexus Browser** Electron app itself:
- Start the app outside the sandbox (`BypassSandbox: true` if binding ports/opening UI for the user) or follow `package.json` scripts (`npm run dev` / `npm start`).
- Remember the in-app `SidePanel` (`backend/src/routes/agent.js`, `frontend/src/components/SidePanel.jsx`, `frontend/src/services/browserAgent.js`) now implements the full autonomous browser agent (`navigate`, `search_web`, `click`, `type`, `scroll`, `wait`, `tab`, `scrape`, `play_media`, `ask_user`, `done`).
