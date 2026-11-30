// General-purpose browser observation, interaction, media, and scraping helpers for Electron <webview>

export function isAbortedNavigation(error) {
  return error?.errno === -3 ||
    error?.code === 'ERR_ABORTED' ||
    /ERR_ABORTED|\(-3\)/.test(error?.message || '');
}

export function waitForWebviewDomReady(webview, timeoutMs = 20000) {
  if (!webview) return Promise.reject(new Error('No active webview available.'));
  if (webview.dataset.agentDomReady === 'true') return Promise.resolve();

  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (error) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      webview.removeEventListener('dom-ready', handleDomReady);
      webview.removeEventListener('did-fail-load', handleFailLoad);
      if (error) reject(error);
      else resolve();
    };
    const handleDomReady = () => {
      webview.dataset.agentDomReady = 'true';
      finish();
    };
    const handleFailLoad = (event) => {
      if (event.isMainFrame === false || event.errorCode === -3) return;
      finish(new Error(event.errorDescription || 'The page failed before its document was ready.'));
    };
    const timeoutId = window.setTimeout(
      () => finish(new Error('The active page did not become ready in time.')),
      timeoutMs
    );

    webview.addEventListener('dom-ready', handleDomReady);
    webview.addEventListener('did-fail-load', handleFailLoad);
    if (webview.dataset.agentDomReady === 'true') finish();
  });
}

export async function waitForWebviewRef(webviewRefs, tabId, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const webview = webviewRefs.current[tabId];
    if (webview) return webview;
    await new Promise(resolve => window.setTimeout(resolve, 50));
  }
  throw new Error('The browser tab view did not finish initializing.');
}

export async function loadWebviewUrlAndWait(webview, url) {
  webview.dataset.agentDomReady = 'false';
  const domReady = waitForWebviewDomReady(webview);
  const navigation = webview.loadURL(url).catch(error => {
    if (!isAbortedNavigation(error)) throw error;
  });
  await Promise.all([navigation, domReady]);
  // Give SPA hydration a short settle window
  await new Promise(resolve => window.setTimeout(resolve, 350));
}

export async function settleAfterInteraction(webview, maxWaitMs = 4500) {
  await new Promise(resolve => window.setTimeout(resolve, 350));
  if (!webview) return;
  if (webview.dataset.agentDomReady !== 'true') {
    await waitForWebviewDomReady(webview, maxWaitMs).catch(() => {});
    await new Promise(resolve => window.setTimeout(resolve, 300));
  }
}

