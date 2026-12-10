const MAX_OBSERVATION_CHARS = 10000;
const MAX_HISTORY_CHARS = 4500;
const MAX_HISTORY_ENTRIES = 20;
const MAX_CHAT_HISTORY_CHARS = 12000;

function cleanText(value, maxLength = 120) {
  if (typeof value !== 'string') return '';
  const collapsed = value.replace(/\s+/g, ' ').trim();
  if (!collapsed) return '';
  return collapsed.length > maxLength ? `${collapsed.slice(0, maxLength - 3)}...` : collapsed;
}

function quoteValue(value, maxLength = 100) {
  const cleaned = cleanText(value, maxLength);
  return `"${cleaned.replace(/"/g, "'")}"`;
}

function getAxProperty(node, propName) {
  if (!Array.isArray(node?.properties)) return undefined;
  const match = node.properties.find(p => p?.name === propName);
  return match?.value?.value ?? match?.value;
}

function resolveElementRole(el) {
  const rawRole = typeof el?.role === 'object' ? el.role?.value : el?.role;
  if (typeof rawRole === 'string' && rawRole.trim()) {
    return rawRole.trim().toLowerCase();
  }

  const tag = typeof el?.tag === 'string' ? el.tag.toLowerCase() : '';
  const type = typeof el?.type === 'string' ? el.type.toLowerCase() : '';

  if (tag === 'a') return 'link';
  if (tag === 'button') return 'button';
  if (tag === 'textarea') return 'textbox';
  if (tag === 'select') return 'combobox';
  if (tag === 'video') return 'video';
  if (tag === 'input') {
    if (type === 'submit' || type === 'button' || type === 'reset') return 'button';
    if (type === 'search') return 'searchbox';
    if (type === 'checkbox') return 'checkbox';
    if (type === 'radio') return 'radio';
    return 'textbox';
  }
  return tag || 'element';
}

function resolveElementLabel(el) {
  const isDomElement = typeof el?.tag === 'string' && el.tag.length > 0;
  const axName = typeof el?.name === 'object' ? el.name?.value : '';
  const strName = typeof el?.name === 'string' ? el.name : '';

  if (isDomElement) {
    return cleanText(el.ariaLabel || el.text || el.placeholder || strName || '', 100);
  }
  return cleanText(axName || strName || el?.ariaLabel || el?.text || el?.placeholder || '', 100);
}

function resolveElementId(el) {
  const candidate = el?.index ?? el?.nodeId ?? el?.backendDOMNodeId ?? el?.id;
  if (candidate === undefined || candidate === null || candidate === '') return null;
  return String(candidate);
}

function formatInteractiveElement(el, isDuplicate = false) {
  if (!el || typeof el !== 'object') return '';

  const role = resolveElementRole(el);
  const label = resolveElementLabel(el);
  const id = resolveElementId(el);

  const parts = [role];
  if (label) parts.push(quoteValue(label, 100));
  if (id !== null) parts.push(`[id=${id}]`);

  const isDisabled = el.disabled === true || el.enabled === false || getAxProperty(el, 'disabled') === true;
  const isFocused = el.focused === true || getAxProperty(el, 'focused') === true;
  const checked = typeof el.checked === 'boolean' ? el.checked : getAxProperty(el, 'checked');

  const states = [];
  if (el.inDialog) states.push('in-dialog');
  if (isDisabled) states.push('disabled');
  if (isFocused) states.push('focused');
  if (checked === true || checked === 'true') states.push('checked');
  else if (checked === false || checked === 'false') states.push('unchecked');
  if (states.length > 0) parts.push(`(${states.join(', ')})`);

  const type = typeof el.type === 'string' ? el.type.toLowerCase().trim() : '';
  const impliedType =
    (role === 'textbox' && type === 'text') ||
    (role === 'button' && type === 'submit') ||
    (role === 'searchbox' && type === 'search') ||
    (role === 'checkbox' && type === 'checkbox') ||
    (role === 'radio' && type === 'radio');
  if (type && !impliedType) {
    parts.push(`type=${type}`);
  }

  const placeholder = cleanText(el.placeholder, 60);
  if (placeholder && placeholder !== label) {
    parts.push(`placeholder=${quoteValue(placeholder, 60)}`);
  }

  if (isDuplicate) {
    const strName = typeof el.name === 'string' ? cleanText(el.name, 40) : '';
    const extraText = cleanText(el.text, 50);
    if (strName && strName !== label) {
      parts.push(`name=${quoteValue(strName, 40)}`);
    } else if (extraText && extraText !== label) {
      parts.push(`text=${quoteValue(extraText, 50)}`);
    }
  }

  const href = cleanText(el.href, 120);
  if (href && href !== '#' && !href.startsWith('javascript:')) {
    parts.push(`-> ${href}`);
  }

  return parts.join(' ');
}

