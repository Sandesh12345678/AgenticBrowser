// General-purpose browser observation, interaction, dialog, media, and scraping helpers
// Works uniformly across Electron <webview> elements and remote BrowserWindow/WebContents targets.

const INTERACTIVE_SELECTOR = [
  'a[href]',
  'button',
  'input',
  'textarea',
  'select',
  'summary',
  '[role="button"]',
  '[role="link"]',
  '[role="menuitem"]',
  '[role="option"]',
  '[role="tab"]',
  '[role="checkbox"]',
  '[role="radio"]',
  '[role="switch"]',
  '[contenteditable="true"]',
  'video'
].join(', ');

const DOM_HELPERS_SCRIPT = `
  const normalize = (value, max = 140) => String(value || '').replace(/\\s+/g, ' ').trim().slice(0, max);

  const installDialogBridge = () => {
    if (window.__nexusDialogBridgeInstalled) return;
    window.__nexusDialogBridgeInstalled = true;
    window.__nexusDialogHistory = window.__nexusDialogHistory || [];
    window.__nexusDialogPolicy = window.__nexusDialogPolicy || null;

    const recordDialog = (entry) => {
      window.__nexusDialogHistory.push({ ...entry, timestamp: Date.now() });
      if (window.__nexusDialogHistory.length > 10) {
        window.__nexusDialogHistory = window.__nexusDialogHistory.slice(-10);
      }
    };

    const nativeAlert = window.alert ? window.alert.bind(window) : null;
    const nativeConfirm = window.confirm ? window.confirm.bind(window) : null;
    const nativePrompt = window.prompt ? window.prompt.bind(window) : null;
    window.__nexusNativeDialogs = { alert: nativeAlert, confirm: nativeConfirm, prompt: nativePrompt };

    window.alert = (message) => {
      const msg = normalize(message, 300);
      recordDialog({ type: 'alert', message: msg, outcome: 'accepted', handled: true });
    };

    window.confirm = (message) => {
      const msg = normalize(message, 300);
      const policy = window.__nexusDialogPolicy;
      if (policy && (policy.decision === 'accept' || policy.decision === 'dismiss')) {
        window.__nexusDialogPolicy = null;
        const accepted = policy.decision === 'accept';
        recordDialog({ type: 'confirm', message: msg, outcome: accepted ? 'accepted' : 'dismissed', handled: true });
        return accepted;
      }
      recordDialog({ type: 'confirm', message: msg, outcome: 'dismissed (auto-safe)', handled: false });
      return false;
    };

    window.prompt = (message, defaultText = '') => {
      const msg = normalize(message, 300);
      const def = normalize(defaultText, 120);
      const policy = window.__nexusDialogPolicy;
      if (policy && (policy.decision === 'accept' || policy.decision === 'dismiss')) {
        window.__nexusDialogPolicy = null;
        const value = policy.decision === 'accept' ? String(policy.promptText ?? defaultText ?? '') : null;
        recordDialog({
          type: 'prompt',
          message: msg,
          defaultText: def,
          outcome: policy.decision === 'accept' ? 'accepted' : 'dismissed',
          handled: true
        });
        return value;
      }
      recordDialog({ type: 'prompt', message: msg, defaultText: def, outcome: 'dismissed (auto-safe)', handled: false });
      return null;
    };
  };

  const collectRoots = (startRoot = document, visited = new Set()) => {
    const roots = [];
    const walk = (root) => {
      if (!root || visited.has(root)) return;
      visited.add(root);
      roots.push(root);
      let allEls = [];
      try {
        allEls = root.querySelectorAll('*');
      } catch {
        return;
      }
      for (const el of allEls) {
        if (el.shadowRoot) {
          walk(el.shadowRoot);
        }
        if (el.tagName === 'IFRAME') {
          try {
            if (el.contentDocument) walk(el.contentDocument);
          } catch {}
        }
      }
    };
    walk(startRoot);
    return roots;
  };

  const querySelectorAllDeep = (selector, roots = collectRoots()) => {
    const results = [];
    const seen = new Set();
    for (const root of roots) {
      let matches = [];
      try {
        matches = root.querySelectorAll(selector);
      } catch {
        continue;
      }
      for (const el of matches) {
        if (!seen.has(el)) {
          seen.add(el);
          results.push(el);
        }
      }
    }
    return results;
  };

  const querySelectorDeep = (selector, roots = collectRoots()) => {
    for (const root of roots) {
      try {
        const match = root.querySelector(selector);
        if (match) return match;
      } catch {}
    }
    return null;
  };

  const isVisible = (el) => {
    if (!el || !el.isConnected) return false;
    const win = el.ownerDocument?.defaultView || window;
    const style = win.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false;
    if (el.closest && el.closest('[aria-hidden="true"], [inert]')) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  };
`;

