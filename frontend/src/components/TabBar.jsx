import React, { useState, useCallback } from 'react';
import { useBrowser } from '../context/BrowserContext';
import { Plus, X, Globe, Shield, Minus, Square, ExternalLink, User, RefreshCw, Copy, Clipboard } from 'lucide-react';
import ContextMenu from './ContextMenu';

export default function TabBar() {
  const {
    tabs,
    activeTabId,
    setActiveTabId,
    addTab,
    closeTab,
    reopenLastClosedTab,
    reloadTab,
    navigateTo,
    openIncognitoBrowser,
    isIncognitoWindow,
    profiles,
    activeProfileId,
    setIsProfileOpen,
    user,
    setIsAuthOpen,
    closedTabsStack
  } = useBrowser();

  const activeTab = tabs.find(t => t.id === activeTabId) || tabs[0];
  const isPrivate = isIncognitoWindow || !!activeTab?.isIncognito;
  const activeProfile = isPrivate ? null : (profiles.find(p => p.id === activeProfileId) || null);

  // Tab context menu state
  const [tabCtx, setTabCtx] = useState(null); // { x, y, tab }

  const handleMinimize = () => window.electronAPI?.minimizeWindow();
  const handleMaximize = () => window.electronAPI?.maximizeWindow();
  const handleClose = () => window.electronAPI?.closeWindow();

  // Build items for the tab right-click menu
  const buildTabMenuItems = useCallback((tab) => {
    if (!tab) return [];
    const isBlank = !tab.url || tab.url === 'about:blank';
    const otherTabs = tabs.filter(t => t.id !== tab.id);
    return [
      {
        label: 'New Tab',
        icon: <Plus size={14} />,
        shortcut: 'Ctrl+T',
        onClick: () => addTab()
      },
      {
        label: 'Duplicate Tab',
        icon: <Copy size={14} />,
        disabled: isBlank,
        onClick: () => addTab({ url: tab.url, isIncognito: tab.isIncognito })
      },
      { divider: true },
      {
        label: 'Reload Tab',
        icon: <RefreshCw size={14} />,
        shortcut: 'Ctrl+R',
        disabled: isBlank,
        onClick: () => reloadTab(tab.id)
      },
      {
        label: 'Copy Tab URL',
        icon: <Clipboard size={14} />,
        disabled: isBlank,
        onClick: () => {
          if (tab.url) navigator.clipboard.writeText(tab.url).catch(() => {});
        }
      },
      { divider: true },
      {
        label: 'Close Tab',
        icon: <X size={14} />,
        shortcut: 'Ctrl+W',
        danger: true,
        onClick: () => closeTab(tab.id)
      },
      {
        label: 'Close Other Tabs',
        icon: <X size={14} />,
        disabled: otherTabs.length === 0,
        danger: true,
        onClick: () => otherTabs.forEach(t => closeTab(t.id))
      },
      {
        label: 'Reopen Closed Tab',
        icon: <Clipboard size={14} />,
        shortcut: 'Ctrl+Shift+T',
        disabled: !closedTabsStack || closedTabsStack.length === 0,
        onClick: () => reopenLastClosedTab()
      }
    ];
  }, [tabs, closedTabsStack, addTab, reloadTab, closeTab, reopenLastClosedTab]);

  return (
    <>
    {/* Tab context menu */}
    {tabCtx && (
      <ContextMenu
        x={tabCtx.x}
        y={tabCtx.y}
        items={buildTabMenuItems(tabCtx.tab)}
        onClose={() => setTabCtx(null)}
      />
    )}
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        background: 'var(--bg-chrome)',
        height: '42px',
        paddingLeft: '10px',
        paddingRight: '6px',
        borderBottom: '1px solid var(--border-subtle)',
        userSelect: 'none',
        transition: 'background-color 0.25s ease'
      }}
      className="drag-region"
    >
      {/* Incognito Window Indicator Badge */}
      {isIncognitoWindow && (
        <div
          className="no-drag"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            padding: '4px 10px',
            marginRight: '8px',
            borderRadius: '20px',
            background: 'linear-gradient(135deg, rgba(88, 28, 135, 0.4), rgba(147, 51, 234, 0.25))',
            border: '1px solid rgba(192, 132, 252, 0.35)',
            color: '#d8b4fe',
            fontSize: '11px',
            fontWeight: 600,
            letterSpacing: '0.3px',
            boxShadow: '0 0 12px rgba(168, 85, 247, 0.2)'
          }}
          title="Private browsing window. History, cookies, and cache are not recorded."
        >
          <Shield size={13} color="#c084fc" />
          <span>INCOGNITO</span>
        </div>
      )}

      {/* Tab Strip */}
      <div
        className="no-drag"
        style={{
          display: 'flex',
          alignItems: 'center',
          flex: 1,
          overflowX: 'auto',
          overflowY: 'hidden',
          scrollbarWidth: 'none',
          gap: '4px',
          height: '100%',
          paddingTop: '6px'
        }}
      >
        {tabs.map((tab) => {
          const isActive = tab.id === activeTabId;
          const isIncog = tab.isIncognito || isIncognitoWindow;

          return (
            <div
              key={tab.id}
              onClick={() => setActiveTabId(tab.id)}
              onContextMenu={(e) => {
                e.preventDefault();
                setActiveTabId(tab.id);
                setTabCtx({ x: e.clientX, y: e.clientY, tab });
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '0 12px',
                height: '34px',
                maxWidth: '220px',
                minWidth: '130px',
                borderRadius: '8px 8px 0 0',
                background: isActive
                  ? isIncog ? 'var(--bg-tab-active)' : 'var(--bg-tab-active)'
                  : isIncog ? 'var(--bg-tab-inactive)' : 'var(--bg-tab-inactive)',
                borderTop: isActive
                  ? `2px solid ${isIncog ? '#c084fc' : 'var(--accent-primary)'}`
                  : '2px solid transparent',
                borderLeft: '1px solid var(--border-subtle)',
                borderRight: '1px solid var(--border-subtle)',
                color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)',
                fontSize: '12px',
                fontWeight: isActive ? 600 : 400,
                cursor: 'pointer',
                transition: 'all 0.15s ease',
                position: 'relative',
                boxShadow: isActive ? '0 -1px 4px rgba(0, 0, 0, 0.05)' : 'none'
              }}
              title={tab.title}
            >
              {/* Tab Icon / Spinner */}
              {tab.isLoading ? (
                <div
                  style={{
                    width: '14px',
                    height: '14px',
                    borderRadius: '50%',
                    border: '2px solid var(--accent-primary)',
                    borderTopColor: 'transparent',
                    animation: 'spin 0.8s linear infinite'
                  }}
                />
              ) : isIncog ? (
                <Shield size={13} color="#c084fc" />
              ) : tab.favicon ? (
                <img
                  src={tab.favicon}
                  alt=""
                  style={{ width: '14px', height: '14px', borderRadius: '3px' }}
                  onError={(e) => { e.target.style.display = 'none'; }}
                />
              ) : (
                <Globe size={14} color="var(--text-muted)" />
              )}

              {/* Tab Title */}
              <span
                style={{
                  flex: 1,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis'
                }}
              >
                {tab.title || (isIncog ? 'Incognito' : 'New Tab')}
              </span>

              {/* Close Button */}
              <button
                className="btn-icon"
                style={{
                  width: '18px',
                  height: '18px',
                  padding: 0,
                  borderRadius: '50%',
                  opacity: isActive ? 0.9 : 0.4
                }}
                onClick={(e) => closeTab(tab.id, e)}
                title="Close tab (Ctrl+W)"
              >
                <X size={12} />
              </button>
            </div>
          );
        })}

        {/* New Tab Button */}
        <button
          className="btn-icon no-drag"
          style={{ width: '28px', height: '28px', marginLeft: '4px' }}
          onClick={() => addTab()}
          title="New Tab (Ctrl+T)"
        >
          <Plus size={16} />
        </button>

        {/* New Incognito Window Button (Opens separate browser window!) */}
        {!isIncognitoWindow && (
          <button
            className="btn-icon no-drag"
            style={{
              width: '28px',
              height: '28px',
              background: 'rgba(192, 132, 252, 0.1)',
              borderRadius: '6px'
            }}
            onClick={() => openIncognitoBrowser()}
            title="Open Separate Incognito Window (Ctrl+Shift+N)"
          >
            <Shield size={14} color="#c084fc" />
          </button>
        )}
      </div>

      {/* Desktop Window Controls & Profile Avatar */}
      <div
        className="no-drag"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '4px',
          marginLeft: '8px'
        }}
      >
        {/* Chrome-style profile button (Strictly hidden for private tab or incognito window) */}
        {!isPrivate && activeProfile && (
          <button
            onClick={() => setIsProfileOpen(true)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '2px 8px',
              height: '26px',
              borderRadius: '13px',
              background: 'rgba(255, 255, 255, 0.07)',
              border: '1px solid var(--border-subtle)',
              color: 'var(--text-primary)',
              fontSize: '11px',
              fontWeight: 600,
              cursor: 'pointer',
              marginRight: '4px',
              transition: 'all 0.15s ease'
            }}
            onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(255, 255, 255, 0.12)'}
            onMouseLeave={(e) => e.currentTarget.style.background = 'rgba(255, 255, 255, 0.07)'}
            title={`Active Window Profile: ${activeProfile.name} (Click to manage profiles or open separate windows)`}
          >
            <div
              style={{
                width: '16px',
                height: '16px',
                borderRadius: '50%',
                background: activeProfile.avatar_url && activeProfile.avatar_url.startsWith('#') ? activeProfile.avatar_url : 'var(--accent-primary)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '9px',
                fontWeight: 700
              }}
            >
              {activeProfile.name?.charAt(0)?.toUpperCase() || 'P'}
            </div>
            <span style={{ maxWidth: '80px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {activeProfile.name}
            </span>
          </button>
        )}

        {/* Browser User Account / Login Pill (Hidden for incognito window) */}
        {!isIncognitoWindow && (
          user ? (
            <button
              onClick={() => setIsAuthOpen(true)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '2px 8px',
                height: '26px',
                borderRadius: '13px',
                background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.2), rgba(139, 92, 246, 0.2))',
                border: '1px solid rgba(99, 102, 241, 0.4)',
                color: 'var(--text-primary)',
                fontSize: '11px',
                fontWeight: 600,
                cursor: 'pointer',
                marginRight: '4px',
                transition: 'all 0.15s ease'
              }}
              title={`Signed in as ${user.email}. Click to manage account.`}
            >
              <div
                style={{
                  width: '16px',
                  height: '16px',
                  borderRadius: '50%',
                  background: '#6366f1',
                  color: '#fff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '9px',
                  fontWeight: 700
                }}
              >
                {user.email?.charAt(0)?.toUpperCase() || 'U'}
              </div>
              <span style={{ maxWidth: '90px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {user.name || user.email?.split('@')[0]}
              </span>
            </button>
          ) : (
            <button
              onClick={() => setIsAuthOpen(true)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                padding: '2px 10px',
                height: '26px',
                borderRadius: '13px',
                background: 'rgba(99, 102, 241, 0.15)',
                border: '1px solid rgba(99, 102, 241, 0.35)',
                color: '#a5b4fc',
                fontSize: '11px',
                fontWeight: 600,
                cursor: 'pointer',
                marginRight: '4px',
                transition: 'all 0.15s ease'
              }}
              title="Sign in to sync your history, bookmarks, and settings"
            >
              <User size={12} color="#a5b4fc" />
              <span>Sign In</span>
            </button>
          )
        )}

        <button
          className="btn-icon"
          style={{ width: '28px', height: '26px' }}
          onClick={handleMinimize}
          title="Minimize"
        >
          <Minus size={13} />
        </button>
        <button
          className="btn-icon"
          style={{ width: '28px', height: '26px' }}
          onClick={handleMaximize}
          title="Maximize"
        >
          <Square size={11} />
        </button>
        <button
          className="btn-icon"
          style={{ width: '28px', height: '26px' }}
          onClick={handleClose}
          title="Close"
          onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#ef4444'; e.currentTarget.style.color = '#fff'; }}
          onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; e.currentTarget.style.color = 'var(--text-secondary)'; }}
        >
          <X size={13} />
        </button>
      </div>

      <style>{`
        @keyframes spin {
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
    </>
  );
}