export async function observeWebview(webview) {
  if (!webview || typeof webview.executeJavaScript !== 'function') {
    return null;
  }

  return webview.executeJavaScript(`(() => {
    const isVisible = (el) => {
      if (!el) return false;
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false;
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    };

    const normalize = (value, max = 140) => String(value || '').replace(/\\s+/g, ' ').trim().slice(0, max);

    document.querySelectorAll('[data-nexus-agent-id]').forEach(el => el.removeAttribute('data-nexus-agent-id'));

    const candidates = Array.from(document.querySelectorAll(
      'a[href], button, input, textarea, select, [role="button"], [role="link"], [contenteditable="true"], video'
    ));

    const interactiveElements = [];
    let idx = 0;
    for (const el of candidates) {
      if (!isVisible(el)) continue;
      if (interactiveElements.length >= 60) break;

      const rect = el.getBoundingClientRect();
      const inViewport = rect.bottom >= -150 && rect.top <= window.innerHeight + 400;
      if (!inViewport && interactiveElements.length >= 25) continue;

      const tag = el.tagName.toLowerCase();
      const type = el.getAttribute('type') || '';
      const role = el.getAttribute('role') || '';
      const text = normalize(el.innerText || el.textContent || el.value || '');
      const placeholder = normalize(el.getAttribute('placeholder') || '');
      const ariaLabel = normalize(el.getAttribute('aria-label') || el.getAttribute('title') || '');
      const name = normalize(el.getAttribute('name') || el.id || '', 60);
      const href = tag === 'a' ? normalize(el.href, 180) : '';

      if (!text && !placeholder && !ariaLabel && !name && tag !== 'input' && tag !== 'textarea' && tag !== 'video') {
        continue;
      }

      el.setAttribute('data-nexus-agent-id', String(idx));
      interactiveElements.push({
        index: idx,
        tag,
        ...(type ? { type } : {}),
        ...(role ? { role } : {}),
        ...(text ? { text } : {}),
        ...(placeholder ? { placeholder } : {}),
        ...(ariaLabel ? { ariaLabel } : {}),
        ...(name ? { name } : {}),
        ...(href ? { href } : {})
      });
      idx += 1;
    }

    const headings = Array.from(document.querySelectorAll('h1, h2, h3'))
      .filter(isVisible)
      .slice(0, 15)
      .map(h => ({ level: h.tagName.toLowerCase(), text: normalize(h.innerText, 120) }))
      .filter(h => h.text);

    const bodyClone = document.body ? document.body.cloneNode(true) : null;
    if (bodyClone) {
      bodyClone.querySelectorAll('script, style, noscript, svg').forEach(node => node.remove());
    }
    const textExcerpt = normalize(bodyClone ? bodyClone.innerText : '', 2800);

    const metaDesc = document.querySelector('meta[name="description"], meta[property="og:description"]')?.getAttribute('content') || '';

    const media = Array.from(document.querySelectorAll('video, audio')).slice(0, 5).map(m => ({
      tag: m.tagName.toLowerCase(),
      paused: m.paused,
      ended: m.ended,
      readyState: m.readyState,
      currentTime: Math.round(m.currentTime || 0),
      duration: Number.isFinite(m.duration) ? Math.round(m.duration) : null
    }));

    return {
      url: location.href,
      title: document.title,
      description: normalize(metaDesc, 300),
      headings,
      tablesCount: document.querySelectorAll('table').length,
      linksCount: document.querySelectorAll('a[href]').length,
      media,
      interactiveElements,
      textExcerpt
    };
  })()`, true);
}

export async function clickInWebview(webview, { elementIndex, selector, textMatch }) {
  const result = await webview.executeJavaScript(`(() => {
    const idx = ${Number.isInteger(elementIndex) ? elementIndex : 'null'};
    const selector = ${JSON.stringify(selector || '')};
    const textMatch = ${JSON.stringify((textMatch || '').toLowerCase())};

    let target = null;
    if (idx !== null) {
      target = document.querySelector('[data-nexus-agent-id="' + idx + '"]');
    }
    if (!target && selector) {
      try {
        target = document.querySelector(selector);
      } catch {
        return { ok: false, error: 'Invalid CSS selector.' };
      }
    }
    if (!target && textMatch) {
      const els = Array.from(document.querySelectorAll('a, button, [role="button"], [role="link"], input[type="submit"]'));
      target = els.find(el => (el.innerText || el.value || el.getAttribute('aria-label') || '').toLowerCase().includes(textMatch));
    }

    if (!target) {
      return { ok: false, error: 'Target element was not found on the page.' };
    }

    target.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
    if (typeof target.focus === 'function') target.focus();
    const label = (target.innerText || target.getAttribute('aria-label') || target.getAttribute('placeholder') || target.tagName).trim().slice(0, 100);
    const href = target.tagName.toLowerCase() === 'a' ? target.href : '';

    target.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, cancelable: true }));
    target.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    target.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
    target.click();

    return { ok: true, label, href };
  })()`, true);

  if (!result?.ok) {
    throw new Error(result?.error || 'Failed to click element.');
  }
  await settleAfterInteraction(webview);
  return result;
}

