import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useBrowser } from '../context/BrowserContext';
import { api } from '../services/api';
import CoPilotMessageText from './CoPilotMessageText';
import {
  X,
  Sparkles,
  Send,
  Eye,
  Brain,
  MousePointer,
  CheckCircle2,
  Square,
  ShieldCheck,
  Trash2,
  Copy,
  Check,
  Download,
  Plus,
  History,
  ChevronDown,
  ChevronRight,
  Globe,
  MessageSquare,
  Pencil,
  Search,
  ArrowRight,
  FileText,
  Table,
  Compass,
  PlayCircle,
  Clipboard,
  CornerUpLeft,
  MoreHorizontal
} from 'lucide-react';

const MAX_AGENT_STEPS = 20;
const DEFAULT_PANEL_WIDTH = 380;
const MIN_PANEL_WIDTH = 300;
const MAX_PANEL_WIDTH = 760;
const PANEL_WIDTH_STORAGE_KEY = 'ai_browser_copilot_width';

function clampPanelWidth(width) {
  const viewportMax = typeof window !== 'undefined'
    ? Math.max(MIN_PANEL_WIDTH, Math.floor(window.innerWidth * 0.65))
    : MAX_PANEL_WIDTH;
  const maxAllowed = Math.min(MAX_PANEL_WIDTH, viewportMax);
  const numeric = Number(width);
  if (!Number.isFinite(numeric)) return DEFAULT_PANEL_WIDTH;
  return Math.min(Math.max(Math.round(numeric), MIN_PANEL_WIDTH), maxAllowed);
}

function generateUuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function formatTime(isoOrDate) {
  try {
    const d = isoOrDate ? new Date(isoOrDate) : new Date();
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function formatRelativeDate(iso) {
  if (!iso) return '';
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Date(ts).toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function deriveChatTitle(text) {
  const cleaned = String(text || '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'New Chat';
  return cleaned.length > 52 ? `${cleaned.slice(0, 49)}...` : cleaned;
}

function extractDomain(url) {
  if (!url || url.startsWith('about:')) return 'New Tab';
  try {
    return new URL(url).hostname.replace(/^www\./i, '');
  } catch {
    return url;
  }
}

function getLocalStorageKey(userId) {
  return `ai_browser_copilot_chats_${userId || 'guest'}`;
}

function readLocalChats(userId) {
  try {
    const raw = localStorage.getItem(getLocalStorageKey(userId));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalChats(userId, chatList) {
  try {
    localStorage.setItem(getLocalStorageKey(userId), JSON.stringify(chatList.slice(0, 40)));
  } catch {}
}

function getStepDotColor(phase) {
  switch (phase) {
    case 'observe':
      return '#6366f1';
    case 'reason':
      return '#8b5cf6';
    case 'act':
      return '#10b981';
    case 'error':
      return '#ef4444';
    default:
      return '#6366f1';
  }
}

function getStepLabel(stepItem) {
  if (stepItem.label) return stepItem.label;
  switch (stepItem.phase) {
    case 'observe':
      return 'Observed viewport';
    case 'reason':
      return stepItem.stepNum ? `Step ${stepItem.stepNum} plan` : 'Plan';
    case 'act':
      return stepItem.stepNum ? `Step ${stepItem.stepNum} action` : 'Action';
    case 'error':
      return stepItem.stepNum ? `Step ${stepItem.stepNum} retry` : 'Retry';
    default:
      return 'Step';
  }
}

export default function SidePanel() {
  const {
    isSidePanelOpen,
    setIsSidePanelOpen,
    activeTab,
    addTab,
    observeBrowserState,
    executeAgentAction,
    user,
    isIncognitoWindow
  } = useBrowser();

  const [prompt, setPrompt] = useState('');
  const [chats, setChats] = useState([]);
  const [activeChatId, setActiveChatId] = useState(() => generateUuid());
  const [messages, setMessages] = useState([]);
  const [showHistory, setShowHistory] = useState(false);
  const [historySearch, setHistorySearch] = useState('');
  const [editingChatId, setEditingChatId] = useState(null);
  const [editingTitle, setEditingTitle] = useState('');

  const [isRunning, setIsRunning] = useState(false);
  const [liveRun, setLiveRun] = useState(null); // { phase, step, maxSteps, steps: [], expanded: true, startedAt }
  const [aiStatus, setAiStatus] = useState('checking');
  const [expandedSteps, setExpandedSteps] = useState({});
  const [copiedId, setCopiedId] = useState(null);
  const [copiedScrapeId, setCopiedScrapeId] = useState(null);
  const [loadingChat, setLoadingChat] = useState(false);
  const [panelWidth, setPanelWidth] = useState(() => {
    try {
      const saved = localStorage.getItem(PANEL_WIDTH_STORAGE_KEY);
      return saved ? clampPanelWidth(saved) : DEFAULT_PANEL_WIDTH;
    } catch {
      return DEFAULT_PANEL_WIDTH;
    }
  });
  const [isResizing, setIsResizing] = useState(false);
  const [isHandleHovered, setIsHandleHovered] = useState(false);

  const abortRef = useRef(null);
  const cancelledRef = useRef(false);
  const pausedGoalRef = useRef(null);
  const taskIdRef = useRef(null);
  const actionHistoryRef = useRef([]);
  const messagesRef = useRef(messages);
  const chatsRef = useRef(chats);
  const persistChainRef = useRef(Promise.resolve());
  const activeChatIdRef = useRef(activeChatId);
  const messagesEndRef = useRef(null);
  const textareaRef = useRef(null);
  const initializedUserRef = useRef(undefined);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    chatsRef.current = chats;
  }, [chats]);

  useEffect(() => {
    activeChatIdRef.current = activeChatId;
  }, [activeChatId]);

  const storageUserId = user?.id || 'guest';

  const syncLocalChatCache = (chatId, title, nextMessages) => {
    if (isIncognitoWindow) return;
    const now = new Date().toISOString();
    const existing = readLocalChats(storageUserId);
    const idx = existing.findIndex(c => c.id === chatId);
    const lastMsg = nextMessages[nextMessages.length - 1];
    const resolvedTitle = title || (idx !== -1 ? existing[idx].title : 'New Chat');
    const entry = {
      id: chatId,
      title: resolvedTitle,
      created_at: idx !== -1 ? existing[idx].created_at : now,
      updated_at: now,
      message_count: nextMessages.length,
      last_message: lastMsg ? String(lastMsg.content || '').slice(0, 100) : '',
      messages: nextMessages
    };
    const updatedList = idx !== -1
      ? [entry, ...existing.filter((_, i) => i !== idx)]
      : [entry, ...existing];
    writeLocalChats(storageUserId, updatedList);
  };

  useEffect(() => {
    if (!isSidePanelOpen) return undefined;
    let active = true;
    setAiStatus('checking');
    api.getAgentStatus()
      .then(({ configured }) => {
        if (active) setAiStatus(configured ? 'ready' : 'missing');
      })
      .catch(() => {
        if (active) setAiStatus('unavailable');
      });
    return () => {
      active = false;
    };
  }, [isSidePanelOpen]);

  const fetchAndMergeChats = async () => {
    if (isIncognitoWindow) return [];
    const localCached = readLocalChats(storageUserId);
    let serverChats = null;
    try {
      const res = await api.getChats(50);
      if (Array.isArray(res?.data)) {
        serverChats = res.data;
      }
    } catch {
      serverChats = null;
    }

    const mergedMap = new Map();
    for (const lc of localCached) {
      mergedMap.set(lc.id, lc);
    }
    if (serverChats) {
      for (const sc of serverChats) {
        const prev = mergedMap.get(sc.id);
        mergedMap.set(sc.id, {
          ...(prev || {}),
          ...sc,
          message_count: sc.message_count ?? prev?.message_count,
          last_message: sc.last_message || prev?.last_message || ''
        });
      }
    }
    const mergedList = Array.from(mergedMap.values()).sort(
      (a, b) => new Date(b.updated_at || b.created_at || 0).getTime() - new Date(a.updated_at || a.created_at || 0).getTime()
    );
    chatsRef.current = mergedList;
    setChats(mergedList);
    return mergedList;
  };

  useEffect(() => {
    if (!isSidePanelOpen) return;
    if (isIncognitoWindow) {
      chatsRef.current = [];
      setChats([]);
      return;
    }

    const prevUser = initializedUserRef.current;
    const userChanged = prevUser !== storageUserId;
    const switchedAccount = prevUser !== undefined && prevUser !== storageUserId;
    initializedUserRef.current = storageUserId;

    if (switchedAccount && !isRunning) {
      pausedGoalRef.current = null;
      taskIdRef.current = null;
      actionHistoryRef.current = [];
      messagesRef.current = [];
      setMessages([]);
      setActiveChatId(generateUuid());
    }

    let active = true;
    const loadChats = async () => {
      const mergedList = await fetchAndMergeChats();
      if (!active) return;

      if (userChanged && messagesRef.current.length === 0 && mergedList.length > 0 && !isRunning) {
        const latest = mergedList[0];
        await selectChat(latest.id, mergedList);
      } else if (userChanged && mergedList.length === 0) {
        messagesRef.current = [];
        setMessages([]);
        setActiveChatId(generateUuid());
      }
    };

    loadChats();
    return () => {
      active = false;
    };
  }, [isSidePanelOpen, storageUserId, isIncognitoWindow]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, liveRun]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 108)}px`;
  }, [prompt]);

  useEffect(() => {
    const handleWindowResize = () => {
      setPanelWidth(prev => clampPanelWidth(prev));
    };
    window.addEventListener('resize', handleWindowResize);
    return () => window.removeEventListener('resize', handleWindowResize);
  }, []);

  useEffect(() => {
    if (!isResizing) return undefined;

    const handleMouseMove = (e) => {
      const nextWidth = clampPanelWidth(window.innerWidth - e.clientX);
      setPanelWidth(nextWidth);
    };

    const handleMouseUp = () => {
      setIsResizing(false);
      setPanelWidth(prev => {
        const clamped = clampPanelWidth(prev);
        try {
          localStorage.setItem(PANEL_WIDTH_STORAGE_KEY, String(clamped));
        } catch {}
        return clamped;
      });
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isResizing]);

  const isAiReady = aiStatus === 'ready';
  const aiStatusLabel = {
    checking: 'Checking...',
    ready: 'AI Ready',
    missing: 'Configure Vertex AI',
    unavailable: 'Backend unavailable'
  }[aiStatus];

  const hasWebPage = Boolean(activeTab?.url && !activeTab.url.startsWith('about:'));

  const filteredChats = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return chats;
    return chats.filter(c =>
      (c.title || '').toLowerCase().includes(q) ||
      (c.last_message || '').toLowerCase().includes(q)
    );
  }, [chats, historySearch]);

  if (!isSidePanelOpen) return null;

  const selectChat = async (chatId, knownChats = chatsRef.current) => {
    if (isRunning) handleStop();
    pausedGoalRef.current = null;
    taskIdRef.current = null;
    actionHistoryRef.current = [];
    setExpandedSteps({});
    setShowHistory(false);
    activeChatIdRef.current = chatId;
    setActiveChatId(chatId);

    const localMatch = readLocalChats(storageUserId).find(c => c.id === chatId) ||
      knownChats.find(c => c.id === chatId);
    const localMessages = Array.isArray(localMatch?.messages) ? localMatch.messages : [];

    messagesRef.current = localMessages;
    setMessages(localMessages);
    setLoadingChat(localMessages.length === 0);

    try {
      const res = await api.getChat(chatId);
      if (activeChatIdRef.current !== chatId) return;

      const serverRaw = Array.isArray(res?.data?.messages) ? res.data.messages : [];
      const serverMessages = serverRaw.map(m => ({
        id: m.id,
        role: m.role,
        status: m.status || 'done',
        content: m.content || '',
        pause_reason: m.pause_reason || null,
        steps: Array.isArray(m.steps) ? m.steps : [],
        scraped: m.scraped || null,
        created_at: m.created_at
      }));

      // Merge server + local messages by id so local messages are never wiped by an empty server response
      const mergedMap = new Map();
      for (const lm of localMessages) {
        if (lm?.id) mergedMap.set(lm.id, lm);
      }
      for (const sm of serverMessages) {
        if (sm?.id) mergedMap.set(sm.id, sm);
      }
      const mergedMessages = mergedMap.size > 0
        ? Array.from(mergedMap.values()).sort(
            (a, b) => new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime()
          )
        : (serverMessages.length > 0 ? serverMessages : localMessages);

      if (mergedMessages.length > 0) {
        messagesRef.current = mergedMessages;
        setMessages(mergedMessages);
        const title = res?.data?.chat?.title || localMatch?.title || 'New Chat';
        syncLocalChatCache(chatId, title, mergedMessages);
      }
    } catch {
      // Keep localMessages if server lookup failed
    } finally {
      if (activeChatIdRef.current === chatId) {
        setLoadingChat(false);
      }
    }
  };

  const handleNewChat = () => {
    if (isRunning) handleStop();
    pausedGoalRef.current = null;
    taskIdRef.current = null;
    actionHistoryRef.current = [];
    setExpandedSteps({});
    setShowHistory(false);
    setActiveChatId(generateUuid());
    messagesRef.current = [];
    setMessages([]);
    setPrompt('');
    window.setTimeout(() => textareaRef.current?.focus(), 40);
  };

  const handleDeleteChat = async (chatId, e) => {
    e?.stopPropagation();
    const nextChats = chatsRef.current.filter(c => c.id !== chatId);
    chatsRef.current = nextChats;
    setChats(nextChats);
    if (!isIncognitoWindow) {
      const remaining = readLocalChats(storageUserId).filter(c => c.id !== chatId);
      writeLocalChats(storageUserId, remaining);
      api.deleteChat(chatId).catch(() => {});
    }
    if (chatId === activeChatId) {
      handleNewChat();
    }
  };

  const handleClearCurrent = () => {
    if (messages.length === 0) {
      handleNewChat();
      return;
    }
    handleDeleteChat(activeChatId);
  };

  const handleStartRename = (chat, e) => {
    e?.stopPropagation();
    setEditingChatId(chat.id);
    setEditingTitle(chat.title || '');
  };

  const handleCommitRename = async (chatId) => {
    const clean = editingTitle.trim();
    setEditingChatId(null);
    if (!clean) return;
    const nextChats = chatsRef.current.map(c => (c.id === chatId ? { ...c, title: clean } : c));
    chatsRef.current = nextChats;
    setChats(nextChats);
    if (!isIncognitoWindow) {
      const localList = readLocalChats(storageUserId).map(c => (c.id === chatId ? { ...c, title: clean } : c));
      writeLocalChats(storageUserId, localList);
      api.updateChat(chatId, { title: clean }).catch(() => {});
    }
  };

  const persistMessage = (chatId, msgObj, currentMessages) => {
    const currentChat = chatsRef.current.find(c => c.id === chatId);
    const firstUserMsg = currentMessages.find(m => m.role === 'user')?.content;
    const derivedTitle = (currentChat?.title && currentChat.title !== 'New Chat')
      ? currentChat.title
      : (firstUserMsg ? deriveChatTitle(firstUserMsg) : 'New Chat');

    const now = new Date().toISOString();
    const prevList = chatsRef.current;
    const idx = prevList.findIndex(c => c.id === chatId);
    const updatedEntry = {
      id: chatId,
      title: derivedTitle,
      created_at: idx !== -1 ? prevList[idx].created_at : now,
      updated_at: now,
      message_count: currentMessages.length,
      last_message: String(msgObj.content || '').slice(0, 100),
      messages: currentMessages
    };
    const nextList = idx !== -1
      ? [updatedEntry, ...prevList.filter((_, i) => i !== idx)]
      : [updatedEntry, ...prevList];
    chatsRef.current = nextList;
    setChats(nextList);

    if (isIncognitoWindow) return;

    syncLocalChatCache(chatId, derivedTitle, currentMessages);

    // Serialize backend writes so user + assistant messages never race on chat creation
    persistChainRef.current = persistChainRef.current.then(async () => {
      try {
        const res = await api.appendChatMessage(chatId, {
          id: msgObj.id,
          role: msgObj.role,
          status: msgObj.status || 'done',
          content: msgObj.content,
          pause_reason: msgObj.pause_reason || null,
          steps: msgObj.steps || [],
          scraped: msgObj.scraped || null
        });
        if (res?.chatTitle) {
          const renamed = chatsRef.current.map(c => (c.id === chatId ? { ...c, title: res.chatTitle } : c));
          chatsRef.current = renamed;
          setChats(renamed);
          syncLocalChatCache(chatId, res.chatTitle, currentMessages);
        }
      } catch {
        // Kept safely in localStorage cache
      }
    });
  };

  const handleStop = () => {
    cancelledRef.current = true;
    abortRef.current?.abort();
    const stepsSnapshot = liveRun?.steps ? [...liveRun.steps] : [];
    const stoppedMsg = {
      id: generateUuid(),
      role: 'assistant',
      status: 'stopped',
      content: 'Autonomous run cancelled by user.',
      steps: stepsSnapshot,
      created_at: new Date().toISOString()
    };
    const nextMsgs = [...messagesRef.current, stoppedMsg];
    messagesRef.current = nextMsgs;
    setMessages(nextMsgs);
    persistMessage(activeChatIdRef.current, stoppedMsg, nextMsgs);
    setLiveRun(null);
    setIsRunning(false);
  };

  const handleCopyText = async (text, id, kind = 'msg') => {
    try {
      await navigator.clipboard.writeText(text);
      if (kind === 'scrape') {
        setCopiedScrapeId(id);
        setTimeout(() => setCopiedScrapeId(null), 1500);
      } else {
        setCopiedId(id);
        setTimeout(() => setCopiedId(null), 1500);
      }
    } catch {}
  };

  const handleReusePrompt = (text) => {
    setPrompt(text);
    window.setTimeout(() => textareaRef.current?.focus(), 20);
  };

  const handlePasteClipboard = async () => {
    try {
      const clipText = await navigator.clipboard.readText();
      if (clipText) {
        setPrompt(prev => (prev ? `${prev} ${clipText}` : clipText));
        window.setTimeout(() => textareaRef.current?.focus(), 20);
      }
    } catch {}
  };

  const handleDownloadScrape = (scraped) => {
    const ext = scraped.format === 'csv' ? 'csv' : scraped.format === 'markdown' ? 'md' : 'json';
    const mime = scraped.format === 'csv'
      ? 'text/csv;charset=utf-8'
      : scraped.format === 'markdown'
        ? 'text/markdown;charset=utf-8'
        : 'application/json;charset=utf-8';
    const blob = new Blob([scraped.formatted], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `scraped-data-${Date.now()}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const sendMessage = async (rawText) => {
    const userText = String(rawText || '').trim();
    if (!userText || isRunning) return;

    const chatId = activeChatIdRef.current;
    const priorMessages = messagesRef.current;

    // Build full conversation context from ALL prior turns in this chat
    const chatHistoryPayload = priorMessages.map(m => ({
      role: m.role,
      content: m.content,
      status: m.status,
      pause_reason: m.pause_reason,
      steps: Array.isArray(m.steps) ? m.steps.map(s => s.summary || s.text || '') : []
    }));

    const userMsgObj = {
      id: generateUuid(),
      role: 'user',
      status: 'done',
      content: userText,
      steps: [],
      created_at: new Date().toISOString()
    };

    const withUserMsgs = [...priorMessages, userMsgObj];
    messagesRef.current = withUserMsgs;
    setMessages(withUserMsgs);
    setPrompt('');
    setShowHistory(false);
    persistMessage(chatId, userMsgObj, withUserMsgs);

    const goal = pausedGoalRef.current
      ? `${pausedGoalRef.current}\n\nUser follow-up/confirmation: ${userText}`
      : userText;

    if (!pausedGoalRef.current) {
      actionHistoryRef.current = [];
      taskIdRef.current = generateUuid();
    } else if (!taskIdRef.current) {
      taskIdRef.current = generateUuid();
    }
    const taskId = taskIdRef.current;
    pausedGoalRef.current = null;

    const toHistoryAction = (rawAction, isPassword = false) => {
      if (!rawAction || typeof rawAction !== 'object') return rawAction;
      const { thought: _thought, ...rest } = rawAction;
      if (isPassword && rest.type === 'type') {
        return { ...rest, text: '[REDACTED]' };
      }
      return rest;
    };

    const classifyActionError = (message) => {
      const msg = String(message || 'Action failed.');
      if (/loading timeout|did not become ready|did not finish/i.test(msg)) return `[loading_timeout] ${msg}`;
      if (/stale/i.test(msg)) return `[stale_element] ${msg}`;
      if (/not found/i.test(msg)) return `[missing_element] ${msg}`;
      if (/disabled|read-only/i.test(msg)) return `[disabled_element] ${msg}`;
      if (/inaccessible|closed|failed to load|no web page/i.test(msg)) return `[inaccessible_page] ${msg}`;
      return msg;
    };

    const getActionSignature = (act) => {
      if (!act || typeof act !== 'object') return '';
      return JSON.stringify({
        type: act.type,
        tabId: act.tabId || '',
        windowId: act.windowId || '',
        elementIndex: act.elementIndex ?? '',
        selector: act.selector || '',
        textMatch: act.textMatch || '',
        url: act.url || '',
        operation: act.operation || '',
        decision: act.decision || ''
      });
    };

    let consecutiveFailures = 0;
    let lastFailedSignature = '';
    let lastSuccessSignature = '';
    let consecutiveSameSuccess = 0;
    const collectedSteps = [];
    let latestScraped = null;

    const pushStep = (phase, stepNum, summary, extra = {}) => {
      const item = { phase, stepNum, summary, ...extra };
      collectedSteps.push(item);
      setLiveRun(prev => prev ? { ...prev, phase, steps: [...collectedSteps] } : prev);
    };

    cancelledRef.current = false;
    setIsRunning(true);
    setLiveRun({
      phase: 'observe',
      step: 1,
      maxSteps: MAX_AGENT_STEPS,
      steps: [],
      expanded: true,
      startedAt: new Date().toISOString()
    });

    const finishAssistantTurn = (assistantPayload) => {
      const msgObj = {
        id: generateUuid(),
        role: 'assistant',
        status: assistantPayload.status || 'done',
        content: assistantPayload.content || 'Done.',
        pause_reason: assistantPayload.pause_reason || null,
        steps: [...collectedSteps],
        scraped: assistantPayload.scraped || latestScraped || null,
        created_at: new Date().toISOString()
      };
      const updated = [...messagesRef.current, msgObj];
      messagesRef.current = updated;
      setMessages(updated);
      persistMessage(chatId, msgObj, updated);
    };

    try {
      for (let step = 1; step <= MAX_AGENT_STEPS; step += 1) {
        if (cancelledRef.current) break;

        setLiveRun(prev => ({ ...(prev || {}), phase: 'observe', step, maxSteps: MAX_AGENT_STEPS, steps: [...collectedSteps] }));
        let observation = await observeBrowserState();
        if (observation?.activeTab?.isLoading && !cancelledRef.current) {
          await new Promise(resolve => window.setTimeout(resolve, 450));
          observation = await observeBrowserState();
        }
        const obsTitle = observation?.activeTab?.title || 'New Tab';
        const elemCount = observation?.dom?.interactiveElements?.length ?? 0;

        if (step === 1) {
          pushStep('observe', step, `${obsTitle} (${extractDomain(observation?.activeTab?.url)}) • ${elemCount} elements`);
        }

        if (cancelledRef.current) break;
        setLiveRun(prev => ({ ...(prev || {}), phase: 'reason', step, maxSteps: MAX_AGENT_STEPS, steps: [...collectedSteps] }));

        const controller = new AbortController();
        abortRef.current = controller;

        const { action, text: aiText } = await api.askAgent(
          {
            taskId,
            goal,
            step,
            maxSteps: MAX_AGENT_STEPS,
            history: actionHistoryRef.current,
            chatHistory: chatHistoryPayload,
            observation
          },
          controller.signal
        );

        if (cancelledRef.current) break;

        if (!action || action.type === 'done') {
          setLiveRun(prev => ({ ...(prev || {}), phase: 'verify', step, maxSteps: MAX_AGENT_STEPS, steps: [...collectedSteps] }));
          if (action?.thought) {
            pushStep('reason', step, action.thought);
          }
          finishAssistantTurn({
            status: 'done',
            content: action?.answer || aiText || 'Task complete.'
          });
          actionHistoryRef.current = [];
          taskIdRef.current = null;
          break;
        }

        if (action.type === 'ask_user') {
          pausedGoalRef.current = goal;
          if (action.thought) pushStep('reason', step, action.thought);
          finishAssistantTurn({
            status: 'paused',
            pause_reason: action.reason || 'clarification',
            content: action.message
          });
          break;
        }

        const actionSig = getActionSignature(action);
        if (actionSig && actionSig === lastFailedSignature) {
          finishAssistantTurn({
            status: 'stopped',
            content: `Paused because the same ${action.type} action didn't succeed twice in a row. Send a follow-up to guide me.`
          });
          break;
        }
        if (
          actionSig &&
          action.type !== 'scroll' &&
          action.type !== 'wait' &&
          actionSig === lastSuccessSignature &&
          consecutiveSameSuccess >= 2
        ) {
          finishAssistantTurn({
            status: 'stopped',
            content: `Paused because Co-Pilot repeated the same ${action.type} action 3 times without finishing. Let me know how you'd like to proceed.`
          });
          break;
        }

        if (action.thought) {
          pushStep('reason', step, action.thought);
        }

        setLiveRun(prev => ({ ...(prev || {}), phase: 'act', step, maxSteps: MAX_AGENT_STEPS, steps: [...collectedSteps] }));
        let result;
        try {
          result = await executeAgentAction(action);
        } catch (actionErr) {
          consecutiveFailures += 1;
          lastFailedSignature = actionSig;
          const errMsg = classifyActionError(actionErr?.message || 'Action failed.');
          actionHistoryRef.current = [
            ...actionHistoryRef.current.slice(-19),
            { step, action: toHistoryAction(action), error: errMsg }
          ];
          pushStep('error', step, `Retry ${consecutiveFailures}/3: ${errMsg}`);
          if (consecutiveFailures >= 3) {
            finishAssistantTurn({
              status: 'error',
              content: `Stopped after 3 consecutive failures (${errMsg}). Send a follow-up to continue.`
            });
            break;
          }
          continue;
        }

        consecutiveFailures = 0;
        lastFailedSignature = '';
        if (actionSig && action.type !== 'scroll' && action.type !== 'wait' && actionSig === lastSuccessSignature) {
          consecutiveSameSuccess += 1;
        } else {
          lastSuccessSignature = actionSig;
          consecutiveSameSuccess = 1;
        }
        setLiveRun(prev => ({ ...(prev || {}), phase: 'verify', step, maxSteps: MAX_AGENT_STEPS, steps: [...collectedSteps] }));
        actionHistoryRef.current = [
          ...actionHistoryRef.current.slice(-19),
          { step, action: toHistoryAction(action, Boolean(result?.isPassword)), result: result.summary }
        ];
        if (result.scraped) {
          latestScraped = result.scraped;
        }
        pushStep('act', step, result.summary);

        if (step === MAX_AGENT_STEPS) {
          finishAssistantTurn({
            status: 'stopped',
            content: `Reached ${MAX_AGENT_STEPS} autonomous steps. Send a follow-up like "continue" if you want me to keep going.`
          });
        }
      }
    } catch (err) {
      if (err?.name !== 'AbortError' && !cancelledRef.current) {
        finishAssistantTurn({
          status: 'error',
          content: `Something went wrong: ${err.message}`
        });
      }
    } finally {
      abortRef.current = null;
      setLiveRun(null);
      setIsRunning(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendMessage(prompt);
  };

  const handleTextareaKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage(prompt);
    }
  };

  const phaseSteps = [
    { id: 'observe', label: 'Observe', icon: Eye },
    { id: 'reason', label: 'Reason', icon: Brain },
    { id: 'act', label: 'Act', icon: MousePointer },
    { id: 'verify', label: 'Verify', icon: CheckCircle2 }
  ];

  const showPhaseBar = isRunning || messages.length > 0;

  const quickActions = [
    {
      id: 'summarize',
      icon: FileText,
      title: 'Summarize this page',
      subtitle: hasWebPage ? 'Get key takeaways from the active tab' : 'Open a webpage first to use this action',
      disabled: !hasWebPage,
      onClick: () => sendMessage('Summarize what is on the current page clearly with key takeaways.')
    },
    {
      id: 'extract',
      icon: Table,
      title: 'Extract page data',
      subtitle: hasWebPage ? 'Pull headings, tables, and links' : 'Open a webpage first to use this action',
      disabled: !hasWebPage,
      onClick: () => sendMessage('Scrape the main headings, tables, and links from this page in markdown format.')
    },
    {
      id: 'search',
      icon: Compass,
      title: 'Search & compare',
      subtitle: 'Research a topic across the web',
      disabled: false,
      onClick: () => {
        setPrompt('Search and compare ');
        window.setTimeout(() => textareaRef.current?.focus(), 20);
      }
    },
    {
      id: 'youtube',
      icon: PlayCircle,
      title: 'Play music on YouTube',
      subtitle: 'Find and start a video automatically',
      disabled: false,
      onClick: () => sendMessage('Open YouTube, search for lofi hip hop beats, and play a video.')
    }
  ];

  const handleResetWidth = () => {
    const reset = clampPanelWidth(DEFAULT_PANEL_WIDTH);
    setPanelWidth(reset);
    try {
      localStorage.setItem(PANEL_WIDTH_STORAGE_KEY, String(reset));
    } catch {}
  };

  return (
    <>
      {/* Transparent overlay during drag so Electron webview doesn't swallow mousemove/mouseup */}
      {isResizing && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            cursor: 'ew-resize'
          }}
        />
      )}

      <div
        style={{
          width: `${panelWidth}px`,
          minWidth: `${MIN_PANEL_WIDTH}px`,
          maxWidth: '65vw',
          flexShrink: 0,
          position: 'relative',
          height: '100%',
          background: 'var(--bg-surface)',
          borderLeft: '1px solid var(--border-medium)',
          display: 'flex',
          flexDirection: 'column',
          zIndex: 50,
          boxShadow: '-6px 0 24px rgba(0, 0, 0, 0.25)',
          userSelect: 'none'
        }}
        className="animate-fade-in"
      >
        {/* Left-edge drag resize handle */}
        <div
          onMouseDown={(e) => {
            e.preventDefault();
            setIsResizing(true);
          }}
          onDoubleClick={handleResetWidth}
          onMouseEnter={() => setIsHandleHovered(true)}
          onMouseLeave={() => setIsHandleHovered(false)}
          title="Drag to resize Co-Pilot (double-click to reset)"
          style={{
            position: 'absolute',
            left: '-3px',
            top: 0,
            bottom: 0,
            width: '7px',
            cursor: 'ew-resize',
            zIndex: 60,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
        >
          <div
            style={{
              width: '2px',
              height: isResizing || isHandleHovered ? '100%' : '0%',
              background: 'var(--accent-primary)',
              opacity: isResizing ? 0.9 : isHandleHovered ? 0.65 : 0,
              transition: 'opacity 0.15s ease, height 0.15s ease'
            }}
          />
        </div>
      {/* Header */}
      <div
        style={{
          padding: '12px 14px',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'var(--bg-chrome)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
          <div
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '10px',
              background: 'linear-gradient(135deg, #6366f1, #7c3aed)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff',
              flexShrink: 0,
              boxShadow: '0 2px 10px rgba(99, 102, 241, 0.35)'
            }}
          >
            <Sparkles size={16} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '13.5px', fontWeight: 700, color: 'var(--text-primary)' }}>
                Nexus Co-Pilot
              </span>
              <span
                style={{
                  fontSize: '10px',
                  fontWeight: 600,
                  color: isAiReady ? '#10b981' : '#f59e0b',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '2px 7px',
                  borderRadius: '999px',
                  background: isAiReady ? 'rgba(16, 185, 129, 0.12)' : 'rgba(245, 158, 11, 0.14)',
                  border: `1px solid ${isAiReady ? 'rgba(16, 185, 129, 0.25)' : 'rgba(245, 158, 11, 0.25)'}`
                }}
              >
                <span style={{ width: '5px', height: '5px', borderRadius: '50%', background: isAiReady ? '#10b981' : '#f59e0b' }} />
                {aiStatusLabel}
              </span>
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '1px' }}>
              {isIncognitoWindow ? 'Incognito • Chat not saved' : 'Ask, browse, automate & extract'}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '2px', flexShrink: 0 }}>
          <button
            className="btn-icon"
            onClick={handleNewChat}
            title="New chat"
            style={{ width: '28px', height: '28px' }}
          >
            <Plus size={15} />
          </button>
          {!isIncognitoWindow && (
            <button
              className="btn-icon"
              onClick={() => {
                setShowHistory(v => {
                  const next = !v;
                  if (next) fetchAndMergeChats();
                  return next;
                });
              }}
              title="Saved chat history"
              style={{
                width: '28px',
                height: '28px',
                background: showHistory ? 'var(--bg-surface-elevated)' : 'transparent',
                color: showHistory ? 'var(--accent-primary)' : 'var(--text-secondary)'
              }}
            >
              <History size={15} />
            </button>
          )}
          <button
            className="btn-icon"
            onClick={handleClearCurrent}
            title="Clear / delete conversation"
            style={{ width: '28px', height: '28px' }}
          >
            <Trash2 size={14} />
          </button>
          <button
            className="btn-icon"
            onClick={() => setIsSidePanelOpen(false)}
            title="Close panel"
            style={{ width: '28px', height: '28px' }}
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {/* Active Page Context Bar */}
      <div
        style={{
          padding: '9px 14px',
          background: 'var(--bg-surface)',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          gap: '10px'
        }}
      >
        <div
          style={{
            width: '28px',
            height: '28px',
            borderRadius: '8px',
            background: 'rgba(99, 102, 241, 0.1)',
            border: '1px solid rgba(99, 102, 241, 0.2)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--accent-primary)',
            flexShrink: 0
          }}
        >
          <Globe size={14} />
        </div>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div
            style={{
              fontSize: '12px',
              fontWeight: 600,
              color: 'var(--text-primary)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis'
            }}
            title={activeTab?.title || 'New Tab'}
          >
            {activeTab?.title || 'New Tab'}
          </div>
          <div
            style={{
              fontSize: '11px',
              color: 'var(--text-muted)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis'
            }}
          >
            {extractDomain(activeTab?.url)}
          </div>
        </div>
        {!isIncognitoWindow && (
          <button
            type="button"
            onClick={() => {
              fetchAndMergeChats();
              setShowHistory(v => !v);
            }}
            style={{
              fontSize: '10.5px',
              fontWeight: 600,
              color: showHistory ? 'var(--accent-primary)' : 'var(--text-secondary)',
              background: 'var(--bg-surface-elevated)',
              padding: '3px 8px',
              borderRadius: '999px',
              border: '1px solid var(--border-subtle)',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              flexShrink: 0
            }}
            title="Open saved chat history"
          >
            <History size={11} />
            <span>{chats.length > 0 ? `Chats (${chats.length})` : 'Chats'}</span>
          </button>
        )}
      </div>

      {/* Horizontal ReAct Phase Pills Bar (shown during runs or active conversation) */}
      {showPhaseBar && !showHistory && (
        <div
          style={{
            padding: '8px 12px',
            borderBottom: '1px solid var(--border-subtle)',
            background: 'var(--bg-chrome)',
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
            gap: '6px'
          }}
        >
          {phaseSteps.map(p => {
            const Icon = p.icon;
            const active = isRunning && liveRun?.phase === p.id;
            return (
              <div
                key={p.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '5px',
                  padding: '6px 6px',
                  borderRadius: '8px',
                  fontSize: '11px',
                  fontWeight: 600,
                  background: active ? 'var(--accent-primary)' : 'var(--bg-surface-elevated)',
                  color: active ? '#ffffff' : 'var(--text-secondary)',
                  border: active ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                  boxShadow: active ? '0 2px 10px var(--accent-glow)' : 'none',
                  transition: 'all 0.2s ease'
                }}
              >
                <Icon size={12} />
                <span>{p.label}</span>
              </div>
            );
          })}
        </div>
      )}

      {/* Saved Chat History Drawer */}
      {showHistory && !isIncognitoWindow ? (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', background: 'var(--bg-surface)' }}>
          <div style={{ padding: '12px 14px', borderBottom: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--text-primary)' }}>
                Saved Conversations
              </span>
              <button
                type="button"
                onClick={handleNewChat}
                className="btn-primary"
                style={{ padding: '5px 10px', fontSize: '11px', borderRadius: '8px' }}
              >
                <Plus size={12} />
                New Chat
              </button>
            </div>
            <div style={{ position: 'relative' }}>
              <Search size={13} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                type="text"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="Search past chats..."
                className="input-field"
                style={{ paddingLeft: '30px', paddingTop: '6px', paddingBottom: '6px', fontSize: '12px' }}
              />
            </div>
          </div>

          <div style={{ flex: 1, overflowY: 'auto', padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {filteredChats.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '32px 16px', color: 'var(--text-muted)', fontSize: '12px' }}>
                <MessageSquare size={26} style={{ opacity: 0.4, marginBottom: '8px' }} />
                <div>{chats.length === 0 ? 'No saved conversations yet.' : 'No matching chats found.'}</div>
              </div>
            ) : (
              filteredChats.map(chat => {
                const isActive = chat.id === activeChatId;
                return (
                  <div
                    key={chat.id}
                    onClick={() => editingChatId !== chat.id && selectChat(chat.id)}
                    style={{
                      padding: '10px 11px',
                      borderRadius: '10px',
                      cursor: 'pointer',
                      background: isActive ? 'rgba(99, 102, 241, 0.14)' : 'var(--bg-card)',
                      border: isActive ? '1px solid rgba(99, 102, 241, 0.4)' : '1px solid var(--border-subtle)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '4px'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                      {editingChatId === chat.id ? (
                        <input
                          type="text"
                          value={editingTitle}
                          onChange={(e) => setEditingTitle(e.target.value)}
                          onBlur={() => handleCommitRename(chat.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleCommitRename(chat.id);
                            if (e.key === 'Escape') setEditingChatId(null);
                          }}
                          onClick={(e) => e.stopPropagation()}
                          autoFocus
                          className="input-field"
                          style={{ padding: '2px 6px', fontSize: '12px' }}
                        />
                      ) : (
                        <span
                          style={{
                            fontSize: '12.5px',
                            fontWeight: 600,
                            color: 'var(--text-primary)',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                            flex: 1
                          }}
                        >
                          {chat.title || 'New Chat'}
                        </span>
                      )}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '2px', flexShrink: 0 }}>
                        <button
                          type="button"
                          onClick={(e) => handleStartRename(chat, e)}
                          title="Rename chat"
                          className="btn-icon"
                          style={{ width: '22px', height: '22px' }}
                        >
                          <Pencil size={11} />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleDeleteChat(chat.id, e)}
                          title="Delete chat"
                          className="btn-icon"
                          style={{ width: '22px', height: '22px', color: '#f87171' }}
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                    </div>
                    {chat.last_message && (
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {chat.last_message}
                      </div>
                    )}
                    <div style={{ fontSize: '10px', color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between' }}>
                      <span>{chat.message_count ? `${chat.message_count} messages` : 'Saved thread'}</span>
                      <span>{formatRelativeDate(chat.updated_at || chat.created_at)}</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : (
        /* Main Stream */
        <div
          style={{
            flex: 1,
            padding: '14px',
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
            userSelect: 'text'
          }}
        >
          {/* Empty Welcome State matching screenshot */}
          {messages.length === 0 && !isRunning && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div
                style={{
                  padding: '14px 16px',
                  borderRadius: '14px',
                  background: 'rgba(99, 102, 241, 0.1)',
                  border: '1px solid rgba(99, 102, 241, 0.35)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '7px'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '7px', fontSize: '13.5px', fontWeight: 700, color: 'var(--text-primary)' }}>
                  <Sparkles size={15} style={{ color: 'var(--accent-primary)' }} />
                  <span>How can I help you browse?</span>
                </div>
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  I can navigate sites, fill forms, summarize pages, play media, and extract structured data. Pick a quick action or paste your own prompt below.
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div
                  style={{
                    fontSize: '10.5px',
                    fontWeight: 700,
                    color: 'var(--text-muted)',
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em'
                  }}
                >
                  Try Asking Co-Pilot
                </div>

                {quickActions.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={item.disabled}
                      onClick={item.onClick}
                      style={{
                        textAlign: 'left',
                        padding: '11px 12px',
                        borderRadius: '12px',
                        background: 'var(--bg-card)',
                        border: '1px solid var(--border-subtle)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '11px',
                        cursor: item.disabled ? 'not-allowed' : 'pointer',
                        opacity: item.disabled ? 0.58 : 1,
                        transition: 'border-color 0.15s ease, background 0.15s ease'
                      }}
                    >
                      <div
                        style={{
                          width: '30px',
                          height: '30px',
                          borderRadius: '8px',
                          background: 'rgba(99, 102, 241, 0.1)',
                          border: '1px solid rgba(99, 102, 241, 0.2)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: 'var(--accent-primary)',
                          flexShrink: 0
                        }}
                      >
                        <Icon size={15} />
                      </div>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--text-primary)' }}>
                          {item.title}
                        </div>
                        <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '1px' }}>
                          {item.subtitle}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {loadingChat && (
                <div style={{ textAlign: 'center', padding: '8px', fontSize: '11.5px', color: 'var(--text-muted)' }}>
                  Loading conversation...
                </div>
              )}

              {!isIncognitoWindow && chats.length > 0 && !loadingChat && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span
                      style={{
                        fontSize: '10.5px',
                        fontWeight: 700,
                        color: 'var(--text-muted)',
                        textTransform: 'uppercase',
                        letterSpacing: '0.05em'
                      }}
                    >
                      Recent Chats
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        fetchAndMergeChats();
                        setShowHistory(true);
                      }}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: 'var(--accent-primary)',
                        fontSize: '11px',
                        fontWeight: 600,
                        cursor: 'pointer'
                      }}
                    >
                      View all ({chats.length})
                    </button>
                  </div>
                  {chats.slice(0, 3).map(chat => (
                    <button
                      key={chat.id}
                      type="button"
                      onClick={() => selectChat(chat.id)}
                      style={{
                        textAlign: 'left',
                        padding: '9px 11px',
                        borderRadius: '10px',
                        background: 'var(--bg-card)',
                        border: '1px solid var(--border-subtle)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                        cursor: 'pointer'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flex: 1 }}>
                        <MessageSquare size={13} style={{ color: 'var(--accent-primary)', flexShrink: 0 }} />
                        <span style={{ fontSize: '12px', fontWeight: 500, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {chat.title || 'New Chat'}
                        </span>
                      </div>
                      <span style={{ fontSize: '10px', color: 'var(--text-muted)', flexShrink: 0 }}>
                        {formatRelativeDate(chat.updated_at || chat.created_at)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Messages */}
          {messages.map((msg) => {
            if (msg.role === 'user') {
              return (
                <div key={msg.id} style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '5px' }}>
                  <div
                    style={{
                      maxWidth: '90%',
                      padding: '11px 14px',
                      borderRadius: '14px',
                      background: 'rgba(99, 102, 241, 0.2)',
                      border: '1px solid rgba(99, 102, 241, 0.38)',
                      color: 'var(--text-primary)',
                      fontSize: '13px',
                      lineHeight: 1.5,
                      whiteSpace: 'pre-wrap',
                      wordBreak: 'break-word',
                      userSelect: 'text'
                    }}
                  >
                    {msg.content}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                      {formatTime(msg.created_at)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyText(msg.content, msg.id)}
                      style={{
                        background: 'var(--bg-surface-elevated)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: '7px',
                        padding: '3px 8px',
                        fontSize: '11px',
                        fontWeight: 500,
                        color: copiedId === msg.id ? '#10b981' : 'var(--text-secondary)',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px'
                      }}
                    >
                      {copiedId === msg.id ? <Check size={11} /> : <Copy size={11} />}
                      <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReusePrompt(msg.content)}
                      style={{
                        background: 'var(--bg-surface-elevated)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: '7px',
                        padding: '3px 8px',
                        fontSize: '11px',
                        fontWeight: 500,
                        color: 'var(--text-secondary)',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px'
                      }}
                    >
                      <CornerUpLeft size={11} />
                      <span>Reuse</span>
                    </button>
                  </div>
                </div>
              );
            }

            const isPaused = msg.status === 'paused';
            const isError = msg.status === 'error';
            const isStopped = msg.status === 'stopped';
            const stepsCount = Array.isArray(msg.steps) ? msg.steps.length : 0;
            const stepsOpen = Boolean(expandedSteps[msg.id]);

            return (
              <div
                key={msg.id}
                style={{
                  alignSelf: 'stretch',
                  padding: '12px 13px',
                  borderRadius: '14px',
                  background: isPaused
                    ? 'rgba(245, 158, 11, 0.08)'
                    : isError
                      ? 'rgba(239, 68, 68, 0.07)'
                      : 'var(--bg-card)',
                  border: isPaused
                    ? '1px solid rgba(245, 158, 11, 0.35)'
                    : isError
                      ? '1px solid rgba(239, 68, 68, 0.3)'
                      : '1px solid var(--border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px'
                }}
              >
                {/* Co-Pilot Card Header */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div
                      style={{
                        width: '24px',
                        height: '24px',
                        borderRadius: '7px',
                        background: 'linear-gradient(135deg, #6366f1, #7c3aed)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#ffffff',
                        flexShrink: 0
                      }}
                    >
                      <Sparkles size={12} />
                    </div>
                    <span style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--text-primary)' }}>
                      {isPaused ? `Co-Pilot • Action Needed` : 'Co-Pilot'}
                    </span>
                    {isStopped && (
                      <span style={{ fontSize: '10px', fontWeight: 600, color: '#f59e0b', background: 'rgba(245, 158, 11, 0.12)', padding: '1px 6px', borderRadius: '999px' }}>
                        Stopped
                      </span>
                    )}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                      {formatTime(msg.created_at)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyText(msg.content, msg.id)}
                      title="Copy response"
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: copiedId === msg.id ? '#10b981' : 'var(--text-muted)',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        padding: '2px'
                      }}
                    >
                      {copiedId === msg.id ? <Check size={12} /> : <Copy size={12} />}
                    </button>
                  </div>
                </div>

                {/* Inner Collapsible Steps Accordion matching Photo 2 */}
                {stepsCount > 0 && (
                  <div
                    style={{
                      borderRadius: '10px',
                      background: 'var(--bg-surface)',
                      border: '1px solid var(--border-subtle)',
                      overflow: 'hidden'
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedSteps(prev => ({ ...prev, [msg.id]: !prev[msg.id] }))}
                      style={{
                        width: '100%',
                        padding: '8px 10px',
                        background: 'transparent',
                        border: 'none',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        color: 'var(--text-primary)',
                        fontSize: '11.5px',
                        fontWeight: 600,
                        cursor: 'pointer'
                      }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                        {stepsOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                        <span>
                          {isError ? 'Stopped' : isStopped ? 'Cancelled' : 'Completed'} • {stepsCount} {stepsCount === 1 ? 'step' : 'steps'}
                        </span>
                      </span>
                      <MoreHorizontal size={14} style={{ color: 'var(--text-muted)' }} />
                    </button>

                    {stepsOpen && (
                      <div
                        style={{
                          padding: '6px 10px 10px 10px',
                          borderTop: '1px solid var(--border-subtle)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '6px'
                        }}
                      >
                        {msg.steps.map((s, sIdx) => (
                          <div
                            key={sIdx}
                            style={{
                              display: 'flex',
                              alignItems: 'flex-start',
                              gap: '8px',
                              fontSize: '11.5px',
                              lineHeight: 1.45,
                              wordBreak: 'break-word'
                            }}
                          >
                            <span
                              style={{
                                width: '6px',
                                height: '6px',
                                borderRadius: '50%',
                                background: getStepDotColor(s.phase),
                                marginTop: '6px',
                                flexShrink: 0
                              }}
                            />
                            <div style={{ flex: 1 }}>
                              <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                                {getStepLabel(s)}:{' '}
                              </span>
                              <span style={{ color: 'var(--text-secondary)' }}>
                                {s.summary}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Assistant Answer */}
                <div style={{ color: isError ? '#f87171' : 'var(--text-primary)' }}>
                  <CoPilotMessageText text={msg.content} onOpenUrl={(url) => addTab({ url })} />
                </div>

                {/* Quick Resume for Auth / CAPTCHA Pause */}
                {isPaused && (msg.pause_reason === 'auth' || msg.pause_reason === 'captcha' || msg.pause_reason === 'sensitive') && !isRunning && (
                  <button
                    type="button"
                    onClick={() => sendMessage("I've completed that step on the page, please continue.")}
                    style={{
                      alignSelf: 'flex-start',
                      padding: '6px 11px',
                      borderRadius: '8px',
                      background: 'rgba(245, 158, 11, 0.16)',
                      border: '1px solid rgba(245, 158, 11, 0.4)',
                      color: '#d97706',
                      fontSize: '11.5px',
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px'
                    }}
                  >
                    <span>I&apos;m done — Continue</span>
                    <ArrowRight size={12} />
                  </button>
                )}

                {/* Scraped Data Card */}
                {msg.scraped && (
                  <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '8px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '5px' }}>
                      <span style={{ fontSize: '10.5px', fontWeight: 600, color: 'var(--text-muted)' }}>
                        Extracted {msg.scraped.format.toUpperCase()}
                      </span>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button
                          type="button"
                          onClick={() => handleCopyText(msg.scraped.formatted, msg.id, 'scrape')}
                          style={{
                            background: 'var(--bg-surface-elevated)',
                            border: '1px solid var(--border-subtle)',
                            borderRadius: '5px',
                            padding: '2px 7px',
                            fontSize: '10.5px',
                            color: 'var(--text-primary)',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px'
                          }}
                        >
                          <Copy size={11} />
                          {copiedScrapeId === msg.id ? 'Copied' : 'Copy'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadScrape(msg.scraped)}
                          style={{
                            background: 'var(--bg-surface-elevated)',
                            border: '1px solid var(--border-subtle)',
                            borderRadius: '5px',
                            padding: '2px 7px',
                            fontSize: '10.5px',
                            color: 'var(--text-primary)',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px'
                          }}
                        >
                          <Download size={11} />
                          Save
                        </button>
                      </div>
                    </div>
                    <pre
                      style={{
                        margin: 0,
                        maxHeight: '160px',
                        overflow: 'auto',
                        padding: '8px',
                        borderRadius: '8px',
                        background: 'var(--bg-base)',
                        border: '1px solid var(--border-subtle)',
                        fontFamily: 'var(--font-mono)',
                        fontSize: '10.5px',
                        color: 'var(--text-secondary)',
                        whiteSpace: 'pre-wrap',
                        wordBreak: 'break-word'
                      }}
                    >
                      {msg.scraped.formatted}
                    </pre>
                  </div>
                )}
              </div>
            );
          })}

          {/* Live Working Co-Pilot Card matching Photo 2 */}
          {isRunning && liveRun && (
            <div
              style={{
                alignSelf: 'stretch',
                padding: '12px 13px',
                borderRadius: '14px',
                background: 'var(--bg-card)',
                border: '1px solid var(--border-subtle)',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <div
                    style={{
                      width: '24px',
                      height: '24px',
                      borderRadius: '7px',
                      background: 'linear-gradient(135deg, #6366f1, #7c3aed)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#ffffff'
                    }}
                  >
                    <Sparkles size={12} className="animate-glow" />
                  </div>
                  <span style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--text-primary)' }}>
                    Co-Pilot
                  </span>
                </div>
                <span style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                  {formatTime(liveRun.startedAt)}
                </span>
              </div>

              <div
                style={{
                  borderRadius: '10px',
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border-subtle)',
                  overflow: 'hidden'
                }}
              >
                <button
                  type="button"
                  onClick={() => setLiveRun(prev => prev ? { ...prev, expanded: !prev.expanded } : prev)}
                  style={{
                    width: '100%',
                    padding: '8px 10px',
                    background: 'transparent',
                    border: 'none',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    color: 'var(--text-primary)',
                    fontSize: '11.5px',
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    {liveRun.expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                    <span>Working • Step {liveRun.step} {liveRun.phase === 'act' ? 'action' : liveRun.phase}</span>
                  </span>
                  <MoreHorizontal size={14} style={{ color: 'var(--accent-primary)' }} />
                </button>

                {liveRun.expanded && (
                  <div
                    style={{
                      padding: '6px 10px 10px 10px',
                      borderTop: '1px solid var(--border-subtle)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '6px'
                    }}
                  >
                    {liveRun.steps.length === 0 ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '11.5px', color: 'var(--text-secondary)' }}>
                        <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#6366f1' }} />
                        <span>Inspecting active viewport...</span>
                      </div>
                    ) : (
                      liveRun.steps.map((s, sIdx) => (
                        <div
                          key={sIdx}
                          style={{
                            display: 'flex',
                            alignItems: 'flex-start',
                            gap: '8px',
                            fontSize: '11.5px',
                            lineHeight: 1.45,
                            wordBreak: 'break-word'
                          }}
                        >
                          <span
                            style={{
                              width: '6px',
                              height: '6px',
                              borderRadius: '50%',
                              background: getStepDotColor(s.phase),
                              marginTop: '6px',
                              flexShrink: 0
                            }}
                          />
                          <div style={{ flex: 1 }}>
                            <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                              {getStepLabel(s)}:{' '}
                            </span>
                            <span style={{ color: 'var(--text-secondary)' }}>
                              {s.summary}
                            </span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>
      )}

      {/* Composer Box matching Photos 1 & 2 */}
      <div
        style={{
          padding: '10px 12px 12px 12px',
          borderTop: '1px solid var(--border-subtle)',
          background: 'var(--bg-chrome)'
        }}
      >
        <form
          onSubmit={handleSubmit}
          style={{
            borderRadius: '14px',
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-medium)',
            padding: '8px 10px',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px'
          }}
        >
          <textarea
            ref={textareaRef}
            rows={2}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={handleTextareaKeyDown}
            placeholder={
              pausedGoalRef.current
                ? 'Reply to continue...'
                : 'Ask Co-Pilot or paste a prompt (Shift+Enter for new line)...'
            }
            style={{
              width: '100%',
              background: 'transparent',
              border: 'none',
              outline: 'none',
              color: 'var(--text-primary)',
              fontFamily: 'var(--font-sans)',
              fontSize: '12.5px',
              lineHeight: 1.45,
              resize: 'none',
              minHeight: '38px',
              maxHeight: '108px',
              userSelect: 'text'
            }}
            disabled={isRunning}
          />

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
            <button
              type="button"
              onClick={handlePasteClipboard}
              disabled={isRunning}
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--text-muted)',
                fontSize: '11.5px',
                fontWeight: 500,
                cursor: isRunning ? 'not-allowed' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '3px 4px',
                borderRadius: '6px'
              }}
              title="Paste from clipboard"
            >
              <Clipboard size={12} />
              <span>Paste</span>
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  fontSize: '11px',
                  color: 'var(--text-muted)'
                }}
                title="Pauses automatically for logins, OTPs & payments"
              >
                <ShieldCheck size={12} style={{ color: '#f59e0b' }} />
                <span>Safe pause</span>
              </span>

              {isRunning ? (
                <button
                  type="button"
                  onClick={handleStop}
                  style={{
                    background: '#e11d48',
                    border: 'none',
                    color: '#ffffff',
                    borderRadius: '9px',
                    padding: '6px 12px',
                    fontSize: '12px',
                    fontWeight: 600,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    cursor: 'pointer'
                  }}
                >
                  <Square size={12} />
                  <span>Stop</span>
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!prompt.trim()}
                  style={{
                    background: 'var(--accent-primary)',
                    border: 'none',
                    color: '#ffffff',
                    borderRadius: '9px',
                    padding: '6px 13px',
                    fontSize: '12px',
                    fontWeight: 600,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    cursor: !prompt.trim() ? 'not-allowed' : 'pointer',
                    opacity: !prompt.trim() ? 0.45 : 1
                  }}
                >
                  <Send size={12} />
                  <span>Send</span>
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
    </>
  );
}