async function runPageScript(target, script) {
  if (!target) {
    throw new Error('No browser page target available.');
  }
  if (typeof target.executeJavaScript === 'function') {
    return target.executeJavaScript(script, true);
  }
  if (Number.isInteger(target.webContentsId) && window.electronAPI?.executeInWebContents) {
    const res = await window.electronAPI.executeInWebContents(target.webContentsId, script);
    if (!res?.success) {
      throw new Error(res?.error || 'Failed to run script in target browser page.');
    }
    return res.result;
  }
  throw new Error('Target browser page does not support script execution.');
}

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

export async function setDialogPolicy(target, { decision = 'accept', promptText = '' } = {}) {
  if (Number.isInteger(target?.webContentsId) && window.electronAPI?.setUnloadPolicy) {
    await window.electronAPI.setUnloadPolicy(target.webContentsId, decision === 'accept').catch(() => {});
  } else if (typeof target?.getWebContentsId === 'function' && window.electronAPI?.setUnloadPolicy) {
    try {
      await window.electronAPI.setUnloadPolicy(target.getWebContentsId(), decision === 'accept');
    } catch {}
  }

  return runPageScript(target, `(() => {
    ${DOM_HELPERS_SCRIPT}
    installDialogBridge();
    window.__nexusDialogPolicy = {
      decision: ${JSON.stringify(decision === 'dismiss' ? 'dismiss' : 'accept')},
      promptText: ${JSON.stringify(String(promptText ?? ''))}
    };
    return {
      ok: true,
      policy: window.__nexusDialogPolicy,
      recentDialogs: (window.__nexusDialogHistory || []).slice(-3)
    };
  })()`);
}

