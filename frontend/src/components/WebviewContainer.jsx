import React, { useEffect, useLayoutEffect, useRef, useState, useCallback } from 'react';
import { useBrowser } from '../context/BrowserContext';
import NewTabPage from './NewTabPage';
import ContextMenu from './ContextMenu';
import {
  ArrowLeft, ArrowRight, RotateCw, Bookmark, BookmarkCheck,
  Code2, Search, Printer, Save, ExternalLink, Copy, X as XIcon
} from 'lucide-react';

export default function WebviewContainer() {
  const {
    tabs,
    activeTabId,
    updateTab,
    webviewRefs,
    logHistory,
    addTab,
    activeProfileId,
    goBack,
    goForward,
    reloadTab,
    toggleBookmark,
    isBookmarked,
    viewSource,
    printActivePage,
    saveActivePage,
    inspectElement,
    isIncognitoWindow
  } = useBrowser();

  // Page-level context menu state
  const [pageCtx, setPageCtx] = useState(null); // { x, y, tabId }

  // Auto-close the context menu whenever the active tab changes
  useEffect(() => {
    setPageCtx(null);
  }, [activeTabId]);

  const handlePageContextMenu = useCallback((e, tabId) => {
    e.preventDefault();
    setPageCtx({ x: e.clientX, y: e.clientY, tabId });
  }, []);

  // Called from WebviewItem when right-click fires inside the webview (separate process)
  const handleWebviewContextMenu = useCallback((x, y, tabId) => {
    setPageCtx({ x, y, tabId });
  }, []);

  const buildPageMenuItems = useCallback((tabId, ctxX, ctxY) => {
    const tab = tabs.find(t => t.id === tabId);
    if (!tab) return [];
    const isBlank = !tab.url || tab.url === 'about:blank';
    const bookmarked = !isBlank && !isIncognitoWindow && isBookmarked(tab.url);

    return [
      {
        label: 'Back',
        icon: <ArrowLeft size={14} />,
        shortcut: 'Alt+←',
        disabled: !tab.canGoBack,
        onClick: () => goBack(tabId)
      },
      {
        label: 'Forward',
        icon: <ArrowRight size={14} />,
        shortcut: 'Alt+→',
        disabled: !tab.canGoForward,
        onClick: () => goForward(tabId)
      },
      {
        label: 'Reload',
        icon: <RotateCw size={14} />,
        shortcut: 'Ctrl+R',
        disabled: isBlank,
        onClick: () => reloadTab(tabId)
      },
      { divider: true },
      {
        label: bookmarked ? 'Remove Bookmark' : 'Bookmark Page',
        icon: bookmarked ? <BookmarkCheck size={14} /> : <Bookmark size={14} />,
        shortcut: 'Ctrl+D',
        disabled: isBlank || isIncognitoWindow,
        onClick: () => toggleBookmark(tab)
      },
      {
        label: 'Copy Page URL',
        icon: <Copy size={14} />,
        disabled: isBlank,
        onClick: () => { if (tab.url) navigator.clipboard.writeText(tab.url).catch(() => {}); }
      },
      {
        label: 'Open URL in New Tab',
        icon: <ExternalLink size={14} />,
        disabled: isBlank,
        onClick: () => { if (tab.url) addTab({ url: tab.url }); }
      },
      {
        label: 'Search selected text',
        icon: <Search size={14} />,
        onClick: () => {
          // Try to get selected text from inside the active webview first, then fall back to outer frame
          const webview = webviewRefs.current[tabId];
          if (webview && typeof webview.executeJavaScript === 'function') {
            webview.executeJavaScript('window.getSelection().toString()').then(sel => {
              const text = sel?.trim();
              if (text) addTab({ url: `https://www.google.com/search?q=${encodeURIComponent(text)}` });
            }).catch(() => {});
          } else {
            const sel = window.getSelection()?.toString()?.trim();
            if (sel) addTab({ url: `https://www.google.com/search?q=${encodeURIComponent(sel)}` });
          }
        }
      },
      { divider: true },
      {
        label: 'Save Page As…',
        icon: <Save size={14} />,
        shortcut: 'Ctrl+S',
        disabled: isBlank,
        onClick: () => saveActivePage()
      },
      {
        label: 'Print…',
        icon: <Printer size={14} />,
        shortcut: 'Ctrl+P',
        disabled: isBlank,
        onClick: () => printActivePage()
      },
      {
        label: 'View Page Source',
        icon: <Code2 size={14} />,
        shortcut: 'Ctrl+U',
        disabled: isBlank,
        onClick: () => viewSource()
      },
      { divider: true },
      {
        label: 'Inspect Element',
        icon: <Code2 size={14} />,
        shortcut: 'F12',
        // Pass the right-click coordinates so DevTools highlights the exact element
        onClick: () => inspectElement(ctxX, ctxY)
      }
    ];
  }, [tabs, isIncognitoWindow, isBookmarked, goBack, goForward, reloadTab, toggleBookmark, addTab, saveActivePage, printActivePage, viewSource, inspectElement]);

  return (
    <>
      {pageCtx && (
        <ContextMenu
          x={pageCtx.x}
          y={pageCtx.y}
          items={buildPageMenuItems(pageCtx.tabId, pageCtx.x, pageCtx.y)}
          onClose={() => setPageCtx(null)}
        />
      )}
    <div
      style={{
        flex: 1,
        position: 'relative',
        width: '100%',
        height: '100%',
        overflow: 'hidden',
        background: 'var(--bg-base)'
      }}
    >
      {tabs.map((tab) => {
        const isActive = tab.id === activeTabId;
        const isBlank = !tab.url || tab.url === 'about:blank';

        return (
          <div
            key={tab.id}
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              width: '100%',
              height: '100%',
              display: isActive ? 'block' : 'none'
            }}
            onContextMenu={(e) => handlePageContextMenu(e, tab.id)}
          >
            {isBlank ? (
              <NewTabPage />
            ) : (
              <WebviewItem
                tab={tab}
                isActive={isActive}
                activeProfileId={activeProfileId}
                webviewRefs={webviewRefs}
                updateTab={updateTab}
                logHistory={logHistory}
                addTab={addTab}
                onContextMenu={(x, y) => handleWebviewContextMenu(x, y, tab.id)}
              />
            )}
          </div>
        );
      })}
    </div>
    </>
  );
}