function formatElementsList(elements) {
  if (!Array.isArray(elements) || elements.length === 0) return [];

  const counts = new Map();
  for (const el of elements) {
    if (!el || typeof el !== 'object') continue;
    const key = `${resolveElementRole(el)}::${resolveElementLabel(el)}`;
    counts.set(key, (counts.get(key) || 0) + 1);
  }

  const lines = [];
  for (const el of elements) {
    if (!el || typeof el !== 'object') continue;
    const key = `${resolveElementRole(el)}::${resolveElementLabel(el)}`;
    const line = formatInteractiveElement(el, (counts.get(key) || 0) > 1);
    if (line) lines.push(line);
  }
  return lines;
}

function formatPageSubtree(dom, indent = '', maxElements = 60) {
  if (!dom || typeof dom !== 'object') return [];
  const lines = [];

  if (Array.isArray(dom.dialogs) && dom.dialogs.length > 0) {
    lines.push(`${indent}DIALOGS:`);
    for (const d of dom.dialogs.slice(0, 5)) {
      const label = d.label ? ` ${quoteValue(d.label, 60)}` : '';
      const modalFlag = d.isModal ? ' (modal)' : '';
      const excerpt = d.textExcerpt ? `: ${cleanText(d.textExcerpt, 140)}` : '';
      lines.push(`${indent}- ${d.role || 'dialog'}${label}${modalFlag}${excerpt}`);
    }
  }

  if (Array.isArray(dom.jsDialogs) && dom.jsDialogs.length > 0) {
    lines.push(`${indent}JS_DIALOGS:`);
    for (const jd of dom.jsDialogs.slice(-3)) {
      lines.push(`${indent}- ${jd.type || 'dialog'} ${quoteValue(jd.message || '', 120)} -> ${jd.outcome || 'pending'}`);
    }
  }

  const rawElements = dom.interactiveElements || dom.axTree || dom.accessibilityTree || dom.nodes;
  const elemLines = formatElementsList(Array.isArray(rawElements) ? rawElements.slice(0, maxElements) : rawElements);
  if (elemLines.length > 0) {
    lines.push(`${indent}ELEMENTS:`);
    for (const line of elemLines) {
      lines.push(`${indent}${line}`);
    }
  }

  return lines;
}

