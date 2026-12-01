import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { api } from '../services/api';
import {
  waitForWebviewDomReady,
  waitForWebviewRef,
  loadWebviewUrlAndWait,
  settleAfterInteraction,
  observeWebview,
  clickInWebview,
  typeInWebview,
  scrollWebview,
  playMediaInWebview,
  scrapeWebview
} from '../services/browserAgent';

const BrowserContext = createContext(null);

export const SEARCH_ENGINES = {
  google: { name: 'Google', queryUrl: 'https://www.google.com/search?q=', icon: 'google' },
  duckduckgo: { name: 'DuckDuckGo', queryUrl: 'https://duckduckgo.com/?q=', icon: 'shield' },
  bing: { name: 'Microsoft Bing', queryUrl: 'https://www.bing.com/search?q=', icon: 'globe' },
  ecosia: { name: 'Ecosia', queryUrl: 'https://www.ecosia.org/search?q=', icon: 'leaf' }
};

export function BrowserProvider({ children }) {
  // Parse query parameters (supports multi-profile window isolation and incognito window)
  const urlParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
  const isIncognitoWindow = urlParams.get('incognito') === 'true';
  const profileIdFromUrl = urlParams.get('profileId');
  const profileNameFromUrl = urlParams.get('profileName');

  // Profiles & Auth
  const [profiles, setProfiles] = useState([]);
  const [activeProfileId, setActiveProfileId] = useState(profileIdFromUrl || null);
  const [user, setUser] = useState(null);

  // Settings
  const [settings, setSettings] = useState({
    search_engine: 'google',
    home_page_url: 'about:blank',
    startup_behavior: 'newtab',
    theme: isIncognitoWindow ? 'incognito' : 'dark',
    bookmarks_bar_visible: true,
    do_not_track: true,
    clear_cache_on_exit: false,
    ai_sidepanel_enabled: true,
    gemini_api_key: ''
  });

  // Bookmarks, Shortcuts & History
  const [bookmarks, setBookmarks] = useState([]);
  const [shortcuts, setShortcuts] = useState([]);
  const [history, setHistory] = useState([]);

  // Closed Tabs Stack for Ctrl+Shift+T
  const [closedTabsStack, setClosedTabsStack] = useState([]);

  // Find in page & Zoom states
  const [isFindOpen, setIsFindOpen] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(0);

  // Downloads state
  const [downloads, setDownloads] = useState(() => {
    if (isIncognitoWindow) return [];
    try {
      const saved = localStorage.getItem('ai_browser_downloads');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [isDownloadsOpen, setIsDownloadsOpen] = useState(false);

  // Modals & Panels
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isBookmarksOpen, setIsBookmarksOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isSidePanelOpen, setIsSidePanelOpen] = useState(false);
  const [isAuthOpen, setIsAuthOpen] = useState(false);

  // Tabs state - In Incognito window, all tabs are incognito tabs
  const [tabs, setTabs] = useState([
    {
      id: 'tab-1',
      title: isIncognitoWindow ? 'Incognito Tab' : 'New Tab',
      url: 'about:blank',
      favicon: '',
      isLoading: false,
      canGoBack: false,
      canGoForward: false,
      isIncognito: isIncognitoWindow
    }
  ]);
  const [activeTabId, setActiveTabId] = useState('tab-1');

  // References to webview DOM elements and latest tab refs for multi-step agent actions
  const webviewRefs = useRef({});
  const tabsRef = useRef(tabs);
  const activeTabIdRef = useRef(activeTabId);

  useEffect(() => {
    tabsRef.current = tabs;
  }, [tabs]);

  useEffect(() => {
    activeTabIdRef.current = activeTabId;
  }, [activeTabId]);

  // Active Tab object
  const activeTab = tabs.find(t => t.id === activeTabId) || tabs[0];

  // Apply theme to DOM
  useEffect(() => {
    const currentTheme = isIncognitoWindow ? 'incognito' : (settings.theme || 'dark');
    document.documentElement.setAttribute('data-theme', currentTheme);
  }, [settings.theme, isIncognitoWindow]);

  // Sync window document title (Strictly NO profile for private tab or incognito window)
  useEffect(() => {
    if (isIncognitoWindow || activeTab?.isIncognito) {
      document.title = 'AI-Browser (Incognito)';
      return;
    }
    const prof = profiles.find(p => p.id === activeProfileId);
    if (prof) {
      document.title = `AI-Browser - ${prof.name}`;
    } else {
      document.title = 'AI-Browser';
    }
  }, [activeProfileId, profiles, isIncognitoWindow, activeTab?.isIncognito]);

  // Persist downloads to localStorage (strictly excluded for incognito)
  useEffect(() => {
    if (isIncognitoWindow) return;
    try {
      localStorage.setItem('ai_browser_downloads', JSON.stringify(downloads.slice(0, 100)));
    } catch (e) {
      console.warn('Failed to save downloads to localStorage', e);
    }
  }, [downloads, isIncognitoWindow]);

  // Listen for Electron download events
  useEffect(() => {
    if (!window.electronAPI?.onDownloadStarted) return;

    const unsubStart = window.electronAPI.onDownloadStarted((item) => {
      setDownloads(prev => {
        const idx = prev.findIndex(d => d.id === item.id);
        if (idx !== -1) {
          const updated = [...prev];
          updated[idx] = { ...updated[idx], ...item };
          return updated;
        }
        return [item, ...prev];
      });
      setIsDownloadsOpen(true);
    });

    const unsubProgress = window.electronAPI.onDownloadProgress((item) => {
      setDownloads(prev => {
        const idx = prev.findIndex(d => d.id === item.id);
        if (idx !== -1) {
          const updated = [...prev];
          updated[idx] = { ...updated[idx], ...item };
          return updated;
        }
        return [item, ...prev];
      });
    });

    const unsubDone = window.electronAPI.onDownloadCompleted((item) => {
      setDownloads(prev => {
        const idx = prev.findIndex(d => d.id === item.id);
        if (idx !== -1) {
          const updated = [...prev];
          updated[idx] = { ...updated[idx], ...item };
          return updated;
        }
        return [item, ...prev];
      });
    });

    return () => {
      unsubStart?.();
      unsubProgress?.();
      unsubDone?.();
    };
  }, []);

  // Listen for new tab creation from main process (e.g. Gmail account switching, target=_blank links)
  useEffect(() => {
    if (!window.electronAPI?.onOpenTab) return;
    let lastUrl = '';
    let lastTime = 0;
    const unsub = window.electronAPI.onOpenTab(({ url, isIncognito }) => {
      if (url) {
        const now = Date.now();
        if (url === lastUrl && now - lastTime < 500) return;
        lastUrl = url;
        lastTime = now;
        addTab({ url, isIncognito: isIncognitoWindow || !!isIncognito });
      }
    });
    return () => unsub?.();
  }, [isIncognitoWindow]);

  // Reload user data function (profiles, bookmarks, history, settings) scoped to active user
  const reloadUserData = useCallback(async () => {
    if (isIncognitoWindow) return;
    try {
      const profRes = await api.getProfiles().catch(() => null);
      let resolvedProfileId = profileIdFromUrl || '00000000-0000-0000-0000-000000000001';

      if (profRes?.data && profRes.data.length > 0) {
        setProfiles(profRes.data);
        if (profileIdFromUrl) {
          const match = profRes.data.find(p => p.id === profileIdFromUrl);
          if (match) resolvedProfileId = match.id;
        } else {
          const activeProf = profRes.data.find(p => p.is_active) || profRes.data[0];
          if (activeProf) resolvedProfileId = activeProf.id;
        }
      } else {
        const fallbackProfile = {
          id: resolvedProfileId,
          name: profileNameFromUrl || 'Default',
          is_active: true
        };
        setProfiles([fallbackProfile]);
      }

      setActiveProfileId(resolvedProfileId);

      const [setRes, bkmRes, hisRes, scRes] = await Promise.allSettled([
        api.getSettings(resolvedProfileId),
        api.getBookmarks(resolvedProfileId),
        api.getHistory(resolvedProfileId),
        api.getShortcuts(resolvedProfileId)
      ]);

      if (setRes.status === 'fulfilled' && setRes.value?.data) {
        setSettings(prev => ({
          ...prev,
          ...setRes.value.data,
          theme: isIncognitoWindow ? 'incognito' : (setRes.value.data.theme || 'dark')
        }));
      }
      if (bkmRes.status === 'fulfilled' && bkmRes.value?.data) {
        setBookmarks(bkmRes.value.data);
      } else {
        setBookmarks([]);
      }
      if (hisRes.status === 'fulfilled' && hisRes.value?.data) {
        setHistory(hisRes.value.data);
      } else {
        setHistory([]);
      }
      if (scRes.status === 'fulfilled' && scRes.value?.data) {
        setShortcuts(scRes.value.data);
      } else {
        setShortcuts([]);
      }
    } catch (err) {
      console.warn('Data reload error:', err);
    }
  }, [isIncognitoWindow, profileIdFromUrl, profileNameFromUrl]);

  // Check active user session on startup
  useEffect(() => {
    const token = api.getToken();
    if (token) {
      api.getCurrentUser()
        .then(res => {
          if (res?.success && res.user) {
            setUser(res.user);
          } else {
            api.logout();
            setUser(null);
          }
        })
        .catch(() => {
          api.logout();
          setUser(null);
        });
    }
  }, []);

  // Initial load and reload on active user session change
  useEffect(() => {
    // Private / Incognito window must NOT have any profile attached!
    if (isIncognitoWindow) {
      setActiveProfileId(null);
      setProfiles([]);
      setBookmarks([]);
      setHistory([]);
      setShortcuts([]);
      setSettings(prev => ({
        ...prev,
        theme: 'incognito'
      }));
      return;
    }

    reloadUserData();
  }, [isIncognitoWindow, user, reloadUserData]);

  const signOut = () => {
    api.logout();
    setUser(null);
  };

  // Format search or URL
  const formatUrlOrQuery = (input, engine = settings.search_engine) => {
    if (!input || input.trim() === '' || input === 'about:blank') {
      return 'about:blank';
    }
    const clean = input.trim();
    if (/^(https?|file|ftp):\/\//i.test(clean)) {
      return clean;
    }
    if (/^[a-zA-Z0-9-]+(\.[a-zA-Z]{2,})+(:\d+)?(\/.*)?$/i.test(clean) || /^localhost(:\d+)?(\/.*)?$/i.test(clean)) {
      return `https://${clean}`;
    }
    const engineConfig = SEARCH_ENGINES[engine] || SEARCH_ENGINES.google;
    return `${engineConfig.queryUrl}${encodeURIComponent(clean)}`;
  };

  // Open separate incognito browser window
  const openIncognitoBrowser = () => {
    if (window.electronAPI?.openIncognitoWindow) {
      window.electronAPI.openIncognitoWindow();
    } else {
      window.open(window.location.origin + '?incognito=true', '_blank', 'width=1280,height=840');
    }
  };

  // Open separate profile browser window (Chrome-style window isolation)
  const openProfileInSeparateBrowser = async (profileId, profileName) => {
    if (window.electronAPI?.openProfileWindow) {
      return await window.electronAPI.openProfileWindow(profileId, profileName);
    } else {
      const url = `${window.location.origin}?profileId=${encodeURIComponent(profileId)}&profileName=${encodeURIComponent(profileName || '')}`;
      window.open(url, `_blank_profile_${profileId}`, 'width=1280,height=840');
      return { success: true };
    }
  };

  // Toggle Theme (Dark <-> Light <-> Cyber)
  const toggleTheme = () => {
    if (isIncognitoWindow) return; // Incognito stays stealth purple
    const nextTheme = settings.theme === 'dark' ? 'light' : settings.theme === 'light' ? 'cyber' : 'dark';
    saveSettings({ theme: nextTheme });
  };

  // Tab operations
  const addTab = (options = {}) => {
    const newId = 'tab-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
    const isIncog = isIncognitoWindow || !!options.isIncognito;
    const newTab = {
      id: newId,
      title: isIncog ? 'Incognito Tab' : 'New Tab',
      url: options.url || 'about:blank',
      favicon: '',
      isLoading: Boolean(options.url && options.url !== 'about:blank'),
      canGoBack: false,
      canGoForward: false,
      isIncognito: isIncog
    };
    setTabs(prev => {
      const next = [...prev, newTab];
      tabsRef.current = next;
      return next;
    });
    activeTabIdRef.current = newId;
    setActiveTabId(newId);
    return newId;
  };

  const closeTab = (idToClose, e) => {
    if (e) e.stopPropagation();
    const tabToClose = tabs.find(t => t.id === idToClose);
    if (tabToClose && tabToClose.url && !tabToClose.url.startsWith('about:')) {
      setClosedTabsStack(prev => [
        ...prev.slice(-25),
        { url: tabToClose.url, title: tabToClose.title, isIncognito: tabToClose.isIncognito }
      ]);
    }

    if (webviewRefs.current[idToClose]) {
      delete webviewRefs.current[idToClose];
    }

    // If closing the last remaining tab in this window, quit / close browser window (Chrome behavior)
    if (tabs.length <= 1) {
      if (window.electronAPI?.closeWindow) {
        window.electronAPI.closeWindow();
      } else {
        window.close();
      }
      return;
    }

    setTabs(prev => {
      const filtered = prev.filter(t => t.id !== idToClose);
      if (filtered.length === 0) {
        if (window.electronAPI?.closeWindow) {
          window.electronAPI.closeWindow();
        } else {
          window.close();
        }
        return prev;
      }
      tabsRef.current = filtered;
      if (activeTabIdRef.current === idToClose) {
        const closedIndex = prev.findIndex(t => t.id === idToClose);
        const nextActive = filtered[Math.max(0, closedIndex - 1)];
        activeTabIdRef.current = nextActive.id;
        setActiveTabId(nextActive.id);
      }
      return filtered;
    });
  };

  const updateTab = (id, partial) => {
    setTabs(prev => {
      const next = prev.map(t => (t.id === id ? { ...t, ...partial } : t));
      tabsRef.current = next;
      return next;
    });
  };

  const navigateTo = (url, tabId = activeTabId) => {
    const targetUrl = formatUrlOrQuery(url);
    updateTab(tabId, { url: targetUrl, isLoading: targetUrl !== 'about:blank', loadError: null });

    const webview = webviewRefs.current[tabId];
    if (webview && targetUrl !== 'about:blank') {
      try {
        const p = webview.loadURL(targetUrl);
        if (p && typeof p.catch === 'function') {
          p.catch((err) => {
            // ERR_ABORTED (-3) happens normally when navigations are redirected (e.g. Google Auth / Gemini)
            if (err?.errno === -3 || err?.code === 'ERR_ABORTED' || err?.message?.includes('-3')) {
              return;
            }
            console.warn('Navigation loadURL error:', err);
          });
        }
      } catch (err) {
        if (!err?.message?.includes('-3')) {
          console.warn('Navigation error:', err);
        }
      }
    }
  };

  const navigateAndWaitForReady = async (targetUrl, { newTab = false } = {}) => {
    const currentTabId = activeTabIdRef.current;
    const currentTab = tabsRef.current.find(t => t.id === currentTabId);

    if (newTab || !currentTab) {
      const createdTabId = addTab({
        url: targetUrl,
        isIncognito: Boolean(currentTab?.isIncognito)
      });
      const createdWebview = await waitForWebviewRef(webviewRefs, createdTabId);
      await waitForWebviewDomReady(createdWebview);
      await new Promise(resolve => window.setTimeout(resolve, 350));
      return {
        tabId: createdTabId,
        url: createdWebview.getURL?.() || targetUrl,
        title: createdWebview.getTitle?.() || targetUrl
      };
    }

    const existingWebview = webviewRefs.current[currentTabId];
    updateTab(currentTabId, existingWebview
      ? { isLoading: true, loadError: null }
      : { url: targetUrl, isLoading: true, loadError: null });

    const webview = existingWebview || await waitForWebviewRef(webviewRefs, currentTabId);
    if (existingWebview) {
      await loadWebviewUrlAndWait(webview, targetUrl);
    } else {
      await waitForWebviewDomReady(webview);
      await new Promise(resolve => window.setTimeout(resolve, 350));
    }

    return {
      tabId: currentTabId,
      url: webview.getURL?.() || targetUrl,
      title: webview.getTitle?.() || targetUrl
    };
  };

  const getActiveReadyWebview = async () => {
    const tabId = activeTabIdRef.current;
    const currentTab = tabsRef.current.find(t => t.id === tabId);
    if (!currentTab || !currentTab.url || currentTab.url === 'about:blank') {
      throw new Error('No web page is loaded in the active tab yet.');
    }
    const webview = webviewRefs.current[tabId] || await waitForWebviewRef(webviewRefs, tabId);
    await waitForWebviewDomReady(webview);
    return { tabId, webview, currentTab };
  };

  const observeBrowserState = async () => {
    const currentTabs = tabsRef.current;
    const currentActiveId = activeTabIdRef.current;
    const currentActive = currentTabs.find(t => t.id === currentActiveId) || currentTabs[0];
    const webview = webviewRefs.current[currentActiveId];

    let dom = null;
    if (webview && currentActive?.url && !currentActive.url.startsWith('about:')) {
      try {
        if (webview.dataset.agentDomReady !== 'true') {
          await waitForWebviewDomReady(webview, 6000);
        }
        dom = await observeWebview(webview);
      } catch {
        dom = null;
      }
    }

    return {
      activeTab: currentActive
        ? {
            id: currentActive.id,
            title: dom?.title || currentActive.title,
            url: dom?.url || currentActive.url,
            isLoading: Boolean(currentActive.isLoading),
            isIncognito: Boolean(currentActive.isIncognito)
          }
        : null,
      tabs: currentTabs.map(t => ({
        id: t.id,
        title: t.title,
        url: t.url,
        isActive: t.id === currentActiveId
      })),
      dom
    };
  };

  const executeAgentAction = async (action) => {
    if (!action || typeof action.type !== 'string') {
      throw new Error('Invalid agent action.');
    }

    switch (action.type) {
      case 'navigate': {
        const nav = await navigateAndWaitForReady(action.url, { newTab: Boolean(action.newTab) });
        return { summary: `Navigated to ${nav.title} (${nav.url}).` };
      }

      case 'search_web': {
        const engineKey = action.engine && SEARCH_ENGINES[action.engine]
          ? action.engine
          : (SEARCH_ENGINES[settings.search_engine] ? settings.search_engine : 'google');
        const engine = SEARCH_ENGINES[engineKey];
        const searchUrl = `${engine.queryUrl}${encodeURIComponent(action.query)}`;
        const nav = await navigateAndWaitForReady(searchUrl, { newTab: Boolean(action.newTab) });
        return { summary: `Searched ${engine.name} for "${action.query}" (${nav.url}).` };
      }

      case 'click': {
        const { webview } = await getActiveReadyWebview();
        const res = await clickInWebview(webview, action);
        return {
          summary: `Clicked "${res.label || 'element'}"${res.href ? ` (${res.href})` : ''}.`
        };
      }

      case 'type': {
        const { webview } = await getActiveReadyWebview();
        const res = await typeInWebview(webview, action);
        return {
          summary: `Typed "${action.text}" into ${res.tag}${res.submitted ? ' and submitted' : ''}.`
        };
      }

      case 'scroll': {
        const { webview } = await getActiveReadyWebview();
        const res = await scrollWebview(webview, action);
        return {
          summary: `Scrolled ${action.direction} (scrollY: ${res.scrollY}/${res.scrollHeight}).`
        };
      }

      case 'wait': {
        const ms = action.ms || 1200;
        await new Promise(resolve => window.setTimeout(resolve, ms));
        return { summary: `Waited ${ms}ms.` };
      }

      case 'tab': {
        const currentTabs = tabsRef.current;
        const currentActiveId = activeTabIdRef.current;
        if (action.operation === 'new') {
          if (action.url) {
            const nav = await navigateAndWaitForReady(action.url, { newTab: true });
            return { summary: `Opened new tab at ${nav.url}.` };
          }
          const createdId = addTab({ isIncognito: Boolean(activeTab?.isIncognito) });
          return { summary: `Opened new blank tab (${createdId}).` };
        }
        if (action.operation === 'switch') {
          const target = currentTabs.find(t => t.id === action.tabId);
          if (!target) throw new Error(`Tab "${action.tabId}" was not found.`);
          activeTabIdRef.current = target.id;
          setActiveTabId(target.id);
          return { summary: `Switched to tab "${target.title}".` };
        }
        if (action.operation === 'close') {
          if (currentTabs.length <= 1) {
            throw new Error('Cannot close the last remaining browser tab.');
          }
          const targetId = action.tabId && currentTabs.some(t => t.id === action.tabId)
            ? action.tabId
            : currentActiveId;
          closeTab(targetId);
          return { summary: `Closed tab ${targetId}.` };
        }
        if (action.operation === 'back') {
          const webview = webviewRefs.current[currentActiveId];
          if (!webview || !webview.canGoBack?.()) {
            throw new Error('Cannot go back in the active tab.');
          }
          webview.goBack();
          await settleAfterInteraction(webview);
          return { summary: 'Navigated back.' };
        }
        if (action.operation === 'forward') {
          const webview = webviewRefs.current[currentActiveId];
          if (!webview || !webview.canGoForward?.()) {
            throw new Error('Cannot go forward in the active tab.');
          }
          webview.goForward();
          await settleAfterInteraction(webview);
          return { summary: 'Navigated forward.' };
        }
        if (action.operation === 'reload') {
          const webview = webviewRefs.current[currentActiveId];
          if (!webview) throw new Error('No active webview to reload.');
          reloadTab(currentActiveId);
          await settleAfterInteraction(webview, 8000);
          return { summary: 'Reloaded active tab.' };
        }
        throw new Error(`Unsupported tab operation: ${action.operation}`);
      }

      case 'play_media': {
        const { webview } = await getActiveReadyWebview();
        const res = await playMediaInWebview(webview, action);
        return { summary: `Playing media on "${res.title || 'active page'}".` };
      }

      case 'scrape': {
        const { webview } = await getActiveReadyWebview();
        const scraped = await scrapeWebview(webview, action);
        const headingCount = scraped.raw?.headings?.length ?? 0;
        const tableCount = scraped.raw?.tables?.length ?? 0;
        const linkCount = scraped.raw?.links?.length ?? 0;
        return {
          summary: `Scraped page as ${scraped.format.toUpperCase()} (${scraped.mode}): ${headingCount} headings, ${tableCount} tables, ${linkCount} links.`,
          scraped
        };
      }

      default:
        throw new Error(`Unsupported action type: ${action.type}`);
    }
  };

  const reloadTab = (tabId = activeTabId, ignoreCache = false) => {
    updateTab(tabId, { isLoading: true, loadError: null });
    const webview = webviewRefs.current[tabId];
    if (webview) {
      try {
        if (ignoreCache && typeof webview.reloadIgnoringCache === 'function') {
          webview.reloadIgnoringCache();
        } else {
          const p = webview.reload();
          if (p && typeof p.catch === 'function') {
            p.catch((err) => {
              if (err?.errno === -3 || err?.message?.includes('-3')) return;
              console.warn('Reload error:', err);
            });
          }
        }
      } catch (err) {
        if (!err?.message?.includes('-3')) {
          console.warn('Reload error:', err);
        }
      }
    }
  };

  const stopTabLoading = (tabId = activeTabId) => {
    const webview = webviewRefs.current[tabId];
    if (webview && typeof webview.stop === 'function') {
      try {
        webview.stop();
      } catch {}
    }
    updateTab(tabId, { isLoading: false });
  };

  const reopenLastClosedTab = () => {
    if (closedTabsStack.length === 0) return;
    const lastTab = closedTabsStack[closedTabsStack.length - 1];
    setClosedTabsStack(prev => prev.slice(0, -1));
    addTab({ url: lastTab.url, isIncognito: lastTab.isIncognito });
  };

  const switchNextTab = () => {
    if (tabs.length <= 1) return;
    const currentIdx = tabs.findIndex(t => t.id === activeTabId);
    const nextIdx = (currentIdx + 1) % tabs.length;
    setActiveTabId(tabs[nextIdx].id);
  };

  const switchPrevTab = () => {
    if (tabs.length <= 1) return;
    const currentIdx = tabs.findIndex(t => t.id === activeTabId);
    const prevIdx = (currentIdx - 1 + tabs.length) % tabs.length;
    setActiveTabId(tabs[prevIdx].id);
  };

  const jumpToTab = (index) => {
    if (index >= 0 && index < tabs.length) {
      setActiveTabId(tabs[index].id);
    }
  };

  const jumpToLastTab = () => {
    if (tabs.length > 0) {
      setActiveTabId(tabs[tabs.length - 1].id);
    }
  };

  const openNewWindow = () => {
    if (window.electronAPI?.openNewWindow) {
      window.electronAPI.openNewWindow();
    } else {
      window.open(window.location.origin, '_blank', 'width=1280,height=840');
    }
  };

  const closeCurrentWindow = () => {
    if (window.electronAPI?.closeWindow) {
      window.electronAPI.closeWindow();
    } else {
      window.close();
    }
  };

  const minimizeCurrentWindow = () => {
    window.electronAPI?.minimizeWindow?.();
  };

  const quitApp = () => {
    if (window.electronAPI?.quitApp) {
      window.electronAPI.quitApp();
    }
  };

  const zoomIn = () => {
    const next = Math.min(zoomLevel + 1, 5);
    setZoomLevel(next);
    window.electronAPI?.setZoomLevel?.(next);
  };

  const zoomOut = () => {
    const next = Math.max(zoomLevel - 1, -5);
    setZoomLevel(next);
    window.electronAPI?.setZoomLevel?.(next);
  };

  const zoomReset = () => {
    setZoomLevel(0);
    window.electronAPI?.setZoomLevel?.(0);
  };

  const toggleBookmarksBar = () => {
    saveSettings({ bookmarks_bar_visible: !settings.bookmarks_bar_visible });
  };

  const bookmarkAllOpenTabs = async () => {
    if (isIncognitoWindow || activeTab?.isIncognito) return;
    for (const t of tabs) {
      if (t.url && !t.url.startsWith('about:')) {
        await addBookmark({
          title: t.title || t.url,
          url: t.url,
          favicon_url: t.favicon || ''
        });
      }
    }
  };

  const toggleDevTools = () => {
    const webview = webviewRefs.current[activeTabId];
    if (webview && typeof webview.toggleDevTools === 'function') {
      webview.toggleDevTools();
    } else {
      window.electronAPI?.openDevTools?.();
    }
  };

  const openConsole = () => {
    const webview = webviewRefs.current[activeTabId];
    if (webview && typeof webview.openDevTools === 'function') {
      webview.openDevTools();
    } else {
      window.electronAPI?.openDevTools?.();
    }
  };

  const inspectElement = (x, y) => {
    const webview = webviewRefs.current[activeTabId];
    if (webview) {
      // inspectElement(x, y) opens DevTools and highlights the element at those coords —
      // falls back to openDevTools if the method isn't available (e.g. older Electron builds)
      if (typeof webview.inspectElement === 'function' && x != null && y != null) {
        webview.inspectElement(x, y);
      } else if (typeof webview.openDevTools === 'function') {
        webview.openDevTools({ mode: 'right' });
      } else {
        window.electronAPI?.openDevTools?.();
      }
    } else {
      window.electronAPI?.openDevTools?.();
    }
  };

  const viewSource = () => {
    if (!activeTab || !activeTab.url || activeTab.url.startsWith('about:')) return;
    const cleanUrl = activeTab.url.startsWith('view-source:') ? activeTab.url : `view-source:${activeTab.url}`;
    addTab({ url: cleanUrl });
  };

  const printActivePage = () => {
    const webview = webviewRefs.current[activeTabId];
    if (webview && typeof webview.print === 'function') {
      try {
        webview.print();
        return;
      } catch {}
    }
    window.electronAPI?.printPage?.();
  };

  const saveActivePage = () => {
    const webview = webviewRefs.current[activeTabId];
    if (webview && activeTab?.url && !activeTab.url.startsWith('about:')) {
      try {
        webview.downloadURL(activeTab.url);
      } catch {
        const a = document.createElement('a');
        a.href = activeTab.url;
        a.download = activeTab.title || 'page.html';
        a.click();
      }
    }
  };

  const goBack = (tabId = activeTabId) => {
    const webview = webviewRefs.current[tabId];
    if (webview && webview.canGoBack()) {
      webview.goBack();
    }
  };

  const goForward = (tabId = activeTabId) => {
    const webview = webviewRefs.current[tabId];
    if (webview && webview.canGoForward()) {
      webview.goForward();
    }
  };

  const goHome = (tabId = activeTabId) => {
    navigateTo(settings.home_page_url || 'about:blank', tabId);
  };

  // Browser Keyboard Shortcuts (Comprehensive Windows/Linux & macOS suite)
  useEffect(() => {
    function handleKeyDown(e) {
      const isMac = navigator.platform.includes('Mac');
      const ctrlOrCmd = isMac ? e.metaKey : e.ctrlKey;
      const isInputFocused =
        ['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName) ||
        document.activeElement?.isContentEditable;

      // TAB & WINDOW MANAGEMENT
      // 1. Open a new tab: Ctrl+T | Cmd+T
      if (ctrlOrCmd && !e.shiftKey && e.key.toLowerCase() === 't') {
        e.preventDefault();
        addTab();
      }
      // 2. Close the current tab: Ctrl+W | Cmd+W
      else if (ctrlOrCmd && !e.shiftKey && e.key.toLowerCase() === 'w') {
        e.preventDefault();
        if (tabs.length > 0) closeTab(activeTabId);
      }
      // 3. Reopen the last closed tab: Ctrl+Shift+T | Cmd+Shift+T
      else if (ctrlOrCmd && e.shiftKey && e.key.toLowerCase() === 't') {
        e.preventDefault();
        reopenLastClosedTab();
      }
      // 4. Switch to next tab: Ctrl+Tab | Ctrl+PgDn | Cmd+Option+Right
      else if (
        (e.ctrlKey && !e.shiftKey && e.key === 'Tab') ||
        (e.ctrlKey && e.key === 'PageDown') ||
        (isMac && e.metaKey && e.altKey && e.key === 'ArrowRight')
      ) {
        e.preventDefault();
        switchNextTab();
      }
      // 5. Switch to previous tab: Ctrl+Shift+Tab | Ctrl+PgUp | Cmd+Option+Left
      else if (
        (e.ctrlKey && e.shiftKey && e.key === 'Tab') ||
        (e.ctrlKey && e.key === 'PageUp') ||
        (isMac && e.metaKey && e.altKey && e.key === 'ArrowLeft')
      ) {
        e.preventDefault();
        switchPrevTab();
      }
      // 6. Jump to specific tab (1-8): Ctrl+1..8 | Cmd+1..8
      else if (ctrlOrCmd && !e.shiftKey && /^[1-8]$/.test(e.key)) {
        e.preventDefault();
        jumpToTab(parseInt(e.key, 10) - 1);
      }
      // 7. Jump to last tab: Ctrl+9 | Cmd+9
      else if (ctrlOrCmd && !e.shiftKey && e.key === '9') {
        e.preventDefault();
        jumpToLastTab();
      }
      // 8. Open a new window: Ctrl+N | Cmd+N
      else if (ctrlOrCmd && !e.shiftKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        openNewWindow();
      }
      // 9. Open an Incognito / Private window: Ctrl+Shift+N | Cmd+Shift+N (Firefox: Cmd+Shift+P)
      else if (ctrlOrCmd && e.shiftKey && (e.key.toLowerCase() === 'n' || e.key.toLowerCase() === 'p')) {
        e.preventDefault();
        openIncognitoBrowser();
      }
      // 10. Close current window: Ctrl+Shift+W | Cmd+Shift+W (or Alt+F4)
      else if ((ctrlOrCmd && e.shiftKey && e.key.toLowerCase() === 'w') || (e.altKey && e.key === 'F4')) {
        e.preventDefault();
        closeCurrentWindow();
      }
      // 11. Minimize current window: Cmd+M (macOS)
      else if (isMac && e.metaKey && !e.shiftKey && e.key.toLowerCase() === 'm') {
        e.preventDefault();
        minimizeCurrentWindow();
      }
      // 12. Quit browser completely: Ctrl+Shift+Q | Cmd+Q
      else if ((ctrlOrCmd && e.shiftKey && e.key.toLowerCase() === 'q') || (isMac && e.metaKey && !e.shiftKey && e.key.toLowerCase() === 'q')) {
        e.preventDefault();
        quitApp();
      }

      // ADDRESS BAR & SEARCH
      // 13. Highlight address bar: Ctrl+L | Alt+D | F6 | Cmd+L
      else if ((ctrlOrCmd && !e.shiftKey && e.key.toLowerCase() === 'l') || (e.altKey && e.key.toLowerCase() === 'd') || e.key === 'F6') {
        e.preventDefault();
        const omnibox = document.querySelector('input[type="text"].no-drag');
        if (omnibox) {
          omnibox.focus();
          omnibox.select();
        }
      }
      // 14. Open search in address bar: Ctrl+K | Ctrl+E | Cmd+K
      else if (ctrlOrCmd && !e.shiftKey && (e.key.toLowerCase() === 'k' || e.key.toLowerCase() === 'e')) {
        e.preventDefault();
        const omnibox = document.querySelector('input[type="text"].no-drag');
        if (omnibox) {
          omnibox.focus();
          omnibox.select();
        }
      }
      // 15. Find text on current page: Ctrl+F | Cmd+F
      else if (ctrlOrCmd && !e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setIsFindOpen(true);
      }

      // PAGE NAVIGATION & SCROLLING
      // 16. Go back one page: Alt+Left | Cmd+Left | Cmd+[
      else if ((e.altKey && e.key === 'ArrowLeft') || (isMac && e.metaKey && (e.key === 'ArrowLeft' || e.key === '['))) {
        e.preventDefault();
        goBack();
      }
      // 17. Go forward one page: Alt+Right | Cmd+Right | Cmd+]
      else if ((e.altKey && e.key === 'ArrowRight') || (isMac && e.metaKey && (e.key === 'ArrowRight' || e.key === ']'))) {
        e.preventDefault();
        goForward();
      }
      // 18. Hard reload (ignore cache): Ctrl+F5 | Ctrl+Shift+R | Cmd+Shift+R
      else if ((ctrlOrCmd && e.shiftKey && e.key.toLowerCase() === 'r') || (ctrlOrCmd && e.key === 'F5')) {
        e.preventDefault();
        reloadTab(activeTabId, true);
      }
      // 19. Reload current page: F5 | Ctrl+R | Cmd+R
      else if ((ctrlOrCmd && !e.shiftKey && e.key.toLowerCase() === 'r') || e.key === 'F5') {
        e.preventDefault();
        reloadTab(activeTabId, false);
      }
      // 20. Stop loading: Esc
      else if (e.key === 'Escape') {
        if (activeTab?.isLoading) {
          e.preventDefault();
          stopTabLoading(activeTabId);
        }
        if (isFindOpen) {
          setIsFindOpen(false);
          const webview = webviewRefs.current[activeTabId];
          webview?.stopFindInPage?.('clearSelection');
        }
      }
      // 21. Scrolling: Space / Shift+Space / Home / End (when not inside an input)
      else if (!isInputFocused) {
        const webview = webviewRefs.current[activeTabId];
        if (e.key === ' ' && !e.shiftKey) {
          e.preventDefault();
          webview?.executeJavaScript?.('window.scrollBy({ top: window.innerHeight * 0.85, behavior: "smooth" })');
        } else if (e.key === ' ' && e.shiftKey) {
          e.preventDefault();
          webview?.executeJavaScript?.('window.scrollBy({ top: -window.innerHeight * 0.85, behavior: "smooth" })');
        } else if (e.key === 'Home' || (isMac && e.metaKey && e.key === 'ArrowUp')) {
          e.preventDefault();
          webview?.executeJavaScript?.('window.scrollTo({ top: 0, behavior: "smooth" })');
        } else if (e.key === 'End' || (isMac && e.metaKey && e.key === 'ArrowDown')) {
          e.preventDefault();
          webview?.executeJavaScript?.('window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" })');
        }
      }

      // BROWSER FEATURES, BOOKMARKS & ZOOM
      // 22. Bookmark current page: Ctrl+D | Cmd+D
      if (ctrlOrCmd && !e.shiftKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        if (activeTab && activeTab.url !== 'about:blank') {
          toggleBookmark(activeTab.url, activeTab.title, activeTab.favicon);
        }
      }
      // 23. Bookmark all open tabs: Ctrl+Shift+D | Cmd+Shift+D
      else if (ctrlOrCmd && e.shiftKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        bookmarkAllOpenTabs();
      }
      // 24. Show / hide Bookmarks bar: Ctrl+Shift+B | Cmd+Shift+B
      else if (ctrlOrCmd && e.shiftKey && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        toggleBookmarksBar();
      }
      // 25. Open Bookmark Manager: Ctrl+Shift+O | Cmd+Option+B
      else if ((ctrlOrCmd && e.shiftKey && e.key.toLowerCase() === 'o') || (isMac && e.metaKey && e.altKey && e.key.toLowerCase() === 'b')) {
        e.preventDefault();
        setIsBookmarksOpen(true);
      }
      // 26. Open History: Ctrl+H | Cmd+Y (Firefox: Cmd+Shift+H)
      else if ((ctrlOrCmd && !e.shiftKey && e.key.toLowerCase() === 'h') || (isMac && e.metaKey && e.key.toLowerCase() === 'y') || (isMac && e.metaKey && e.shiftKey && e.key.toLowerCase() === 'h')) {
        e.preventDefault();
        setIsHistoryOpen(true);
      }
      // 27. Open Downloads: Ctrl+J | Cmd+Shift+J (Safari/Firefox: Cmd+J)
      else if ((ctrlOrCmd && !e.shiftKey && e.key.toLowerCase() === 'j') || (isMac && e.metaKey && e.shiftKey && e.key.toLowerCase() === 'j')) {
        e.preventDefault();
        setIsDownloadsOpen(prev => !prev);
      }
      // 28. Open Clear Browsing Data dialog: Ctrl+Shift+Delete | Cmd+Shift+Delete
      else if (ctrlOrCmd && e.shiftKey && (e.key === 'Delete' || e.key === 'Backspace')) {
        e.preventDefault();
        setIsSettingsOpen(true);
      }
      // 29. Zoom In: Ctrl + + / Ctrl + = / Ctrl + NumpadAdd
      else if (ctrlOrCmd && (e.key === '+' || e.key === '=' || e.key === 'Add')) {
        e.preventDefault();
        zoomIn();
      }
      // 30. Zoom Out: Ctrl + - / Ctrl + _ / Ctrl + NumpadSubtract
      else if (ctrlOrCmd && (e.key === '-' || e.key === '_' || e.key === 'Subtract')) {
        e.preventDefault();
        zoomOut();
      }
      // 31. Reset Zoom: Ctrl + 0 / Ctrl + Numpad0
      else if (ctrlOrCmd && (e.key === '0' || e.key === 'Numpad0')) {
        e.preventDefault();
        zoomReset();
      }
      // 32. Toggle Fullscreen: F11 | Ctrl+Cmd+F
      else if (e.key === 'F11' || (isMac && e.ctrlKey && e.metaKey && e.key.toLowerCase() === 'f')) {
        e.preventDefault();
        window.electronAPI?.toggleFullscreen?.();
      }
      // 33. Print current page: Ctrl+P | Cmd+P
      else if (ctrlOrCmd && !e.shiftKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        printActivePage();
      }
      // 34. Save current page: Ctrl+S | Cmd+S
      else if (ctrlOrCmd && !e.shiftKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        saveActivePage();
      }

      // DEVELOPER TOOLS
      // 35. Developer Tools: F12 | Ctrl+Shift+I | Cmd+Option+I
      else if (e.key === 'F12' || (ctrlOrCmd && e.shiftKey && e.key.toLowerCase() === 'i') || (isMac && e.metaKey && e.altKey && e.key.toLowerCase() === 'i')) {
        e.preventDefault();
        toggleDevTools();
      }
      // 36. Inspect Element: Ctrl+Shift+C | Cmd+Shift+C
      else if (ctrlOrCmd && e.shiftKey && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        inspectElement();
      }
      // 37. JavaScript Console: Ctrl+Shift+J | Cmd+Option+J
      else if ((ctrlOrCmd && e.shiftKey && e.key.toLowerCase() === 'j') || (isMac && e.metaKey && e.altKey && e.key.toLowerCase() === 'j')) {
        e.preventDefault();
        openConsole();
      }
      // 38. View Page Source: Ctrl+U | Cmd+Option+U
      else if (ctrlOrCmd && !e.shiftKey && e.key.toLowerCase() === 'u') {
        e.preventDefault();
        viewSource();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [tabs, activeTabId, closedTabsStack, isFindOpen, zoomLevel, settings.bookmarks_bar_visible]);

  // History operations (strictly disabled in incognito)
  const logHistory = async (url, title, favicon) => {
    if (isIncognitoWindow || activeTab?.isIncognito || !url || url === 'about:blank') return;
    try {
      const res = await api.addHistory({
        url,
        title: title || url,
        favicon_url: favicon || '',
        profile_id: activeProfileId
      });
      if (res?.data) {
        setHistory(prev => [res.data, ...prev.slice(0, 199)]);
      }
    } catch (err) {
      console.warn('Failed to log history:', err);
    }
  };

  const removeHistoryItem = async (id) => {
    setHistory(prev => prev.filter(h => h.id !== id));
    try {
      await api.deleteHistory(id);
    } catch (err) {
      console.warn('Failed to delete history item:', err);
    }
  };

  const clearAllHistory = async () => {
    setHistory([]);
    try {
      await api.clearHistory(activeProfileId);
    } catch (err) {
      console.warn('Failed to clear history:', err);
    }
  };

  // Bookmarks operations
  const isBookmarked = (url) => {
    return bookmarks.some(b => b.url === url);
  };

  const toggleBookmark = async (tab = activeTab) => {
    if (!tab || !tab.url || tab.url === 'about:blank') return;
    const existing = bookmarks.find(b => b.url === tab.url);
    if (existing) {
      await deleteBookmark(existing.id);
    } else {
      await addBookmark({
        title: tab.title || tab.url,
        url: tab.url,
        favicon_url: tab.favicon || '',
        profile_id: activeProfileId
      });
    }
  };

  const addBookmark = async (data) => {
    const payload = { ...data, profile_id: activeProfileId };
    try {
      const res = await api.addBookmark(payload);
      if (res?.data) {
        setBookmarks(prev => [...prev, res.data]);
        return res.data;
      }
    } catch (err) {
      console.warn('Failed to add bookmark:', err);
      // Local fallback
      const fallback = { id: 'bm-' + Date.now(), ...payload };
      setBookmarks(prev => [...prev, fallback]);
      return fallback;
    }
  };

  const updateBookmark = async (id, updates) => {
    setBookmarks(prev => prev.map(b => (b.id === id ? { ...b, ...updates } : b)));
    try {
      await api.updateBookmark(id, updates);
    } catch (err) {
      console.warn('Failed to update bookmark:', err);
    }
  };

  const deleteBookmark = async (id) => {
    setBookmarks(prev => prev.filter(b => b.id !== id));
    try {
      await api.deleteBookmark(id);
    } catch (err) {
      console.warn('Failed to remove bookmark:', err);
    }
  };

  // Dynamic Shortcuts Operations
  const addShortcut = async (data) => {
    const payload = { ...data, profile_id: activeProfileId };
    try {
      const res = await api.addShortcut(payload);
      if (res?.data) {
        setShortcuts(prev => [...prev, res.data]);
        return res.data;
      }
    } catch (err) {
      console.warn('Failed to add shortcut:', err);
      const fallback = { id: 'sc-' + Date.now(), ...payload };
      setShortcuts(prev => [...prev, fallback]);
      return fallback;
    }
  };

  const updateShortcut = async (id, updates) => {
    setShortcuts(prev => prev.map(s => (s.id === id ? { ...s, ...updates } : s)));
    try {
      await api.updateShortcut(id, updates);
    } catch (err) {
      console.warn('Failed to update shortcut:', err);
    }
  };

  const deleteShortcut = async (id) => {
    setShortcuts(prev => prev.filter(s => s.id !== id));
    try {
      await api.deleteShortcut(id);
    } catch (err) {
      console.warn('Failed to delete shortcut:', err);
    }
  };

  // Settings update
  const saveSettings = async (newSettings) => {
    const updated = { ...settings, ...newSettings };
    setSettings(updated);
    try {
      await api.updateSettings(activeProfileId, updated);
    } catch (err) {
      console.warn('Failed to save settings:', err);
    }
  };

  // Dynamic Profile operations (Strictly disabled in private tab / incognito window)
  const changeProfile = async (id, openSeparate = true) => {
    if (isIncognitoWindow || activeTab?.isIncognito) {
      console.warn('Private tabs and incognito windows have no profile');
      return;
    }
    if (id === activeProfileId) return;

    const target = profiles.find(p => p.id === id);
    if (openSeparate && target) {
      await openProfileInSeparateBrowser(target.id, target.name);
      return;
    }

    // In-place switch fallback
    setActiveProfileId(id);
    setProfiles(prev => prev.map(p => ({ ...p, is_active: p.id === id })));
    try {
      await api.switchProfile(id);
      // Reload bookmarks, shortcuts, history, settings for the new profile
      const [bkmRes, scRes, hisRes, setRes] = await Promise.allSettled([
        api.getBookmarks(id),
        api.getShortcuts(id),
        api.getHistory(id),
        api.getSettings(id)
      ]);
      if (bkmRes.status === 'fulfilled' && bkmRes.value?.data) setBookmarks(bkmRes.value.data);
      if (scRes.status === 'fulfilled' && scRes.value?.data) setShortcuts(scRes.value.data);
      if (hisRes.status === 'fulfilled' && hisRes.value?.data) setHistory(hisRes.value.data);
      if (setRes.status === 'fulfilled' && setRes.value?.data) {
        setSettings(prev => ({
          ...prev,
          ...setRes.value.data,
          theme: isIncognitoWindow ? 'incognito' : (setRes.value.data.theme || 'dark')
        }));
      }
    } catch (err) {
      console.warn('Profile switch warning:', err);
    }
  };

  const createNewProfile = async (name, avatar_url = '') => {
    if (isIncognitoWindow || activeTab?.isIncognito) {
      console.warn('Cannot create profile in private browsing');
      return;
    }
    try {
      const res = await api.createProfile(name, avatar_url);
      if (res?.data) {
        setProfiles(prev => [...prev, res.data]);
        // Chrome behavior: Every newly created profile opens in its own separate browser window!
        await openProfileInSeparateBrowser(res.data.id, res.data.name);
        return res.data;
      }
    } catch (err) {
      console.warn('Profile create error:', err);
    }
  };

  const updateProfile = async (id, data) => {
    setProfiles(prev => prev.map(p => (p.id === id ? { ...p, ...data } : p)));
    try {
      await api.updateProfile(id, data);
    } catch (err) {
      console.warn('Profile update error:', err);
    }
  };

  const deleteProfile = async (id) => {
    if (profiles.length <= 1) {
      throw new Error('Cannot delete the only remaining profile');
    }
    try {
      const res = await api.deleteProfile(id);
      setProfiles(prev => prev.filter(p => p.id !== id));
      if (activeProfileId === id) {
        const nextId = res?.activeProfileId || profiles.find(p => p.id !== id)?.id;
        if (nextId) await changeProfile(nextId);
      }
    } catch (err) {
      console.warn('Profile delete error:', err);
      throw err;
    }
  };

  // Clear cache via Electron API
  const clearBrowsingCache = async (options = { cache: true, cookies: true, storage: true }) => {
    if (window.electronAPI?.clearCache) {
      return await window.electronAPI.clearCache({ ...options, profileId: activeProfileId });
    }
    return { success: true, message: 'Web storage cleared' };
  };

  // Download Actions
  const pauseDownload = async (id) => {
    if (window.electronAPI?.pauseDownload) {
      await window.electronAPI.pauseDownload(id);
      setDownloads(prev => prev.map(d => (d.id === id ? { ...d, isPaused: true } : d)));
    }
  };

  const resumeDownload = async (id) => {
    if (window.electronAPI?.resumeDownload) {
      await window.electronAPI.resumeDownload(id);
      setDownloads(prev => prev.map(d => (d.id === id ? { ...d, isPaused: false } : d)));
    }
  };

  const cancelDownload = async (id) => {
    if (window.electronAPI?.cancelDownload) {
      await window.electronAPI.cancelDownload(id);
      setDownloads(prev => prev.map(d => (d.id === id ? { ...d, state: 'cancelled' } : d)));
    }
  };

  const openDownloadedFile = async (filePath) => {
    if (window.electronAPI?.openDownloadedFile) {
      return await window.electronAPI.openDownloadedFile(filePath);
    }
  };

  const showInFolder = async (filePath) => {
    if (window.electronAPI?.showInFolder) {
      return await window.electronAPI.showInFolder(filePath);
    }
  };

  const clearDownloads = () => {
    setDownloads(prev => prev.filter(d => d.state === 'progressing'));
    if (!isIncognitoWindow) {
      localStorage.removeItem('ai_browser_downloads');
    }
  };

  const removeDownloadItem = (id) => {
    setDownloads(prev => prev.filter(d => d.id !== id));
  };

  return (
    <BrowserContext.Provider
      value={{
        isIncognitoWindow,
        openIncognitoBrowser,

        tabs,
        activeTabId,
        activeTab,
        setActiveTabId,
        addTab,
        closeTab,
        reopenLastClosedTab,
        closedTabsStack,
        switchNextTab,
        switchPrevTab,
        jumpToTab,
        jumpToLastTab,
        openNewWindow,
        closeCurrentWindow,
        minimizeCurrentWindow,
        quitApp,
        stopTabLoading,
        updateTab,
        navigateTo,
        observeBrowserState,
        executeAgentAction,
        reloadTab,
        goBack,
        goForward,
        goHome,
        webviewRefs,
        formatUrlOrQuery,

        isFindOpen,
        setIsFindOpen,
        zoomLevel,
        zoomIn,
        zoomOut,
        zoomReset,
        toggleBookmarksBar,
        bookmarkAllOpenTabs,
        toggleDevTools,
        openConsole,
        inspectElement,
        viewSource,
        printActivePage,
        saveActivePage,

        settings,
        saveSettings,
        toggleTheme,

        bookmarks,
        addBookmark,
        updateBookmark,
        deleteBookmark,
        toggleBookmark,
        isBookmarked,
        setBookmarks,

        shortcuts,
        addShortcut,
        updateShortcut,
        deleteShortcut,
        setShortcuts,

        history,
        logHistory,
        removeHistoryItem,
        clearAllHistory,

        profiles,
        activeProfileId,
        changeProfile,
        openProfileInSeparateBrowser,
        createNewProfile,
        updateProfile,
        deleteProfile,

        isSettingsOpen,
        setIsSettingsOpen,
        isHistoryOpen,
        setIsHistoryOpen,
        isBookmarksOpen,
        setIsBookmarksOpen,
        isProfileOpen,
        setIsProfileOpen,
        isSidePanelOpen,
        setIsSidePanelOpen,

        downloads,
        setDownloads,
        isDownloadsOpen,
        setIsDownloadsOpen,
        pauseDownload,
        resumeDownload,
        cancelDownload,
        openDownloadedFile,
        showInFolder,
        clearDownloads,
        removeDownloadItem,

        // Authentication & User Session
        user,
        setUser,
        currentUser: user,
        isAuthOpen,
        setIsAuthOpen,
        signOut,
        reloadUserData,

        clearBrowsingCache
      }}
    >
      {children}
    </BrowserContext.Provider>
  );
}

export function useBrowser() {
  const context = useContext(BrowserContext);
  if (!context) {
    throw new Error('useBrowser must be used within a BrowserProvider');
  }
  return context;
}