function getChromeErrorInfo(errorCode, errorDescription, url) {
  let hostname = '';
  try {
    hostname = new URL(url).hostname || url;
  } catch {
    hostname = url || 'This site';
  }

  let codeName = errorDescription || 'ERR_CONNECTION_FAILED';
  let message = `${hostname} took too long to respond.`;
  let suggestions = [
    'Checking the connection',
    'Checking the proxy and the firewall',
    'Running Windows Network Diagnostics'
  ];

  if (errorCode === -105 || codeName.includes('NAME_NOT_RESOLVED') || codeName.includes('NXDOMAIN')) {
    codeName = 'DNS_PROBE_FINISHED_NXDOMAIN';
    message = `Check if there is a typo in ${hostname}.`;
    suggestions = [
      `If spelling is correct, try running Windows Network Diagnostics.`,
      'Checking the proxy, firewall, and DNS configuration'
    ];
  } else if (errorCode === -106 || codeName.includes('INTERNET_DISCONNECTED')) {
    codeName = 'ERR_INTERNET_DISCONNECTED';
    message = 'Try: Checking the network cables, modem, and router';
    suggestions = [
      'Reconnecting to Wi-Fi',
      'Running Windows Network Diagnostics'
    ];
  } else if (errorCode === -102 || codeName.includes('CONNECTION_REFUSED')) {
    codeName = 'ERR_CONNECTION_REFUSED';
    message = `${hostname} refused to connect.`;
    suggestions = [
      'Checking the connection',
      'Checking the proxy and the firewall'
    ];
  } else if (errorCode === -118 || codeName.includes('TIMED_OUT')) {
    codeName = 'ERR_CONNECTION_TIMED_OUT';
    message = `${hostname} took too long to respond.`;
    suggestions = [
      'Checking the connection',
      'Checking the proxy and the firewall'
    ];
  } else if (errorCode === -109 || codeName.includes('ADDRESS_UNREACHABLE')) {
    codeName = 'ERR_ADDRESS_UNREACHABLE';
    message = `${hostname} is unreachable.`;
  } else if (errorCode <= -200 && errorCode >= -202) {
    codeName = 'ERR_CERT_COMMON_NAME_INVALID';
    message = `Your connection to ${hostname} is not private.`;
    suggestions = [
      'The site may be configured incorrectly',
      'Attackers might be trying to steal your information'
    ];
  }

  return { hostname, codeName, message, suggestions };
}