export async function typeInWebview(webview, { elementIndex, selector, text, submit, clear }) {
  const result = await webview.executeJavaScript(`(() => {
    const idx = ${Number.isInteger(elementIndex) ? elementIndex : 'null'};
    const selector = ${JSON.stringify(selector || '')};
    const text = ${JSON.stringify(text || '')};
    const shouldClear = ${Boolean(clear)};
    const shouldSubmit = ${Boolean(submit)};

    let target = null;
    if (idx !== null) {
      target = document.querySelector('[data-nexus-agent-id="' + idx + '"]');
    }
    if (!target && selector) {
      try {
        target = document.querySelector(selector);
      } catch {
        return { ok: false, error: 'Invalid CSS selector.' };
      }
    }
    if (!target) {
      target = document.querySelector('input[type="search"], input[name="search_query"], input[name="q"], input[type="text"], textarea');
    }
    if (!target) {
      return { ok: false, error: 'Input element was not found on the page.' };
    }

    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    target.focus();

    if (target.isContentEditable) {
      target.textContent = shouldClear ? text : (target.textContent || '') + text;
      target.dispatchEvent(new InputEvent('input', { bubbles: true, data: text }));
    } else {
      const nextVal = shouldClear ? text : String(target.value || '') + text;
      const proto = target.tagName === 'TEXTAREA'
        ? window.HTMLTextAreaElement.prototype
        : window.HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
      if (setter) setter.call(target, nextVal);
      else target.value = nextVal;

      target.dispatchEvent(new Event('input', { bubbles: true }));
      target.dispatchEvent(new Event('change', { bubbles: true }));
    }

    if (shouldSubmit) {
      target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }));
      target.dispatchEvent(new KeyboardEvent('keypress', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }));
      target.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
      if (target.form && typeof target.form.requestSubmit === 'function') {
        target.form.requestSubmit();
      } else if (target.form && typeof target.form.submit === 'function') {
        target.form.submit();
      }
    }

    return { ok: true, tag: target.tagName.toLowerCase(), submitted: shouldSubmit };
  })()`, true);

  if (!result?.ok) {
    throw new Error(result?.error || 'Failed to type into element.');
  }
  await settleAfterInteraction(webview);
  return result;
}

export async function scrollWebview(webview, { direction = 'down', amount = 650 }) {
  return webview.executeJavaScript(`(() => {
    const dir = ${JSON.stringify(direction)};
    const amt = ${Number(amount) || 650};
    if (dir === 'top') window.scrollTo({ top: 0, behavior: 'smooth' });
    else if (dir === 'bottom') window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' });
    else if (dir === 'up') window.scrollBy({ top: -amt, behavior: 'smooth' });
    else window.scrollBy({ top: amt, behavior: 'smooth' });
    return {
      scrollY: Math.round(window.scrollY),
      scrollHeight: Math.round(document.documentElement.scrollHeight)
    };
  })()`, true);
}

export async function playMediaInWebview(webview, { selector = '' } = {}) {
  const result = await webview.executeJavaScript(`(async () => {
    const selector = ${JSON.stringify(selector || '')};
    let media = null;
    if (selector) {
      try { media = document.querySelector(selector); } catch {}
    }
    if (!media) {
      for (let attempt = 0; attempt < 15; attempt += 1) {
        media = document.querySelector('video.html5-main-video, video, audio');
        if (media) break;
        await new Promise(resolve => setTimeout(resolve, 350));
      }
    }

    if (!media) {
      const fallbackPlay = document.querySelector('.ytp-play-button, button[aria-label*="Play" i], [data-testid*="play" i]');
      if (fallbackPlay) {
        fallbackPlay.click();
        return { playing: true, note: 'Clicked page play control.', title: document.title };
      }
      return { playing: false, reason: 'No video or audio player was found on the page.' };
    }

    media.muted = false;
    media.volume = 1;
    const ytPlayer = document.querySelector('#movie_player');
    if (media.paused && typeof ytPlayer?.playVideo === 'function') {
      ytPlayer.playVideo();
    }
    if (media.paused) {
      const playBtn = document.querySelector('.ytp-large-play-button, button.ytp-play-button, button[aria-label*="Play" i]');
      if (playBtn) playBtn.click();
    }
    if (media.paused && typeof media.play === 'function') {
      try { await media.play(); } catch {}
    }

    const started = await new Promise(resolve => {
      if (!media.paused && media.readyState >= 2) return resolve(true);
      const timer = setTimeout(() => resolve(!media.paused), 5000);
      media.addEventListener('playing', () => {
        clearTimeout(timer);
        resolve(true);
      }, { once: true });
    });

    return {
      playing: started,
      paused: media.paused,
      readyState: media.readyState,
      title: document.title,
      reason: started ? '' : 'Media player was found, but playback did not start automatically.'
    };
  })()`, true);

  if (!result?.playing) {
    throw new Error(result?.reason || 'Media playback could not be verified.');
  }
  return result;
}

