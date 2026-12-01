#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';

const NAMED_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' '
};

function decodeEntities(text) {
  return text.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, entity) => {
    if (entity[0] === '#') {
      const isHex = entity[1]?.toLowerCase() === 'x';
      const code = Number.parseInt(entity.slice(isHex ? 2 : 1), isHex ? 16 : 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    return NAMED_ENTITIES[entity.toLowerCase()] ?? match;
  });
}

function cleanText(html) {
  return decodeEntities(html.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function stripNoise(html) {
  return html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|svg)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ');
}

function parseAttributes(tagSource) {
  const attrs = {};
  const attrRegex = /([a-zA-Z0-9:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  for (const match of tagSource.matchAll(attrRegex)) {
    attrs[match[1].toLowerCase()] = decodeEntities(match[2] ?? match[3] ?? match[4] ?? '');
  }
  return attrs;
}

function extractSummary(html, sourceUrl) {
  const titleMatch = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  let description = '';
  for (const match of html.matchAll(/<meta\b([^>]*)>/gi)) {
    const attrs = parseAttributes(match[1]);
    if (attrs.name?.toLowerCase() === 'description' || attrs.property?.toLowerCase() === 'og:description') {
      description = attrs.content?.trim() || '';
      if (description) break;
    }
  }
  return {
    source: sourceUrl,
    title: titleMatch ? cleanText(titleMatch[1]) : '',
    description
  };
}

function extractHeadings(html) {
  const headings = [];
  for (const match of html.matchAll(/<(h[1-6])\b[^>]*>([\s\S]*?)<\/\1>/gi)) {
    const text = cleanText(match[2]);
    if (text) headings.push({ level: match[1].toLowerCase(), text });
  }
  return headings;
}

function extractLinks(html, baseUrl) {
  const seen = new Set();
  const links = [];
  for (const match of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const attrs = parseAttributes(match[1]);
    const rawHref = attrs.href?.trim();
    if (!rawHref || rawHref.startsWith('#') || /^javascript:/i.test(rawHref)) continue;

    let resolved = rawHref;
    if (baseUrl) {
      try {
        resolved = new URL(rawHref, baseUrl).href;
      } catch {
        resolved = rawHref;
      }
    }
    const text = cleanText(match[2]);
    const key = `${resolved}\0${text}`;
    if (seen.has(key)) continue;
    seen.add(key);
    links.push({ text, url: resolved });
  }
  return links;
}

function extractTables(html) {
  const tables = [];
  for (const tableMatch of html.matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/gi)) {
    const rows = [];
    for (const rowMatch of tableMatch[1].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
      const cells = [];
      let hasHeaderCell = false;
      for (const cellMatch of rowMatch[1].matchAll(/<(t[hd])\b[^>]*>([\s\S]*?)<\/\1>/gi)) {
        if (cellMatch[1].toLowerCase() === 'th') hasHeaderCell = true;
        cells.push(cleanText(cellMatch[2]));
      }
      if (cells.length) rows.push({ hasHeaderCell, cells });
    }
    if (!rows.length) continue;
    const headers = rows[0].hasHeaderCell
      ? rows[0].cells
      : rows[0].cells.map((_, index) => `col_${index + 1}`);
    const dataRows = rows[0].hasHeaderCell ? rows.slice(1) : rows;
    const records = dataRows.map(row =>
      Object.fromEntries(headers.map((header, idx) => [header || `col_${idx + 1}`, row.cells[idx] ?? '']))
    );
    tables.push({ headers, rows: records });
  }
  return tables;
}

function escapeCsvCell(value) {
  const text = String(value ?? '');
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function toCsv(data, mode) {
  let headers = [];
  let rows = [];

  if (mode === 'tables' || (mode === 'all' && data.tables?.length)) {
    const table = data.tables[0];
    headers = table.headers;
    rows = table.rows.map(row => headers.map(h => row[h] ?? ''));
  } else if (mode === 'links' || (mode === 'all' && data.links?.length)) {
    headers = ['text', 'url'];
    rows = data.links.map(link => [link.text, link.url]);
  } else if (mode === 'headings' || (mode === 'all' && data.headings?.length)) {
    headers = ['level', 'text'];
    rows = data.headings.map(h => [h.level, h.text]);
  } else if (data.summary) {
    headers = ['source', 'title', 'description'];
    rows = [[data.summary.source, data.summary.title, data.summary.description]];
  }

  return [headers, ...rows].map(row => row.map(escapeCsvCell).join(',')).join('\n');
}

function toMarkdown(data) {
  const lines = [];
  if (data.summary) {
    lines.push(`# ${data.summary.title || 'Scraped Page'}`);
    lines.push(`- **Source**: ${data.summary.source}`);
    if (data.summary.description) lines.push(`- **Description**: ${data.summary.description}`);
    lines.push('');
  }
  if (data.headings?.length) {
    lines.push('## Headings');
    for (const h of data.headings) lines.push(`- **${h.level.toUpperCase()}**: ${h.text}`);
    lines.push('');
  }
  if (data.tables?.length) {
    data.tables.forEach((table, idx) => {
      lines.push(`## Table ${idx + 1}`);
      lines.push(`| ${table.headers.map(h => h.replace(/\|/g, '\\|')).join(' | ')} |`);
      lines.push(`| ${table.headers.map(() => '---').join(' | ')} |`);
      for (const row of table.rows) {
        lines.push(`| ${table.headers.map(h => String(row[h] ?? '').replace(/\|/g, '\\|')).join(' | ')} |`);
      }
      lines.push('');
    });
  }
  if (data.links?.length) {
    lines.push('## Links');
    for (const link of data.links) {
      lines.push(`- [${link.text || link.url}](${link.url})`);
    }
    lines.push('');
  }
  return lines.join('\n').trim() + '\n';
}

function parseArgs(argv) {
  const options = { mode: 'all', format: 'json' };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--input') options.input = argv[++i];
    else if (arg === '--base-url') options.baseUrl = argv[++i];
    else if (arg === '--mode') options.mode = argv[++i];
    else if (arg === '--format') options.format = argv[++i];
    else if (arg === '--out') options.out = argv[++i];
    else if (arg === '--help' || arg === '-h') options.help = true;
  }
  return options;
}

async function loadInput(input) {
  if (/^https?:\/\//i.test(input)) {
    const response = await fetch(input, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; AgenticBrowserScraper/1.0)' },
      signal: AbortSignal.timeout(20000)
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} while fetching ${input}`);
    }
    return { html: await response.text(), resolvedSource: response.url || input, defaultBaseUrl: response.url || input };
  }
  const fullPath = path.resolve(input);
  return { html: await fs.readFile(fullPath, 'utf8'), resolvedSource: fullPath, defaultBaseUrl: null };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help || !options.input) {
    console.error('Usage: node scrape.mjs --input <url-or-file> [--base-url <url>] [--mode all|summary|tables|links|headings] [--format json|csv|markdown] [--out <file>]');
    process.exit(options.help ? 0 : 1);
  }

  const validModes = new Set(['all', 'summary', 'tables', 'links', 'headings']);
  const validFormats = new Set(['json', 'csv', 'markdown']);
  if (!validModes.has(options.mode)) throw new Error(`Unsupported mode: ${options.mode}`);
  if (!validFormats.has(options.format)) throw new Error(`Unsupported format: ${options.format}`);

  const { html, resolvedSource, defaultBaseUrl } = await loadInput(options.input);
  const cleaned = stripNoise(html);
  const baseUrl = options.baseUrl || defaultBaseUrl;

  const result = {};
  if (options.mode === 'all' || options.mode === 'summary') result.summary = extractSummary(cleaned, resolvedSource);
  if (options.mode === 'all' || options.mode === 'headings') result.headings = extractHeadings(cleaned);
  if (options.mode === 'all' || options.mode === 'tables') result.tables = extractTables(cleaned);
  if (options.mode === 'all' || options.mode === 'links') result.links = extractLinks(cleaned, baseUrl);

  const formatted = options.format === 'json'
    ? JSON.stringify(result, null, 2) + '\n'
    : options.format === 'csv'
      ? toCsv(result, options.mode) + '\n'
      : toMarkdown(result);

  if (options.out) {
    const outPath = path.resolve(options.out);
    await fs.mkdir(path.dirname(outPath), { recursive: true });
    await fs.writeFile(outPath, formatted, 'utf8');
    console.log(`Saved ${options.format} output to ${outPath}`);
  } else {
    process.stdout.write(formatted);
  }
}

main().catch(error => {
  console.error(`[scrape.mjs] ${error.message}`);
  process.exit(1);
});