function ChromeErrorPage({ loadError, onReload }) {
  const { hostname, codeName, message, suggestions } = getChromeErrorInfo(
    loadError?.code,
    loadError?.description,
    loadError?.url
  );

  return (
    <div
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'var(--bg-base, #202124)',
        color: 'var(--text-primary, #e8eaed)',
        fontFamily: 'Segoe UI, Roboto, Helvetica, Arial, sans-serif',
        padding: '40px 24px',
        overflowY: 'auto',
        userSelect: 'text',
        zIndex: 10
      }}
    >
      <div
        style={{
          maxWidth: '560px',
          width: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-start',
          gap: '16px'
        }}
      >
        {/* Chrome Folded Document with Sad Face Icon */}
        <div style={{ marginBottom: '6px' }}>
          <svg width="56" height="56" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path
              d="M12 6C9.79086 6 8 7.79086 8 10V38C8 40.2091 9.79086 42 12 42H36C38.2091 42 40 40.2091 40 38V18L28 6H12Z"
              stroke="#9aa0a6"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M28 6V18H40"
              stroke="#9aa0a6"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="18" cy="25" r="1.8" fill="#9aa0a6" />
            <circle cx="28" cy="25" r="1.8" fill="#9aa0a6" />
            <path
              d="M18 33C19.8 30.5 22.5 29.5 24.5 29.5C26.5 29.5 29.2 30.5 31 33"
              stroke="#9aa0a6"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </svg>
        </div>

        {/* Main Heading */}
        <h1
          style={{
            fontSize: '24px',
            fontWeight: 500,
            margin: 0,
            color: 'var(--text-primary, #e8eaed)',
            letterSpacing: '-0.2px'
          }}
        >
          This site can’t be reached
        </h1>

        {/* Subtitle / Hostname Explanation */}
        <div
          style={{
            fontSize: '14px',
            color: 'var(--text-secondary, #9aa0a6)',
            lineHeight: 1.6
          }}
        >
          {message}
        </div>

        {/* Suggestions List */}
        {suggestions && suggestions.length > 0 && (
          <div style={{ marginTop: '4px', width: '100%' }}>
            <div
              style={{
                fontSize: '14px',
                color: 'var(--text-secondary, #9aa0a6)',
                marginBottom: '8px'
              }}
            >
              Try:
            </div>
            <ul
              style={{
                margin: '0',
                paddingLeft: '22px',
                fontSize: '14px',
                color: 'var(--text-secondary, #9aa0a6)',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                lineHeight: 1.5
              }}
            >
              {suggestions.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Blue Reload Button (Chrome style) */}
        <div style={{ marginTop: '16px' }}>
          <button
            onClick={onReload}
            style={{
              background: '#1a73e8',
              color: '#ffffff',
              border: 'none',
              padding: '9px 24px',
              borderRadius: '4px',
              fontSize: '13px',
              fontWeight: 500,
              cursor: 'pointer',
              transition: 'background 0.15s ease',
              boxShadow: '0 1px 3px rgba(0,0,0,0.2)'
            }}
            onMouseEnter={(e) => (e.currentTarget.style.background = '#1557b0')}
            onMouseLeave={(e) => (e.currentTarget.style.background = '#1a73e8')}
          >
            Reload
          </button>
        </div>

        {/* Chromium Error Code Label */}
        <div
          style={{
            marginTop: '24px',
            fontSize: '11px',
            color: 'var(--text-muted, #70757a)',
            fontFamily: 'Consolas, monospace',
            letterSpacing: '0.5px'
          }}
        >
          {codeName}
        </div>
      </div>
    </div>
  );
}