export async function observeWebview(target, { maxElements = 60, textLimit = 2800 } = {}) {
  if (!target || (typeof target.executeJavaScript !== 'function' && !Number.isInteger(target.webContentsId))) {
    return null;
  }

  return runPageScript(target, `(() => {
    ${DOM_HELPERS_SCRIPT}
    installDialogBridge();

    const roots = collectRoots(document);
    const maxElems = ${Math.max(5, Math.min(Number(maxElements) || 60, 80))};
    const maxText = ${Math.max(300, Math.min(Number(textLimit) || 2800, 4000))};

    for (const el of querySelectorAllDeep('[data-nexus-agent-id]', roots)) {
      el.removeAttribute('data-nexus-agent-id');
    }

    const explicitDialogs = querySelectorAllDeep(
      'dialog[open], [role="dialog"], [role="alertdialog"], [aria-modal="true"]',
      roots
    ).filter(isVisible);

    const heuristicDialogs = [];
    const dialogRegex = /(modal|dialog|popup|overlay|drawer|sheet|lightbox)/i;
    for (const el of querySelectorAllDeep('div, section, aside', roots)) {
      if (explicitDialogs.some(d => d === el || d.contains(el) || el.contains(d))) continue;
      if (!isVisible(el)) continue;
      const win = el.ownerDocument?.defaultView || window;
      const style = win.getComputedStyle(el);
      const z = Number.parseInt(style.zIndex, 10);
      const isLayered = style.position === 'fixed' || (style.position === 'absolute' && Number.isFinite(z) && z >= 50);
      if (!isLayered) continue;
      const ident = (typeof el.className === 'string' ? el.className : '') + ' ' + (el.id || '');
      if (!dialogRegex.test(ident) && !(Number.isFinite(z) && z >= 1000)) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width < 120 || rect.height < 60) continue;
      const hasInteractive = Boolean(el.querySelector('button, a[href], input, textarea, select, [role="button"]'));
      if (!hasInteractive) continue;
      heuristicDialogs.push(el);
    }

    const dialogContainers = [...explicitDialogs, ...heuristicDialogs].slice(0, 5);
    const dialogs = dialogContainers.map(d => {
      const labelId = d.getAttribute('aria-labelledby');
      const labelledEl = labelId ? d.ownerDocument.getElementById(labelId) : null;
      const heading = d.querySelector('h1, h2, h3, [role="heading"]');
      const label = normalize(
        d.getAttribute('aria-label') || labelledEl?.innerText || heading?.innerText || '',
        80
      );
      return {
        role: d.getAttribute('role') || (d.tagName.toLowerCase() === 'dialog' ? 'dialog' : 'overlay'),
        isModal: d.getAttribute('aria-modal') === 'true' || d.tagName.toLowerCase() === 'dialog',
        ...(label ? { label } : {}),
        textExcerpt: normalize(d.innerText || d.textContent || '', 240)
      };
    });

    const interactiveElements = [];
    const seenEls = new Set();
    let idx = 0;

    const pushCandidate = (el, inDialog) => {
      if (!el || seenEls.has(el)) return false;
      if (interactiveElements.length >= maxElems) return false;
      if (!isVisible(el)) return false;

      const rect = el.getBoundingClientRect();
      const win = el.ownerDocument?.defaultView || window;
      const inViewport = rect.bottom >= -150 && rect.top <= win.innerHeight + 400;
      if (!inDialog && !inViewport && interactiveElements.length >= Math.min(25, maxElems)) {
        return false;
      }

      const tag = el.tagName.toLowerCase();
      const type = el.getAttribute('type') || '';
      const role = el.getAttribute('role') || '';
      const isPassword = tag === 'input' && type.toLowerCase() === 'password';
      const text = normalize(el.innerText || el.textContent || (!isPassword ? el.value : '') || '');
      const placeholder = normalize(el.getAttribute('placeholder') || '');
      const ariaLabel = normalize(el.getAttribute('aria-label') || el.getAttribute('title') || '');
      const name = normalize(el.getAttribute('name') || el.id || '', 60);
      const href = tag === 'a' ? normalize(el.href, 180) : '';
      const disabled = Boolean(el.disabled || el.getAttribute('aria-disabled') === 'true');
      const focused = (el.ownerDocument?.activeElement === el);
      const lowerType = type.toLowerCase();
      const isCheckable = tag === 'input' && (lowerType === 'checkbox' || lowerType === 'radio');
      const checked = isCheckable ? Boolean(el.checked) : undefined;

      if (!text && !placeholder && !ariaLabel && !name && tag !== 'input' && tag !== 'textarea' && tag !== 'video') {
        return false;
      }

      seenEls.add(el);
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
        ...(href ? { href } : {}),
        ...(disabled ? { disabled: true } : {}),
        ...(focused ? { focused: true } : {}),
        ...(isCheckable ? { checked } : {}),
        ...(inDialog ? { inDialog: true } : {})
      });
      idx += 1;
      return true;
    };

    const selector = ${JSON.stringify(INTERACTIVE_SELECTOR)};
    for (const dialogEl of dialogContainers) {
      const dialogRoots = collectRoots(dialogEl);
      for (const el of querySelectorAllDeep(selector, dialogRoots)) {
        if (interactiveElements.length >= maxElems) break;
        pushCandidate(el, true);
      }
    }
    for (const el of querySelectorAllDeep(selector, roots)) {
      if (interactiveElements.length >= maxElems) break;
      pushCandidate(el, dialogContainers.some(d => d.contains(el)));
    }

    const headings = querySelectorAllDeep('h1, h2, h3', roots)
      .filter(isVisible)
      .slice(0, 15)
      .map(h => ({ level: h.tagName.toLowerCase(), text: normalize(h.innerText, 120) }))
      .filter(h => h.text);

    const bodyClone = document.body ? document.body.cloneNode(true) : null;
    if (bodyClone) {
      bodyClone.querySelectorAll('script, style, noscript, svg').forEach(node => node.remove());
    }
    const textExcerpt = normalize(bodyClone ? bodyClone.innerText : '', maxText);

    const metaDesc = document.querySelector('meta[name="description"], meta[property="og:description"]')?.getAttribute('content') || '';

    const media = querySelectorAllDeep('video, audio', roots).slice(0, 5).map(m => ({
      tag: m.tagName.toLowerCase(),
      paused: m.paused,
      ended: m.ended,
      readyState: m.readyState,
      currentTime: Math.round(m.currentTime || 0),
      duration: Number.isFinite(m.duration) ? Math.round(m.duration) : null
    }));

    const jsDialogs = (window.__nexusDialogHistory || []).slice(-5);

    return {
      url: location.href,
      title: document.title,
      description: normalize(metaDesc, 300),
      headings,
      tablesCount: document.querySelectorAll('table').length,
      linksCount: document.querySelectorAll('a[href]').length,
      media,
      dialogs,
      jsDialogs,
      interactiveElements,
      textExcerpt
    };
  })()`);
}

