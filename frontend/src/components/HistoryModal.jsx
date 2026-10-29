import React, { useState } from 'react';
import { useBrowser } from '../context/BrowserContext';
import { X, Search, Trash2, Globe, Clock, ExternalLink } from 'lucide-react';

export default function HistoryModal() {
  const {
    isHistoryOpen,
    setIsHistoryOpen,
    history,
    removeHistoryItem,
    clearAllHistory,
    navigateTo,
    addTab
  } = useBrowser();

  const [searchQuery, setSearchQuery] = useState('');

  if (!isHistoryOpen) return null;

  const filteredHistory = history.filter(item => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (item.title && item.title.toLowerCase().includes(q)) || (item.url && item.url.toLowerCase().includes(q));
  });

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'var(--bg-modal-backdrop)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 200
      }}
      onClick={() => setIsHistoryOpen(false)}
    >
      <div
        className="glass-panel animate-scale-up"
        style={{
          width: '720px',
          height: '540px',
          borderRadius: '16px',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          boxShadow: 'var(--shadow-modal)'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            padding: '16px 20px',
            borderBottom: '1px solid var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'var(--bg-chrome)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Clock size={20} color="var(--accent-primary)" />
            <h2 style={{ fontSize: '16px', fontWeight: 600, color: 'var(--text-primary)' }}>
              Browsing History
            </h2>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
              ({filteredHistory.length} items)
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {history.length > 0 && (
              <button
                onClick={() => {
                  if (confirm('Are you sure you want to clear all browsing history?')) {
                    clearAllHistory();
                  }
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  background: 'rgba(239, 68, 68, 0.15)',
                  border: '1px solid rgba(239, 68, 68, 0.3)',
                  color: '#ef4444',
                  padding: '6px 12px',
                  borderRadius: '8px',
                  fontSize: '12px',
                  fontWeight: 500,
                  cursor: 'pointer'
                }}
              >
                <Trash2 size={13} />
                <span>Clear All</span>
              </button>
            )}
            <button className="btn-icon" onClick={() => setIsHistoryOpen(false)}>
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Search Bar */}
        <div style={{ padding: '12px 20px', borderBottom: '1px solid var(--border-subtle)', background: 'var(--bg-surface)' }}>
          <div style={{ position: 'relative' }}>
            <Search size={15} color="var(--text-muted)" style={{ position: 'absolute', left: '12px', top: '10px' }} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search history..."
              className="input-field"
              style={{ paddingLeft: '36px' }}
            />
          </div>
        </div>

        {/* History List */}
        <div style={{ flex: 1, padding: '16px 20px', overflowY: 'auto', background: 'var(--bg-surface)' }}>
          {filteredHistory.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--text-muted)' }}>
              <Clock size={36} style={{ marginBottom: '12px', opacity: 0.3 }} />
              <p style={{ fontSize: '14px' }}>No browsing history found</p>
              <p style={{ fontSize: '12px', marginTop: '4px' }}>Web pages you visit will appear here</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {filteredHistory.map((item) => (
                <div
                  key={item.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '8px 12px',
                    borderRadius: '8px',
                    background: 'var(--bg-card)',
                    border: '1px solid var(--border-subtle)',
                    transition: 'all 0.15s ease'
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--bg-card-hover)'; e.currentTarget.style.borderColor = 'var(--border-accent)'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = 'var(--bg-card)'; e.currentTarget.style.borderColor = 'var(--border-subtle)'; }}
                >
                  <div
                    onClick={() => {
                      navigateTo(item.url);
                      setIsHistoryOpen(false);
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '12px',
                      flex: 1,
                      overflow: 'hidden',
                      cursor: 'pointer'
                    }}
                  >
                    {item.favicon_url ? (
                      <img
                        src={item.favicon_url}
                        alt=""
                        style={{ width: '16px', height: '16px', borderRadius: '3px' }}
                        onError={(e) => { e.target.style.display = 'none'; }}
                      />
                    ) : (
                      <Globe size={16} color="var(--text-muted)" />
                    )}

                    <div style={{ flex: 1, overflow: 'hidden' }}>
                      <div style={{ fontSize: '13px', fontWeight: 500, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {item.title}
                      </div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {item.url}
                      </div>
                    </div>

                    <span style={{ fontSize: '11px', color: 'var(--text-muted)', marginRight: '8px', whiteSpace: 'nowrap' }}>
                      {new Date(item.visited_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <button
                      className="btn-icon"
                      onClick={() => {
                        addTab({ url: item.url });
                        setIsHistoryOpen(false);
                      }}
                      title="Open in new tab"
                    >
                      <ExternalLink size={14} />
                    </button>
                    <button
                      className="btn-icon"
                      onClick={() => removeHistoryItem(item.id)}
                      title="Delete from history"
                    >
                      <Trash2 size={14} color="#f43f5e" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