export function serializeObservation(observation, pageContext) {
  if (Array.isArray(observation)) {
    const lines = formatElementsList(observation);
    return (lines.length ? `ELEMENTS:\n${lines.join('\n')}` : 'No interactive elements available.').slice(0, MAX_OBSERVATION_CHARS);
  }

  if (observation && typeof observation === 'object') {
    const sections = [];
    const activeTab = observation.activeTab;
    const tabs = Array.isArray(observation.tabs) ? observation.tabs : [];
    const windows = Array.isArray(observation.windows) ? observation.windows : [];
    const recentPopups = Array.isArray(observation.recentPopups) ? observation.recentPopups : [];
    const unloadDialogs = Array.isArray(observation.unloadDialogs) ? observation.unloadDialogs : [];
    const dom = observation.dom;

    if (activeTab && typeof activeTab === 'object') {
      const tabFlags = [];
      if (activeTab.isLoading) tabFlags.push('loading');
      if (activeTab.isIncognito) tabFlags.push('incognito');
      if (activeTab.loadError) tabFlags.push(`error=${cleanText(activeTab.loadError.description || 'failed', 40)}`);
      const flagSuffix = tabFlags.length ? ` (${tabFlags.join(', ')})` : '';
      const tabTitle = cleanText(activeTab.title || 'New Tab', 120);
      const tabUrl = cleanText(activeTab.url || 'about:blank', 300);
      const tabIdPart = activeTab.id ? `[id=${activeTab.id}] ` : '';
      sections.push(`ACTIVE_TAB: ${tabIdPart}${quoteValue(tabTitle, 120)} <${tabUrl}>${flagSuffix}`);
    }

    if (unloadDialogs.length > 0) {
      sections.push(
        'UNLOAD_DIALOGS:\n' +
        unloadDialogs.map(u => `- beforeunload on ${cleanText(u.url || 'page', 120)}: ${cleanText(u.message, 100)}`).join('\n')
      );
    }

    if (recentPopups.length > 0) {
      const popupLines = recentPopups.map(p => {
        if (p.kind === 'window') {
          return `- window [windowId=${p.windowId}] ${quoteValue(p.title || 'Popup', 60)} <${cleanText(p.url || 'about:blank', 140)}>`;
        }
        return `- tab [tabId=${p.tabId}] <${cleanText(p.url || 'about:blank', 140)}>`;
      });
      sections.push(`RECENT_POPUPS:\n${popupLines.join('\n')}`);
    }

    const otherTabs = tabs.filter(t => t && !t.isActive && t.id !== activeTab?.id);
    if (otherTabs.length > 0) {
      const tabLines = [];
      for (const t of otherTabs) {
        const idPart = t.id ? `[id=${t.id}] ` : '';
        const flags = [];
        if (t.isPopup) flags.push('popup');
        if (t.isLoading) flags.push('loading');
        if (t.loadError) flags.push(`error=${cleanText(t.loadError.description || 'failed', 35)}`);
        const flagStr = flags.length ? ` (${flags.join(', ')})` : '';
        tabLines.push(`- ${idPart}${quoteValue(t.title || 'Tab', 80)} <${cleanText(t.url || 'about:blank', 180)}>${flagStr}`);
        if (t.dom) {
          tabLines.push(...formatPageSubtree(t.dom, '  ', 15));
        }
      }
      sections.push(`OTHER_TABS:\n${tabLines.join('\n')}`);
    }

    const remoteWindows = windows.filter(w => w && !w.isCurrentWindow);
    if (remoteWindows.length > 0) {
      const winLines = [];
      for (const w of remoteWindows) {
        const flags = [w.type || 'window'];
        if (w.isFocused) flags.push('focused');
        if (w.isLoading) flags.push('loading');
        winLines.push(`- [windowId=${w.windowId}] (${flags.join(', ')}) ${quoteValue(w.title || 'Window', 80)} <${cleanText(w.url || '', 180)}>`);
        if (w.dom) {
          winLines.push(...formatPageSubtree(w.dom, '  ', w.isPopup ? 30 : 12));
        }
      }
      sections.push(`OTHER_WINDOWS:\n${winLines.join('\n')}`);
    }

    if (dom && typeof dom === 'object') {
      const domUrl = cleanText(dom.url, 300);
      const domTitle = cleanText(dom.title, 120);
      if ((domUrl && domUrl !== cleanText(activeTab?.url, 300)) || (domTitle && domTitle !== cleanText(activeTab?.title, 120))) {
        sections.push(`PAGE: ${domTitle ? quoteValue(domTitle, 120) : ''}${domUrl ? ` <${domUrl}>` : ''}`.trim());
      }

      const desc = cleanText(dom.description, 240);
      if (desc) sections.push(`DESC: ${desc}`);

      const stats = [];
      if (Number.isFinite(dom.tablesCount) && dom.tablesCount > 0) stats.push(`tables=${dom.tablesCount}`);
      if (Number.isFinite(dom.linksCount) && dom.linksCount > 0) stats.push(`links=${dom.linksCount}`);
      if (stats.length > 0) sections.push(`STATS: ${stats.join(' ')}`);

      if (Array.isArray(dom.headings) && dom.headings.length > 0) {
        const headingLines = dom.headings
          .map(h => h?.text ? `${h.level || 'h'}: ${cleanText(h.text, 100)}` : '')
          .filter(Boolean);
        if (headingLines.length > 0) {
          sections.push(`HEADINGS:\n${headingLines.join('\n')}`);
        }
      }

      if (Array.isArray(dom.media) && dom.media.length > 0) {
        const mediaLines = dom.media.map(m => {
          const state = m.ended ? 'ended' : m.paused ? 'paused' : 'playing';
          const timing = Number.isFinite(m.duration) ? ` t=${m.currentTime ?? 0}/${m.duration}s` : '';
          return `${m.tag || 'media'} ${state}${timing} ready=${m.readyState ?? 0}`;
        });
        sections.push(`MEDIA:\n${mediaLines.join('\n')}`);
      }

      sections.push(...formatPageSubtree(dom, '', 60));
    } else {
      const rawTree = observation.axTree || observation.accessibilityTree || observation.nodes || observation.interactiveElements;
      const elemLines = formatElementsList(rawTree);
      if (elemLines.length > 0) {
        sections.push(`ELEMENTS:\n${elemLines.join('\n')}`);
      }
    }

    const base = sections.join('\n');
    const textExcerpt = cleanText(dom?.textExcerpt, 2800);
    if (!textExcerpt) {
      return (base || 'No active page observation available.').slice(0, MAX_OBSERVATION_CHARS);
    }

    const prefix = base ? `${base}\nTEXT:\n` : 'TEXT:\n';
    const remaining = MAX_OBSERVATION_CHARS - prefix.length;
    if (remaining <= 0) {
      return base.slice(0, MAX_OBSERVATION_CHARS);
    }
    return `${prefix}${textExcerpt.slice(0, remaining)}`;
  }

  if (typeof pageContext === 'string' && pageContext.trim()) {
    return pageContext.trim().slice(0, 2000);
  }
  return 'No active page observation available.';
}

