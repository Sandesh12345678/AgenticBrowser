---
name: web-scraping
description: >-
  Use this skill when the user asks to scrape, extract, parse, or export
  structured data from websites or HTML pages into JSON, CSV, or Markdown.
---

# Web Scraping & Structured Data Extraction

Use the extraction method that matches the target page. This repository does not bundle Playwright, Puppeteer, Selenium, or BeautifulSoup, so choose between the built-in `browser` subagent and the zero-dependency Node.js extractor included in this skill.

## Method Selection

1. **Dynamic, JS-Rendered, or Authenticated Sites (Default for live sites)**:
   - Delegate to the `browser` subagent (`invoke_subagent` with `TypeName: "browser"`).
   - Instruct it to navigate to the URL, wait for dynamic content (scroll/paginate if requested), extract the exact structured fields (e.g., title, price, link, table rows, ratings), and return clean JSON.
   - Normalize and format the returned data into **JSON**, **CSV**, or **Markdown** (and save to a file if the user requested one).
2. **Static HTML Files or Direct HTML/JSON Endpoints**:
   - Use the bundled Node.js helper script [scrape.mjs](./scripts/scrape.mjs) (requires Node 18+, zero external packages).
   - Note: Live URL fetching via shell requires network access (`BypassSandbox: true` if sandbox blocks outbound requests); local HTML files run directly inside the sandbox.

## Using `scrape.mjs`

```powershell
node .agents/skills/web-scraping/scripts/scrape.mjs --input "<url-or-html-path>" --mode all --format json
```

### Options
- `--input <path|url>` (required): Local HTML file path or `http(s)://` URL.
- `--base-url <url>`: Optional base URL for resolving relative links when scraping a local HTML file.
- `--mode <all|summary|tables|links|headings>`: What to extract (default: `all`).
- `--format <json|csv|markdown>`: Output format (default: `json`).
- `--out <path>`: Write output directly to a file instead of stdout only.

## Output & Verification Checklist

1. Ensure extracted fields are deduplicated, whitespace-normalized, and free of raw HTML tags/scripts.
2. Validate output format:
   - **JSON**: Valid UTF-8 JSON object/array.
   - **CSV**: Header row + RFC-4180 escaped cells.
   - **Markdown**: Clean tables (`| col |`) or structured bullet lists with source URLs.
3. If the target site blocks access with a CAPTCHA, login wall, or anti-bot gate, stop and report the block to the user rather than attempting to bypass it.
