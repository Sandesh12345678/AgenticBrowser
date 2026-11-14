import React, { useState, useEffect, useRef } from 'react';
import { useBrowser } from '../context/BrowserContext';
import { ChevronUp, ChevronDown, X } from 'lucide-react';

export default function FindInPage() {
  const { isFindOpen, setIsFindOpen, webviewRefs, activeTabId, activeTab } = useBrowser();
  const [searchText, setSearchText] = useState('');
  const [matchOrdinal, setMatchOrdinal] = useState(0);
  const [matchCount, setMatchCount] = useState(0);
  const inputRef = useRef(null);

  // Focus input whenever Find bar is opened
  useEffect(() => {
    if (isFindOpen) {
      setTimeout(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      }, 50);
    } else {
      setSearchText('');
      setMatchOrdinal(0);
      setMatchCount(0);
      const webview = webviewRefs.current[activeTabId];
      if (webview?.stopFindInPage) {
        try {
          webview.stopFindInPage('clearSelection');
        } catch {}
      }
    }
  }, [isFindOpen, activeTabId]);

  // Listen to webview found-in-page events
  useEffect(() => {
    const webview = webviewRefs.current[activeTabId];
    if (!webview) return;

    const handleFoundInPage = (e) => {
      if (e.result) {
        setMatchOrdinal(e.result.activeMatchOrdinal || 0);
        setMatchCount(e.result.matches || 0);
      }
    };

    webview.addEventListener('found-in-page', handleFoundInPage);
    return () => {
      webview.removeEventListener('found-in-page', handleFoundInPage);
    };
  }, [activeTabId, webviewRefs]);

  if (!isFindOpen) return null;

  const handleSearchChange = (val) => {
    setSearchText(val);
    const webview = webviewRefs.current[activeTabId];
    if (!webview) return;

    if (val.trim()) {
      webview.findInPage(val, { forward: true, findNext: false });
    } else {
      webview.stopFindInPage('clearSelection');
      setMatchOrdinal(0);
      setMatchCount(0);
    }
  };

  const findNext = () => {
    const webview = webviewRefs.current[activeTabId];
    if (webview && searchText.trim()) {
      webview.findInPage(searchText, { forward: true, findNext: true });
    }
  };

  const findPrevious = () => {
    const webview = webviewRefs.current[activeTabId];
    if (webview && searchText.trim()) {
      webview.findInPage(searchText, { forward: false, findNext: true });
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (e.shiftKey) {
        findPrevious();
      } else {
        findNext();
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setIsFindOpen(false);
    }
  };

  const handleClose = () => {
    setIsFindOpen(false);
  };

  return (
    <div
      className="glass-panel animate-scale-up"
      style={{
        position: 'absolute',
        top: '12px',
        right: '24px',
        zIndex: 200,
        display: 'flex',
        alignItems: 'center',
        gap: '6px',
        padding: '6px 10px',
        borderRadius: '10px',
        background: 'var(--bg-chrome, #1e293b)',
        border: '1px solid var(--border-medium, rgba(255, 255, 255, 0.15))',
        boxShadow: '0 8px 24px rgba(0, 0, 0, 0.35)',
        width: '310px'
      }}
      onClick={(e) => e.stopPropagation()}
    >
      <input
        ref={inputRef}
        type="text"
        placeholder="Find on page"
        value={searchText}
        onChange={(e) => handleSearchChange(e.target.value)}
        onKeyDown={handleKeyDown}
        className="input-field"
        style={{
          flex: 1,
          height: '28px',
          fontSize: '12px',
          padding: '0 8px',
          borderRadius: '6px',
          background: 'var(--bg-card, #0f172a)'
        }}
      />

      <span
        style={{
          fontSize: '11px',
          color: matchCount > 0 ? 'var(--text-secondary)' : 'var(--text-muted)',
          minWidth: '45px',
          textAlign: 'center',
          userSelect: 'none'
        }}
      >
        {searchText.trim() ? `${matchOrdinal}/${matchCount}` : '0/0'}
      </span>

      <div style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
        <button
          className="btn-icon"
          style={{ width: '24px', height: '24px' }}
          onClick={findPrevious}
          title="Previous match (Shift+Enter or Ctrl+Shift+G)"
          disabled={!searchText.trim() || matchCount === 0}
        >
          <ChevronUp size={14} />
        </button>
        <button
          className="btn-icon"
          style={{ width: '24px', height: '24px' }}
          onClick={findNext}
          title="Next match (Enter or Ctrl+G or F3)"
          disabled={!searchText.trim() || matchCount === 0}
        >
          <ChevronDown size={14} />
        </button>
        <button
          className="btn-icon"
          style={{ width: '24px', height: '24px', marginLeft: '2px' }}
          onClick={handleClose}
          title="Close (Esc)"
        >
          <X size={14} />
        </button>
      </div>
    </div>
  );
}