function WebviewItem({
  tab,
  isActive,
  activeProfileId,
  webviewRefs,
  updateTab,
  logHistory,
  addTab,
  onContextMenu
}) {
  const elRef = useRef(null);

  const handleReload = () => {
    updateTab(tab.id, { loadError: null, isLoading: true });
    const webview = elRef.current;
    if (webview) {
      try {
        const p = webview.loadURL(tab.loadError?.url || tab.url);
        if (p?.catch) p.catch(() => {});
      } catch {
        webview.reload();
      }
    }
  };

  useLayoutEffect(() => {
    const webview = elRef.current;
    if (!webview) return;

    webviewRefs.current[tab.id] = webview;
    webview.dataset.agentDomReady = 'false';

    const handleDidStartLoading = () => {
      webview.dataset.agentDomReady = 'false';
      updateTab(tab.id, { isLoading: true, loadError: null });
    };

    const handleDomReady = () => {
      webview.dataset.agentDomReady = 'true';
    };

    const handleDidStopLoading = () => {
      webview.dataset.agentDomReady = 'true';
      updateTab(tab.id, {
        isLoading: false,
        canGoBack: webview.canGoBack ? webview.canGoBack() : false,
        canGoForward: webview.canGoForward ? webview.canGoForward() : false
      });
    };

    const handlePageTitleUpdated = (e) => {
      if (e.title && !tab.loadError) {
        updateTab(tab.id, { title: e.title });
      }
    };

    const handlePageFaviconUpdated = (e) => {
      if (e.favicons && e.favicons.length > 0 && !tab.loadError) {
        updateTab(tab.id, { favicon: e.favicons[0] });
      }
    };

    const handleDidNavigate = (e) => {
      // Ignore subframe / iframe navigations natively
      if (e.isMainFrame === false) return;

      const navUrl = (webview.getURL && typeof webview.getURL === 'function') ? webview.getURL() : e.url;
      if (navUrl && !navUrl.startsWith('about:')) {
        updateTab(tab.id, {
          url: navUrl,
          loadError: null,
          canGoBack: webview.canGoBack ? webview.canGoBack() : false,
          canGoForward: webview.canGoForward ? webview.canGoForward() : false
        });
        if (!tab.isIncognito) {
          logHistory(navUrl, webview.getTitle ? webview.getTitle() : navUrl, tab.favicon);
        }
      }
    };

    const handleDidNavigateInPage = (e) => {
      // Ignore subframe / iframe in-page navigations natively
      if (e.isMainFrame === false) return;

      const navUrl = (webview.getURL && typeof webview.getURL === 'function') ? webview.getURL() : e.url;
      if (navUrl && !navUrl.startsWith('about:')) {
        updateTab(tab.id, {
          url: navUrl,
          loadError: null,
          canGoBack: webview.canGoBack ? webview.canGoBack() : false,
          canGoForward: webview.canGoForward ? webview.canGoForward() : false
        });
      }
    };

    const handleNewWindow = (e) => {
      if (typeof e.preventDefault === 'function') e.preventDefault();
      if (e.url && !e.url.startsWith('about:blank')) {
        addTab({ url: e.url, isIncognito: tab.isIncognito });
      }
    };

    const handleDidFailLoad = (e) => {
      // Ignore ERR_ABORTED (-3) which happens during standard redirects / page stops
      if (e.errorCode === -3) {
        return;
      }

      console.error(
        `Navigation error: code ${e.errorCode} (${e.errorDescription}) loading '${e.validatedURL || tab.url}'`
      );

      if (e.errorCode && e.isMainFrame !== false) {
        let hostname = '';
        try {
          hostname = new URL(e.validatedURL || tab.url).hostname;
        } catch {
          hostname = e.validatedURL || tab.url;
        }
        updateTab(tab.id, {
          isLoading: false,
          title: hostname ? `${hostname} - Error` : 'This site can’t be reached',
          loadError: {
            code: e.errorCode,
            description: e.errorDescription,
            url: e.validatedURL || tab.url
          }
        });
      }
    };

    webview.addEventListener('did-start-loading', handleDidStartLoading);
    webview.addEventListener('dom-ready', handleDomReady);
    webview.addEventListener('did-stop-loading', handleDidStopLoading);
    webview.addEventListener('page-title-updated', handlePageTitleUpdated);
    webview.addEventListener('page-favicon-updated', handlePageFaviconUpdated);
    webview.addEventListener('did-navigate', handleDidNavigate);
    webview.addEventListener('did-navigate-in-page', handleDidNavigateInPage);
    webview.addEventListener('new-window', handleNewWindow);
    webview.addEventListener('did-fail-load', handleDidFailLoad);

    // Right-click inside the webview fires a native 'context-menu' event (not a DOM event).
    // e.x / e.y are relative to the webview element — convert to window coords by adding
    // the webview's bounding rect so the menu renders at the exact click position.
    const handleContextMenu = (e) => {
      if (typeof onContextMenu === 'function') {
        const rect = webview.getBoundingClientRect();
        onContextMenu(rect.left + e.x, rect.top + e.y);
      }
    };
    webview.addEventListener('context-menu', handleContextMenu);

    return () => {
      if (webviewRefs.current[tab.id] === webview) {
        delete webviewRefs.current[tab.id];
      }
      webview.removeEventListener('did-start-loading', handleDidStartLoading);
      webview.removeEventListener('dom-ready', handleDomReady);
      webview.removeEventListener('did-stop-loading', handleDidStopLoading);
      webview.removeEventListener('page-title-updated', handlePageTitleUpdated);
      webview.removeEventListener('page-favicon-updated', handlePageFaviconUpdated);
      webview.removeEventListener('did-navigate', handleDidNavigate);
      webview.removeEventListener('did-navigate-in-page', handleDidNavigateInPage);
      webview.removeEventListener('new-window', handleNewWindow);
      webview.removeEventListener('did-fail-load', handleDidFailLoad);
      webview.removeEventListener('context-menu', handleContextMenu);
    };
  }, [tab.id, tab.isIncognito, tab.loadError, onContextMenu]);

  // Determine partition: in-memory for incognito, persistent per profile
  const partition = tab.isIncognito
    ? 'in-memory-incognito'
    : `persist:profile_${activeProfileId || 'default'}`;

  return (
    <div style={{ width: '100%', height: '100%', position: 'relative' }}>
      {/* Chrome "This site can’t be reached" Error Page */}
      {tab.loadError && (
        <ChromeErrorPage loadError={tab.loadError} onReload={handleReload} />
      )}

      <webview
        ref={elRef}
        src={tab.url}
        partition={partition}
        style={{
          width: '100%',
          height: '100%',
          border: 'none',
          display: tab.loadError ? 'none' : 'flex'
        }}
      />
    </div>
  );
}