function formatCompactAction(action) {
  if (!action || typeof action !== 'object') {
    return cleanText(String(action || 'action'), 120);
  }

  const type = typeof action.type === 'string' ? action.type.trim() : 'action';
  const scope = Number.isInteger(action.windowId)
    ? ` [win=${action.windowId}]`
    : (action.tabId ? ` [tab=${cleanText(action.tabId, 40)}]` : '');

  switch (type) {
    case 'navigate':
      return `navigate ${cleanText(action.url, 180)}${action.newTab ? ' (newTab)' : ''}`;
    case 'search_web':
      return `search_web ${quoteValue(action.query, 100)}${action.engine ? ` (${action.engine})` : ''}${action.newTab ? ' (newTab)' : ''}`;
    case 'click': {
      const target = Number.isInteger(action.elementIndex)
        ? `id=${action.elementIndex}`
        : cleanText(action.selector, 80) || (action.textMatch ? quoteValue(action.textMatch, 60) : 'target');
      return `click ${target}${scope}`;
    }
    case 'type': {
      const target = Number.isInteger(action.elementIndex)
        ? `id=${action.elementIndex}`
        : cleanText(action.selector, 80) || 'input';
      const typed = typeof action.text === 'string' ? quoteValue(action.text, 60) : '""';
      return `type ${target} ${typed}${action.submit ? ' [submit]' : ''}${scope}`;
    }
    case 'scroll':
      return `scroll ${action.direction || 'down'}${action.amount ? ` ${action.amount}px` : ''}${scope}`;
    case 'wait':
      return `wait ${action.ms ?? 1200}ms`;
    case 'tab':
      return `tab ${action.operation || ''}${action.tabId ? ` ${action.tabId}` : ''}${action.url ? ` ${cleanText(action.url, 120)}` : ''}`.trim();
    case 'window':
      return `window ${action.operation || ''} ${action.windowId ?? ''}`.trim();
    case 'dialog':
      return `dialog ${action.decision || 'accept'}${scope}`;
    case 'scrape':
      return `scrape ${action.mode || 'all'} (${action.format || 'json'})${action.selector ? ` ${cleanText(action.selector, 60)}` : ''}${scope}`;
    case 'play_media':
      return `play_media${action.selector ? ` ${cleanText(action.selector, 60)}` : ''}${scope}`;
    case 'ask_user':
      return `ask_user (${action.reason || 'clarification'})`;
    case 'done':
      return 'done';
    default:
      return type;
  }
}

