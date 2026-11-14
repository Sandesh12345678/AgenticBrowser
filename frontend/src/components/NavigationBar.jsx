import React, { useState, useEffect, useRef } from 'react';
import { useBrowser, SEARCH_ENGINES } from '../context/BrowserContext';
import {
  ArrowLeft,
  ArrowRight,
  RotateCw,
  Home,
  Lock,
  Search,
  Star,
  History,
  Bookmark,
  Trash2,
  Settings,
  Sparkles,
  User,
  Shield,
  ShieldAlert,
  Sun,
  Moon,
  Copy,
  Check,
  X,
  ZoomIn,
  ZoomOut,
  Maximize2
} from 'lucide-react';

export default function NavigationBar() {
  const {
    activeTab,
    activeTabId,
    navigateTo,
    reloadTab,
    updateTab,
    webviewRefs,
    goBack,
    goForward,
    goHome,
    toggleBookmark,
    isBookmarked,
    settings,
    toggleTheme,
    history,
    profiles,
    activeProfileId,
    openIncognitoBrowser,
    isIncognitoWindow,
    setIsSettingsOpen,
    setIsHistoryOpen,
    setIsBookmarksOpen,
    setIsProfileOpen,
    isSidePanelOpen,
    setIsSidePanelOpen,
    clearBrowsingCache
  } = useBrowser();

  const [inputUrl, setInputUrl] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [copied, setCopied] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(0); // 0 = 100%
  const omniboxRef = useRef(null);

  // Private tab detection
  const isPrivate = isIncognitoWindow || !!activeTab?.isIncognito;

  // Active profile object (strictly null in private tabs / incognito windows)
  const activeProfile = isPrivate ? null : (profiles.find(p => p.id === activeProfileId) || profiles[0] || null);

  // Keep input in sync with active tab URL when tab changes or navigates
  useEffect(() => {
    if (activeTab) {
      setInputUrl(activeTab.url === 'about:blank' ? '' : activeTab.url);
    }
  }, [activeTab?.id, activeTab?.url]);

  // Close suggestions when clicking outside
  useEffect(() => {
    function handleClickOutside(e) {
      if (omniboxRef.current && !omniboxRef.current.contains(e.target)) {
        setShowSuggestions(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Zoom level handlers
  const handleZoomIn = () => {
    const newLevel = Math.min(zoomLevel + 1, 5);
    setZoomLevel(newLevel);
    window.electronAPI?.setZoomLevel?.(newLevel);
  };

  const handleZoomOut = () => {
    const newLevel = Math.max(zoomLevel - 1, -5);
    setZoomLevel(newLevel);
    window.electronAPI?.setZoomLevel?.(newLevel);
  };

  const handleZoomReset = () => {
    setZoomLevel(0);
    window.electronAPI?.setZoomLevel?.(0);
  };

  const zoomPercent = Math.round(100 * Math.pow(1.2, zoomLevel));

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      setShowSuggestions(false);
      navigateTo(inputUrl);
    } else if (e.key === 'Escape') {
      setShowSuggestions(false);
      setInputUrl(activeTab?.url === 'about:blank' ? '' : activeTab?.url || '');
    }
  };

  const handleCopyUrl = () => {
    if (activeTab?.url && activeTab.url !== 'about:blank') {
      navigator.clipboard.writeText(activeTab.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  // Filter suggestion list based on current typed query
  const suggestions = inputUrl.trim()
    ? history
        .filter(h => (h.title && h.title.toLowerCase().includes(inputUrl.toLowerCase())) || (h.url && h.url.toLowerCase().includes(inputUrl.toLowerCase())))
        .slice(0, 5)
    : [];

  const bookmarked = activeTab ? isBookmarked(activeTab.url) : false;
  const isSecure = activeTab?.url?.startsWith('https://');

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '6px',
        padding: '6px 12px',
        background: 'var(--bg-chrome)',
        borderBottom: '1px solid var(--border-subtle)',
        userSelect: 'none',
        position: 'relative',
        zIndex: 40,
        transition: 'background-color 0.25s ease'
      }}
    >
      {/* Navigation Buttons */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
        <button
          className="btn-icon"
          onClick={() => goBack()}
          disabled={!activeTab?.canGoBack}
          title="Go back (Alt+Left)"
        >
          <ArrowLeft size={16} />
        </button>
        <button
          className="btn-icon"
          onClick={() => goForward()}
          disabled={!activeTab?.canGoForward}
          title="Go forward (Alt+Right)"
        >
          <ArrowRight size={16} />
        </button>
        <button
          className="btn-icon"
          onClick={() => {
            if (activeTab?.isLoading) {
              const webview = webviewRefs?.current?.[activeTabId];
              if (webview) webview.stop?.();
              updateTab(activeTabId, { isLoading: false });
            } else {
              reloadTab();
            }
          }}
          title={activeTab?.isLoading ? 'Stop loading (Escape)' : 'Reload this page (Ctrl+R)'}
        >
          {activeTab?.isLoading ? <X size={15} /> : <RotateCw size={15} />}
        </button>
        <button
          className="btn-icon"
          onClick={() => goHome()}
          title="Open Home page"
        >
          <Home size={15} />
        </button>
      </div>

      {/* Omnibox / Search & Address Bar */}
      <div
        ref={omniboxRef}
        style={{
          flex: 1,
          position: 'relative',
          display: 'flex',
          alignItems: 'center'
        }}
      >
        <div
          style={{
            width: '100%',
            height: '34px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '0 10px',
            borderRadius: '18px',
            background: isFocused ? 'var(--bg-omnibox-focus)' : 'var(--bg-omnibox)',
            border: `1px solid ${isFocused ? 'var(--accent-primary)' : 'var(--border-subtle)'}`,
            boxShadow: isFocused ? '0 0 0 2px var(--accent-glow)' : 'var(--shadow-sm)',
            transition: 'all 0.15s ease'
          }}
        >
          {/* Security / Search Engine Badge */}
          {isIncognitoWindow || activeTab?.isIncognito ? (
            <ShieldAlert size={14} color="#c084fc" title="Private Browsing Active" />
          ) : isSecure ? (
            <Lock size={14} color="#10b981" title="Connection is secure (HTTPS)" />
          ) : (
            <Search size={14} color="var(--text-muted)" title={`Search with ${SEARCH_ENGINES[settings.search_engine]?.name || 'Google'}`} />
          )}

          {/* URL Input */}
          <input
            type="text"
            className="no-drag"
            style={{
              flex: 1,
              background: 'transparent',
              border: 'none',
              outline: 'none',
              color: 'var(--text-primary)',
              fontSize: '13px',
              fontFamily: 'var(--font-sans)',
              letterSpacing: '0.2px'
            }}
            placeholder={`Search ${SEARCH_ENGINES[settings.search_engine]?.name || 'Google'} or type a URL...`}
            value={inputUrl}
            onChange={(e) => {
              setInputUrl(e.target.value);
              setShowSuggestions(true);
            }}
            onFocus={() => {
              setIsFocused(true);
              setShowSuggestions(true);
            }}
            onBlur={() => setIsFocused(false)}
            onKeyDown={handleKeyDown}
          />

          {/* Clear input button if typing */}
          {inputUrl && isFocused && (
            <button
              className="btn-icon"
              style={{ width: '20px', height: '20px' }}
              onMouseDown={(e) => {
                e.preventDefault();
                setInputUrl('');
              }}
              title="Clear address bar"
            >
              <X size={12} />
            </button>
          )}

          {/* Copy URL Button */}
          {activeTab && activeTab.url && activeTab.url !== 'about:blank' && (
            <button
              className="btn-icon"
              style={{ width: '24px', height: '24px', color: copied ? '#10b981' : 'var(--text-muted)' }}
              onClick={handleCopyUrl}
              title={copied ? 'URL Copied!' : 'Copy Page URL'}
            >
              {copied ? <Check size={13} color="#10b981" /> : <Copy size={13} />}
            </button>
          )}

          {/* Bookmark Star Button */}
          {activeTab && activeTab.url !== 'about:blank' && (
            <button
              className="btn-icon"
              style={{
                width: '24px',
                height: '24px',
                color: bookmarked ? '#f59e0b' : 'var(--text-muted)'
              }}
              onClick={() => toggleBookmark(activeTab)}
              title={bookmarked ? 'Remove Bookmark' : 'Bookmark this tab'}
            >
              <Star size={15} fill={bookmarked ? '#f59e0b' : 'none'} />
            </button>
          )}
        </div>

        {/* Omnibox Autocomplete Dropdown */}
        {showSuggestions && suggestions.length > 0 && (
          <div
            className="glass-panel animate-fade-in"
            style={{
              position: 'absolute',
              top: '40px',
              left: 0,
              right: 0,
              borderRadius: '12px',
              padding: '6px',
              zIndex: 100,
              boxShadow: 'var(--shadow-lg)'
            }}
          >
            <div style={{ padding: '4px 10px', fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              History Suggestions
            </div>
            {suggestions.map((item) => (
              <div
                key={item.id}
                onClick={() => {
                  navigateTo(item.url);
                  setShowSuggestions(false);
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  padding: '8px 10px',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  transition: 'background 0.15s ease'
                }}
                onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--border-subtle)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
              >
                <History size={14} color="var(--accent-primary)" />
                <div style={{ flex: 1, overflow: 'hidden' }}>
                  <div style={{ fontSize: '12px', color: 'var(--text-primary)', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
                    {item.title}
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
                    {item.url}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Action Bar Tools */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
        {/* Bookmarks Manager */}
        <button
          className="btn-icon"
          onClick={() => setIsBookmarksOpen(true)}
          title="Bookmarks Manager"
        >
          <Bookmark size={16} />
        </button>

        {/* History Manager */}
        <button
          className="btn-icon"
          onClick={() => setIsHistoryOpen(true)}
          title="Browsing History (Ctrl+H)"
        >
          <History size={16} />
        </button>

        {/* Quick Cache Clear */}
        <button
          className="btn-icon"
          onClick={async () => {
            const res = await clearBrowsingCache();
            alert(res.message || 'Browser cache & storage cleared');
          }}
          title="Clear Browsing Cache & Storage"
        >
          <Trash2 size={15} />
        </button>

        {/* Zoom Controls */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            background: 'var(--bg-card)',
            borderRadius: '12px',
            border: '1px solid var(--border-subtle)',
            padding: '1px 4px',
            gap: '2px'
          }}
        >
          <button
            className="btn-icon"
            style={{ width: '22px', height: '22px' }}
            onClick={handleZoomOut}
            title="Zoom Out (Ctrl -)"
          >
            <ZoomOut size={13} />
          </button>
          <button
            onClick={handleZoomReset}
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--text-secondary)',
              fontSize: '11px',
              fontWeight: 600,
              cursor: 'pointer',
              padding: '0 2px'
            }}
            title="Reset Zoom (Ctrl 0)"
          >
            {zoomPercent}%
          </button>
          <button
            className="btn-icon"
            style={{ width: '22px', height: '22px' }}
            onClick={handleZoomIn}
            title="Zoom In (Ctrl +)"
          >
            <ZoomIn size={13} />
          </button>
        </div>

        {/* Fullscreen Toggle */}
        <button
          className="btn-icon"
          onClick={() => window.electronAPI?.toggleFullscreen?.()}
          title="Toggle Fullscreen (F11)"
        >
          <Maximize2 size={14} />
        </button>

        {/* 1-Click Dark/Light Mode Theme Toggle */}
        <button
          className="btn-icon"
          onClick={toggleTheme}
          title={`Switch Theme (Current: ${settings.theme || 'dark'})`}
          style={{
            color: settings.theme === 'light' ? '#f59e0b' : 'var(--text-secondary)'
          }}
        >
          {settings.theme === 'light' ? <Sun size={16} /> : <Moon size={16} />}
        </button>

        {/* Incognito Window Launcher (Opens separate browser!) */}
        {!isIncognitoWindow && (
          <button
            className="btn-icon"
            onClick={openIncognitoBrowser}
            title="Open Separate Incognito Browser (Ctrl+Shift+N)"
            style={{
              color: '#c084fc',
              background: 'rgba(192, 132, 252, 0.1)'
            }}
          >
            <Shield size={15} />
          </button>
        )}

        {/* Dynamic Profile Badge or Private Tab Indicator (Strictly NO profile for private tab) */}
        {isPrivate ? (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '3px 10px',
              height: '28px',
              borderRadius: '14px',
              background: 'rgba(192, 132, 252, 0.12)',
              border: '1px solid rgba(192, 132, 252, 0.3)',
              color: '#d8b4fe',
              fontSize: '11px',
              fontWeight: 600,
              userSelect: 'none'
            }}
            title="Private tab: No profile, history, or cookies are stored"
          >
            <Shield size={13} color="#c084fc" />
            <span>Incognito</span>
          </div>
        ) : (
          activeProfile && (
            <button
              onClick={() => setIsProfileOpen(true)}
              title={`Profile: ${activeProfile.name} (Click to manage)`}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '3px 10px',
                height: '28px',
                borderRadius: '14px',
                background: 'var(--bg-card)',
                border: '1px solid var(--border-medium)',
                color: 'var(--text-primary)',
                fontSize: '11px',
                fontWeight: 600,
                cursor: 'pointer',
                transition: 'all 0.15s ease'
              }}
            >
              <div
                style={{
                  width: '18px',
                  height: '18px',
                  borderRadius: '50%',
                  background: activeProfile.avatar_url && activeProfile.avatar_url.startsWith('#') ? activeProfile.avatar_url : 'var(--accent-primary)',
                  color: '#fff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '10px'
                }}
              >
                {activeProfile.name?.charAt(0).toUpperCase() || 'P'}
              </div>
              <span style={{ maxWidth: '80px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {activeProfile.name}
              </span>
            </button>
          )
        )}

        {/* Settings */}
        <button
          className="btn-icon"
          onClick={() => setIsSettingsOpen(true)}
          title="Browser Settings"
        >
          <Settings size={16} />
        </button>

        {/* AI Co-Pilot Toggle Button */}
        <button
          onClick={() => setIsSidePanelOpen(!isSidePanelOpen)}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            padding: '0 12px',
            height: '32px',
            borderRadius: '16px',
            border: 'none',
            background: isSidePanelOpen
              ? 'linear-gradient(135deg, #6366f1, #8b5cf6)'
              : 'linear-gradient(135deg, rgba(99, 102, 241, 0.25), rgba(139, 92, 246, 0.25))',
            color: '#ffffff',
            fontSize: '12px',
            fontWeight: 600,
            cursor: 'pointer',
            boxShadow: isSidePanelOpen ? '0 0 16px rgba(99, 102, 241, 0.5)' : 'none',
            transition: 'all 0.2s ease',
            marginLeft: '4px'
          }}
          title="Toggle Autonomous Agentic AI Co-Pilot Panel"
        >
          <Sparkles size={14} color="#facc15" />
          <span>AI Agent</span>
        </button>
      </div>
    </div>
  );
}
