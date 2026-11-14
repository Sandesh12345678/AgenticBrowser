import React, { useEffect, useRef } from 'react';
import { useBrowser } from '../context/BrowserContext';
import NewTabPage from './NewTabPage';

export default function WebviewContainer() {
  const {
    tabs,
    activeTabId,
    updateTab,
    webviewRefs,
    logHistory,
    addTab,
    activeProfileId
  } = useBrowser();

  return (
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
              />
            )}
          </div>
        );
      })}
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
  addTab
}) {
  const elRef = useRef(null);

  useEffect(() => {
    const webview = elRef.current;
    if (!webview) return;

    webviewRefs.current[tab.id] = webview;

    const handleDidStartLoading = () => {
      updateTab(tab.id, { isLoading: true });
    };

    const handleDidStopLoading = () => {
      updateTab(tab.id, {
        isLoading: false,
        canGoBack: webview.canGoBack ? webview.canGoBack() : false,
        canGoForward: webview.canGoForward ? webview.canGoForward() : false
      });
    };

    const handlePageTitleUpdated = (e) => {
      if (e.title) {
        updateTab(tab.id, { title: e.title });
      }
    };

    const handlePageFaviconUpdated = (e) => {
      if (e.favicons && e.favicons.length > 0) {
        updateTab(tab.id, { favicon: e.favicons[0] });
      }
    };

    const handleDidNavigate = (e) => {
      if (e.url && !e.url.startsWith('about:')) {
        updateTab(tab.id, {
          url: e.url,
          canGoBack: webview.canGoBack ? webview.canGoBack() : false,
          canGoForward: webview.canGoForward ? webview.canGoForward() : false
        });
        if (!tab.isIncognito) {
          logHistory(e.url, webview.getTitle ? webview.getTitle() : e.url, tab.favicon);
        }
      }
    };

    const handleDidNavigateInPage = (e) => {
      if (e.url && !e.url.startsWith('about:')) {
        updateTab(tab.id, {
          url: e.url,
          canGoBack: webview.canGoBack ? webview.canGoBack() : false,
          canGoForward: webview.canGoForward ? webview.canGoForward() : false
        });
      }
    };

    const handleNewWindow = (e) => {
      if (e.url) {
        addTab({ url: e.url, isIncognito: tab.isIncognito });
      }
    };

    const handleDidFailLoad = (e) => {
      if (e.errorCode && e.errorCode !== -3) { // -3 is aborted navigation, ignore
        updateTab(tab.id, {
          isLoading: false,
          title: 'Page Load Error',
          loadError: { code: e.errorCode, description: e.errorDescription, url: e.validatedURL }
        });
      }
    };

    webview.addEventListener('did-start-loading', handleDidStartLoading);
    webview.addEventListener('did-stop-loading', handleDidStopLoading);
    webview.addEventListener('page-title-updated', handlePageTitleUpdated);
    webview.addEventListener('page-favicon-updated', handlePageFaviconUpdated);
    webview.addEventListener('did-navigate', handleDidNavigate);
    webview.addEventListener('did-navigate-in-page', handleDidNavigateInPage);
    webview.addEventListener('new-window', handleNewWindow);
    webview.addEventListener('did-fail-load', handleDidFailLoad);

    return () => {
      webview.removeEventListener('did-start-loading', handleDidStartLoading);
      webview.removeEventListener('did-stop-loading', handleDidStopLoading);
      webview.removeEventListener('page-title-updated', handlePageTitleUpdated);
      webview.removeEventListener('page-favicon-updated', handlePageFaviconUpdated);
      webview.removeEventListener('did-navigate', handleDidNavigate);
      webview.removeEventListener('did-navigate-in-page', handleDidNavigateInPage);
      webview.removeEventListener('new-window', handleNewWindow);
      webview.removeEventListener('did-fail-load', handleDidFailLoad);
    };
  }, [tab.id, tab.isIncognito]);

  // Determine partition: in-memory for incognito, persistent per profile
  const partition = tab.isIncognito
    ? 'in-memory-incognito'
    : `persist:profile_${activeProfileId}`;

  return (
    <webview
      ref={elRef}
      src={tab.url}
      partition={partition}
      style={{
        width: '100%',
        height: '100%',
        border: 'none',
        display: 'flex'
      }}
      allowpopups="true"
    />
  );
}