export function serializeHistory(history) {
  if (!Array.isArray(history) || history.length === 0) {
    return 'None yet.';
  }

  const recent = history.slice(-MAX_HISTORY_ENTRIES);
  const lines = recent.map((entry, idx) => {
    if (typeof entry === 'string') {
      return `${idx + 1}. ${cleanText(entry, 240)}`;
    }
    const stepNum = Number.isInteger(entry?.step) ? entry.step : idx + 1;
    const actionText = formatCompactAction(entry?.action);
    const outcome = entry?.error
      ? `ERROR: ${cleanText(entry.error, 200)}`
      : entry?.result
        ? cleanText(entry.result, 200)
        : 'ok';
    return `${stepNum}. ${actionText} -> ${outcome}`;
  });

  return lines.join('\n').slice(0, MAX_HISTORY_CHARS);
}

export function serializeChatHistory(chatHistory) {
  if (!Array.isArray(chatHistory) || chatHistory.length === 0) {
    return 'None yet.';
  }

  const normalized = chatHistory
    .filter(m => m && (m.role === 'user' || m.role === 'assistant'))
    .map((m, idx) => {
      const content = typeof m.content === 'string' ? m.content.trim() : '';
      const stepsSummary = m.role === 'assistant' && Array.isArray(m.steps) && m.steps.length > 0
        ? ` [Steps: ${m.steps.slice(0, 6).map(s => cleanText(typeof s === 'string' ? s : (s?.summary || s?.text || ''), 70)).filter(Boolean).join(' -> ')}]`
        : '';
      const statusNote = m.role === 'assistant' && m.status && m.status !== 'done'
        ? ` [${m.status}${m.pause_reason ? `: ${m.pause_reason}` : ''}]`
        : '';
      return {
        index: idx + 1,
        role: m.role === 'user' ? 'USER' : 'ASSISTANT',
        content,
        meta: `${statusNote}${stepsSummary}`
      };
    })
    .filter(m => m.content || m.meta);

  if (normalized.length === 0) {
    return 'None yet.';
  }

  const formatEntry = (m, contentLimit) => {
    const body = m.content ? cleanText(m.content, contentLimit) : '(no text)';
    return `[Turn ${m.index}] ${m.role}${m.meta}: ${body}`;
  };

  // First try generous formatting for the entire conversation
  const fullLines = normalized.map(m => formatEntry(m, 1600));
  const fullText = fullLines.join('\n');
  if (fullText.length <= MAX_CHAT_HISTORY_CHARS) {
    return fullText;
  }

  // Keep the most recent 6 turns rich while compacting older turns so the full arc stays in context
  const recentCutoff = Math.max(0, normalized.length - 6);
  const compactedLines = normalized.map((m, i) => {
    const limit = i >= recentCutoff ? 1400 : 240;
    return formatEntry(m, limit);
  });

  const compacted = compactedLines.join('\n');
  if (compacted.length <= MAX_CHAT_HISTORY_CHARS) {
    return compacted;
  }

  // Final safeguard: keep the opening turn(s) + as many recent turns as fit
  const firstTurn = compactedLines[0];
  const tailBudget = MAX_CHAT_HISTORY_CHARS - firstTurn.length - 40;
  const tail = compactedLines.slice(1).join('\n').slice(-Math.max(0, tailBudget));
  return `${firstTurn}\n... (earlier turns compacted) ...\n${tail}`;
}

export function extractUsageMetadata(data) {
  const usage = data?.usageMetadata || data?.usage || null;
  if (!usage || typeof usage !== 'object') return null;

  const promptTokenCount =
    Number.isFinite(usage.promptTokenCount) ? usage.promptTokenCount
      : Number.isFinite(usage.total_input_tokens) ? usage.total_input_tokens
        : Number.isFinite(usage.input_tokens) ? usage.input_tokens
          : null;

  const candidatesTokenCount =
    Number.isFinite(usage.candidatesTokenCount) ? usage.candidatesTokenCount
      : Number.isFinite(usage.total_output_tokens) ? usage.total_output_tokens
        : Number.isFinite(usage.output_tokens) ? usage.output_tokens
          : null;

  const totalTokenCount =
    Number.isFinite(usage.totalTokenCount) ? usage.totalTokenCount
      : Number.isFinite(usage.total_tokens) ? usage.total_tokens
        : (promptTokenCount !== null && candidatesTokenCount !== null
            ? promptTokenCount + candidatesTokenCount
            : null);

  if (promptTokenCount === null && candidatesTokenCount === null && totalTokenCount === null) {
    return null;
  }

  return {
    promptTokenCount,
    candidatesTokenCount,
    totalTokenCount
  };
}