export async function clickInWebview(target, { elementIndex, selector, textMatch }) {
  const result = await runPageScript(target, `(() => {
    ${DOM_HELPERS_SCRIPT}
    installDialogBridge();
    const roots = collectRoots(document);
    const idx = ${Number.isInteger(elementIndex) ? elementIndex : 'null'};
    const selector = ${JSON.stringify(selector || '')};
    const textMatch = ${JSON.stringify((textMatch || '').toLowerCase())};
    const beforeUrl = location.href;
    const beforeDialogs = (window.__nexusDialogHistory || []).length;

    let el = null;
    if (idx !== null) {
      el = querySelectorDeep('[data-nexus-agent-id="' + idx + '"]', roots);
    }
    if (!el && selector) {
      try {
        el = querySelectorDeep(selector, roots);
      } catch {
        return { ok: false, error: 'Invalid CSS selector.' };
      }
    }
    if (!el && textMatch) {
      const els = querySelectorAllDeep('a, button, [role="button"], [role="link"], [role="menuitem"], [role="tab"], input[type="submit"]', roots);
      el = els.find(item => isVisible(item) && (item.innerText || item.value || item.getAttribute('aria-label') || '').toLowerCase().includes(textMatch));
    }

    if (!el) {
      return {
        ok: false,
        error: idx !== null
          ? 'Target element [id=' + idx + '] was not found or became stale.'
          : 'Target element was not found on the page.'
      };
    }

    if (el.disabled === true || el.getAttribute('aria-disabled') === 'true') {
      return { ok: false, error: 'Target element is disabled and cannot be clicked.' };
    }

    el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
    if (typeof el.focus === 'function') el.focus();
    const label = (el.innerText || el.getAttribute('aria-label') || el.getAttribute('placeholder') || el.tagName).trim().slice(0, 100);
    const href = el.tagName.toLowerCase() === 'a' ? el.href : '';

    el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, cancelable: true }));
    el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    el.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
    el.click();

    const newDialogs = (window.__nexusDialogHistory || []).slice(beforeDialogs);
    return {
      ok: true,
      label,
      href,
      urlChanged: location.href !== beforeUrl,
      triggeredDialogs: newDialogs
    };
  })()`);

  if (!result?.ok) {
    throw new Error(result?.error || 'Failed to click element.');
  }
  if (typeof target?.executeJavaScript === 'function') {
    await settleAfterInteraction(target);
  } else {
    await new Promise(resolve => window.setTimeout(resolve, 350));
  }
  return result;
}

