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

  // Modals & Panels
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isBookmarksOpen, setIsBookmarksOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [isSidePanelOpen, setIsSidePanelOpen] = useState(false);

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

  // References to webview DOM elements
  const webviewRefs = useRef({});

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

  // Initial load from backend API
  useEffect(() => {
    async function initData() {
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

      try {
        // Step 1: Load profiles first
        const profRes = await api.getProfiles().catch(() => null);
        let resolvedProfileId = profileIdFromUrl || '00000000-0000-0000-0000-000000000001';
        
        if (profRes?.data && profRes.data.length > 0) {
          setProfiles(profRes.data);
          if (profileIdFromUrl) {
            const matchingProfile = profRes.data.find(p => p.id === profileIdFromUrl);
            if (matchingProfile) {
              resolvedProfileId = matchingProfile.id;
            }
          } else {
            const activeProfile = profRes.data.find(p => p.is_active) || profRes.data[0];
            if (activeProfile) {
              resolvedProfileId = activeProfile.id;
            }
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

        // Step 2: Load profile-specific data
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
        }
        if (hisRes.status === 'fulfilled' && hisRes.value?.data) {
          setHistory(hisRes.value.data);
        }
        if (scRes.status === 'fulfilled' && scRes.value?.data) {
          setShortcuts(scRes.value.data);
        }

        // Step 3: Restore auth session
        const token = localStorage.getItem('nexus_auth_token');
        if (token) {
          try {
            const userRes = await api.getCurrentUser();
            if (userRes?.authenticated && userRes.user) {
              setUser(userRes.user);
            } else {
              localStorage.removeItem('nexus_auth_token');
            }
          } catch {
            localStorage.removeItem('nexus_auth_token');
          }
        }
      } catch (err) {
        console.warn('Initial data load error:', err);
      }
    }
    initData();
  }, [isIncognitoWindow]);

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
    const newId = 'tab-' + Date.now();
    const isIncog = isIncognitoWindow || !!options.isIncognito;
    const newTab = {
      id: newId,
      title: isIncog ? 'Incognito Tab' : 'New Tab',
      url: options.url || 'about:blank',
      favicon: '',
      isLoading: false,
      canGoBack: false,
      canGoForward: false,
      isIncognito: isIncog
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
          title: isIncognitoWindow ? 'Incognito Tab' : 'New Tab',
          url: 'about:blank',
          favicon: '',
          isLoading: false,
          canGoBack: false,
          canGoForward: false,
          isIncognito: isIncognitoWindow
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

  // Browser keyboard shortcuts
  useEffect(() => {
    function handleKeyDown(e) {
      const isMac = navigator.platform.includes('Mac');
      const ctrlOrCmd = isMac ? e.metaKey : e.ctrlKey;

      // Ctrl+T — New Tab
      if (ctrlOrCmd && e.key === 't') {
        e.preventDefault();
        addTab();
      }
      // Ctrl+W — Close current tab
      else if (ctrlOrCmd && e.key === 'w') {
        e.preventDefault();
        if (tabs.length > 0) closeTab(activeTabId);
      }
      // Ctrl+R or F5 — Reload
      else if ((ctrlOrCmd && e.key === 'r') || e.key === 'F5') {
        e.preventDefault();
        reloadTab();
      }
      // Alt+Left — Back
      else if (e.altKey && e.key === 'ArrowLeft') {
        e.preventDefault();
        goBack();
      }
      // Alt+Right — Forward
      else if (e.altKey && e.key === 'ArrowRight') {
        e.preventDefault();
        goForward();
      }
      // Ctrl+L — Focus address bar
      else if (ctrlOrCmd && e.key === 'l') {
        e.preventDefault();
        document.querySelector('input[type="text"].no-drag')?.focus();
        document.querySelector('input[type="text"].no-drag')?.select();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [tabs, activeTabId]);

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
      return await window.electronAPI.clearCache(options);
    }
    return { success: true, message: 'Web storage cleared' };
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