function escapeCsvCell(value) {
  const text = String(value ?? '');
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function formatScrapeCsv(data, mode) {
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
  } else if (mode === 'text') {
    headers = ['source', 'title', 'text'];
    rows = [[data.summary?.source || '', data.summary?.title || '', data.text || '']];
  } else {
    headers = ['source', 'title', 'description'];
    rows = [[data.summary?.source || '', data.summary?.title || '', data.summary?.description || '']];
  }

  return [headers, ...rows].map(row => row.map(escapeCsvCell).join(',')).join('\n');
}

function formatScrapeMarkdown(data) {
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
  if (data.text) {
    lines.push('## Text');
    lines.push(data.text);
    lines.push('');
  }
  return lines.join('\n').trim();
}

export async function scrapeWebview(webview, { mode = 'all', format = 'json', selector = '' } = {}) {
  const raw = await webview.executeJavaScript(`(() => {
    const mode = ${JSON.stringify(mode)};
    const selector = ${JSON.stringify(selector || '')};
    const normalize = (value) => String(value || '').replace(/\\s+/g, ' ').trim();

    let root = document.body || document.documentElement;
    if (selector) {
      try {
        const scoped = document.querySelector(selector);
        if (scoped) root = scoped;
      } catch {}
    }

    const result = {};
    if (mode === 'all' || mode === 'summary') {
      const desc = document.querySelector('meta[name="description"], meta[property="og:description"]')?.getAttribute('content') || '';
      result.summary = {
        source: location.href,
        title: document.title,
        description: normalize(desc)
      };
    }

    if (mode === 'all' || mode === 'headings') {
      result.headings = Array.from(root.querySelectorAll('h1, h2, h3, h4, h5, h6'))
        .map(h => ({ level: h.tagName.toLowerCase(), text: normalize(h.innerText) }))
        .filter(h => h.text)
        .slice(0, 100);
    }

    if (mode === 'all' || mode === 'tables') {
      const tables = [];
      for (const table of Array.from(root.querySelectorAll('table')).slice(0, 10)) {
        const rows = [];
        for (const tr of Array.from(table.querySelectorAll('tr'))) {
          const cells = Array.from(tr.querySelectorAll('th, td')).map(cell => normalize(cell.innerText));
          if (cells.length) {
            rows.push({ hasHeader: Boolean(tr.querySelector('th')), cells });
          }
        }
        if (!rows.length) continue;
        const headers = rows[0].hasHeader
          ? rows[0].cells
          : rows[0].cells.map((_, i) => 'col_' + (i + 1));
        const bodyRows = rows[0].hasHeader ? rows.slice(1) : rows;
        tables.push({
          headers,
          rows: bodyRows.slice(0, 200).map(r =>
            Object.fromEntries(headers.map((h, i) => [h || 'col_' + (i + 1), r.cells[i] ?? '']))
          )
        });
      }
      result.tables = tables;
    }

    if (mode === 'all' || mode === 'links') {
      const seen = new Set();
      const links = [];
      for (const a of Array.from(root.querySelectorAll('a[href]'))) {
        const href = a.href;
        if (!href || href.startsWith('javascript:') || href === location.href + '#') continue;
        const text = normalize(a.innerText || a.getAttribute('aria-label') || '');
        const key = href + '\\0' + text;
        if (seen.has(key)) continue;
        seen.add(key);
        links.push({ text, url: href });
        if (links.length >= 150) break;
      }
      result.links = links;
    }

    if (mode === 'text') {
      const clone = root.cloneNode(true);
      clone.querySelectorAll('script, style, noscript').forEach(n => n.remove());
      result.summary = result.summary || { source: location.href, title: document.title, description: '' };
      result.text = normalize(clone.innerText).slice(0, 12000);
    }

    return result;
  })()`, true);

  const formatted = format === 'csv'
    ? formatScrapeCsv(raw, mode)
    : format === 'markdown'
      ? formatScrapeMarkdown(raw)
      : JSON.stringify(raw, null, 2);

  return { raw, formatted, format, mode };
}