export async function typeInWebview(target, { elementIndex, selector, text, submit, clear }) {
  const result = await runPageScript(target, `(() => {
    ${DOM_HELPERS_SCRIPT}
    installDialogBridge();
    const roots = collectRoots(document);
    const idx = ${Number.isInteger(elementIndex) ? elementIndex : 'null'};
    const selector = ${JSON.stringify(selector || '')};
    const text = ${JSON.stringify(text || '')};
    const shouldClear = ${Boolean(clear)};
    const shouldSubmit = ${Boolean(submit)};

    let el = null;
    if (idx !== null) {
      el = querySelectorDeep('[data-nexus-agent-id="' + idx + '"]', roots);
    }
    if (!el && selector) {
      try {
        el = querySelectorDeep(selector, roots);
      } catch {
        return { ok: false, error: 'Invalid CSS selector.' };
      }
    }
    if (!el && idx === null && !selector) {
      el = querySelectorDeep('input[type="search"], input[type="text"], textarea, [contenteditable="true"]', roots);
    }
    if (!el) {
      return {
        ok: false,
        error: idx !== null
          ? 'Input element [id=' + idx + '] was not found or became stale.'
          : 'Input element was not found on the page.'
      };
    }

    if (el.disabled === true || el.readOnly === true || el.getAttribute('aria-disabled') === 'true') {
      return { ok: false, error: 'Target input element is disabled or read-only.' };
    }

    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.focus();

    if (el.isContentEditable) {
      el.textContent = shouldClear ? text : (el.textContent || '') + text;
      el.dispatchEvent(new InputEvent('input', { bubbles: true, data: text }));
    } else {
      const nextVal = shouldClear ? text : String(el.value || '') + text;
      const win = el.ownerDocument?.defaultView || window;
      const proto = el.tagName === 'TEXTAREA'
        ? win.HTMLTextAreaElement.prototype
        : win.HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
      if (setter) setter.call(el, nextVal);
      else el.value = nextVal;

      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }

    if (shouldSubmit) {
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }));
      el.dispatchEvent(new KeyboardEvent('keypress', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }));
      el.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
      if (el.form && typeof el.form.requestSubmit === 'function') {
        el.form.requestSubmit();
      } else if (el.form && typeof el.form.submit === 'function') {
        el.form.submit();
      }
    }

    const isPassword = el.tagName === 'INPUT' && (el.type || '').toLowerCase() === 'password';
    return { ok: true, tag: el.tagName.toLowerCase(), submitted: shouldSubmit, isPassword };
  })()`);

  if (!result?.ok) {
    throw new Error(result?.error || 'Failed to type into element.');
  }
  if (typeof target?.executeJavaScript === 'function') {
    await settleAfterInteraction(target);
  } else {
    await new Promise(resolve => window.setTimeout(resolve, 350));
  }
  return result;
}

export async function scrollWebview(target, { direction = 'down', amount = 650 }) {
  return runPageScript(target, `(() => {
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
  })()`);
}

export async function playMediaInWebview(target, { selector = '' } = {}) {
  const result = await runPageScript(target, `(async () => {
    const selector = ${JSON.stringify(selector || '')};
    let media = null;
    if (selector) {
      try { media = document.querySelector(selector); } catch {}
    }
    if (!media) {
      for (let attempt = 0; attempt < 15; attempt += 1) {
        media = document.querySelector('video, audio');
        if (media) break;
        await new Promise(resolve => setTimeout(resolve, 350));
      }
    }

    if (!media) {
      const fallbackPlay = document.querySelector('button[aria-label*="Play" i], [data-testid*="play" i]');
      if (fallbackPlay) {
        fallbackPlay.click();
        return { playing: true, note: 'Clicked page play control.', title: document.title };
      }
      return { playing: false, reason: 'No video or audio player was found on the page.' };
    }

    media.muted = false;
    media.volume = 1;
    if (media.paused) {
      const playBtn = document.querySelector('button[aria-label*="Play" i]');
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
  })()`);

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

export async function scrapeWebview(target, { mode = 'all', format = 'json', selector = '' } = {}) {
  const raw = await runPageScript(target, `(() => {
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
  })()`);

  const formatted = format === 'csv'
    ? formatScrapeCsv(raw, mode)
    : format === 'markdown'
      ? formatScrapeMarkdown(raw)
      : JSON.stringify(raw, null, 2);

  return { raw, formatted, format, mode };
}
