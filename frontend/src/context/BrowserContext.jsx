import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { api } from '../services/api';

const BrowserContext = createContext(null);

export const SEARCH_ENGINES = {
  google: { name: 'Google', queryUrl: 'https://www.google.com/search?q=', icon: 'google' },
  duckduckgo: { name: 'DuckDuckGo', queryUrl: 'https://duckduckgo.com/?q=', icon: 'shield' },
  bing: { name: 'Microsoft Bing', queryUrl: 'https://www.bing.com/search?q=', icon: 'globe' },
  ecosia: { name: 'Ecosia', queryUrl: 'https://www.ecosia.org/search?q=', icon: 'leaf' }
};

export function BrowserProvider({ children }) {
  // Profiles & Auth
  const [profiles, setProfiles] = useState([
    { id: '00000000-0000-0000-0000-000000000001', name: 'Primary Profile', avatar_url: '', is_active: true }
  ]);
  const [activeProfileId, setActiveProfileId] = useState('00000000-0000-0000-0000-000000000001');
  const [user, setUser] = useState(null);

  // Settings
  const [settings, setSettings] = useState({
    search_engine: 'google',
    home_page_url: 'about:blank',
    startup_behavior: 'newtab',
    theme: 'dark',
    bookmarks_bar_visible: true,
    do_not_track: true,
    clear_cache_on_exit: false,
    ai_sidepanel_enabled: true,
    gemini_api_key: ''
  });

  // Bookmarks & History
  const [bookmarks, setBookmarks] = useState([]);
  const [history, setHistory] = useState([]);

  // Modals & Panels
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isBookmarksOpen, setIsBookmarksOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [isSidePanelOpen, setIsSidePanelOpen] = useState(false);

  // Tabs state
  const [tabs, setTabs] = useState([
    {
      id: 'tab-1',
      title: 'New Tab',
      url: 'about:blank',
      favicon: '',
      isLoading: false,
      canGoBack: false,
      canGoForward: false,
      isIncognito: false
    }
  ]);
  const [activeTabId, setActiveTabId] = useState('tab-1');

  // References to webview DOM elements
  const webviewRefs = useRef({});

  // Active Tab object
  const activeTab = tabs.find(t => t.id === activeTabId) || tabs[0];

  // Apply theme to DOM
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme || 'dark');
  }, [settings.theme]);

  // Initial load from backend API
  useEffect(() => {
    async function initData() {
      try {
        const [profRes, setRes, bkmRes, hisRes] = await Promise.allSettled([
          api.getProfiles(),
          api.getSettings(activeProfileId),
          api.getBookmarks(activeProfileId),
          api.getHistory(activeProfileId)
        ]);

        if (profRes.status === 'fulfilled' && profRes.value?.data) {
          setProfiles(profRes.value.data);
        }
        if (setRes.status === 'fulfilled' && setRes.value?.data) {
          setSettings(prev => ({ ...prev, ...setRes.value.data }));
        }
        if (bkmRes.status === 'fulfilled' && bkmRes.value?.data) {
          setBookmarks(bkmRes.value.data);
        }
        if (hisRes.status === 'fulfilled' && hisRes.value?.data) {
          setHistory(hisRes.value.data);
        }
      } catch (err) {
        console.warn('Initial data load error:', err);
      }
    }
    initData();
  }, [activeProfileId]);

  // Format search or URL
  const formatUrlOrQuery = (input, engine = settings.search_engine) => {
    if (!input || input.trim() === '' || input === 'about:blank') {
      return 'about:blank';
    }
    const clean = input.trim();
    // Check if it's already a valid protocol
    if (/^(https?|file|ftp):\/\//i.test(clean)) {
      return clean;
    }
    // Check if it has a domain structure (e.g. google.com, localhost:3000, vite.dev)
    if (/^[a-zA-Z0-9-]+(\.[a-zA-Z]{2,})+(:\d+)?(\/.*)?$/i.test(clean) || /^localhost(:\d+)?(\/.*)?$/i.test(clean)) {
      return `https://${clean}`;
    }
    // Otherwise treat as search query
    const engineConfig = SEARCH_ENGINES[engine] || SEARCH_ENGINES.google;
    return `${engineConfig.queryUrl}${encodeURIComponent(clean)}`;
  };

  // Tab operations
  const addTab = (options = {}) => {
    const newId = 'tab-' + Date.now();
    const newTab = {
      id: newId,
      title: options.isIncognito ? 'Incognito Tab' : 'New Tab',
      url: options.url || 'about:blank',
      favicon: '',
      isLoading: false,
      canGoBack: false,
      canGoForward: false,
      isIncognito: !!options.isIncognito
    };
    setTabs(prev => [...prev, newTab]);
    setActiveTabId(newId);
    return newId;
  };

  const closeTab = (idToClose, e) => {
    if (e) e.stopPropagation();
    setTabs(prev => {
      const filtered = prev.filter(t => t.id !== idToClose);
      if (filtered.length === 0) {
        const fallbackId = 'tab-' + Date.now();
        setActiveTabId(fallbackId);
        return [{
          id: fallbackId,
          title: 'New Tab',
          url: 'about:blank',
          favicon: '',
          isLoading: false,
          canGoBack: false,
          canGoForward: false,
          isIncognito: false
        }];
      }
      if (activeTabId === idToClose) {
        const closedIndex = prev.findIndex(t => t.id === idToClose);
        const nextActive = filtered[Math.max(0, closedIndex - 1)];
        setActiveTabId(nextActive.id);
      }
      return filtered;
    });

    if (webviewRefs.current[idToClose]) {
      delete webviewRefs.current[idToClose];
    }
  };

  const updateTab = (id, partial) => {
    setTabs(prev => prev.map(t => (t.id === id ? { ...t, ...partial } : t)));
  };

  const navigateTo = (url, tabId = activeTabId) => {
    const targetUrl = formatUrlOrQuery(url);
    updateTab(tabId, { url: targetUrl, isLoading: targetUrl !== 'about:blank' });

    const webview = webviewRefs.current[tabId];
    if (webview && targetUrl !== 'about:blank') {
      try {
        webview.loadURL(targetUrl);
      } catch (err) {
        console.warn('Navigation error:', err);
      }
    }
  };

  const reloadTab = (tabId = activeTabId) => {
    const webview = webviewRefs.current[tabId];
    if (webview) {
      try {
        webview.reload();
      } catch (err) {
        console.warn('Reload error:', err);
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

  // History operations
  const logHistory = async (url, title, favicon) => {
    if (!url || url === 'about:blank' || activeTab?.isIncognito) return;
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
      setBookmarks(prev => prev.filter(b => b.id !== existing.id));
      try {
        await api.deleteBookmark(existing.id);
      } catch (err) {
        console.warn('Failed to remove bookmark:', err);
      }
    } else {
      try {
        const res = await api.addBookmark({
          title: tab.title || tab.url,
          url: tab.url,
          favicon_url: tab.favicon || '',
          profile_id: activeProfileId
        });
        if (res?.data) {
          setBookmarks(prev => [...prev, res.data]);
        }
      } catch (err) {
        console.warn('Failed to add bookmark:', err);
      }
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

  // Profile operations
  const changeProfile = async (id) => {
    setActiveProfileId(id);
    setProfiles(prev => prev.map(p => ({ ...p, is_active: p.id === id })));
    try {
      await api.switchProfile(id);
    } catch (err) {
      console.warn('Profile switch warning:', err);
    }
  };

  const createNewProfile = async (name) => {
    try {
      const res = await api.createProfile(name);
      if (res?.data) {
        setProfiles(prev => [...prev, res.data]);
        await changeProfile(res.data.id);
      }
    } catch (err) {
      console.warn('Profile create error:', err);
    }
  };

  // Clear cache via Electron API
  const clearBrowsingCache = async (options = { cache: true, cookies: true, storage: true }) => {
    if (window.electronAPI) {
      return await window.electronAPI.clearCache(options);
    }
    return { success: true, message: 'Web storage cleared' };
  };

  return (
    <BrowserContext.Provider
      value={{
        tabs,
        activeTabId,
        activeTab,
        setActiveTabId,
        addTab,
        closeTab,
        updateTab,
        navigateTo,
        reloadTab,
        goBack,
        goForward,
        goHome,
        webviewRefs,
        formatUrlOrQuery,

        settings,
        saveSettings,

        bookmarks,
        toggleBookmark,
        isBookmarked,
        setBookmarks,

        history,
        logHistory,
        removeHistoryItem,
        clearAllHistory,

        profiles,
        activeProfileId,
        changeProfile,
        createNewProfile,

        user,
        setUser,

        isSettingsOpen,
        setIsSettingsOpen,
        isHistoryOpen,
        setIsHistoryOpen,
        isBookmarksOpen,
        setIsBookmarksOpen,
        isProfileOpen,
        setIsProfileOpen,
        isAuthOpen,
        setIsAuthOpen,
        isSidePanelOpen,
        setIsSidePanelOpen,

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
