import React, { useState } from 'react';
import { useBrowser } from '../context/BrowserContext';
import { X, Search, Bookmark, Trash2, Globe, ExternalLink } from 'lucide-react';
import { api } from '../services/api';

export default function BookmarksModal() {
  const {
    isBookmarksOpen,
    setIsBookmarksOpen,
    bookmarks,
    setBookmarks,
    navigateTo,
    addTab
  } = useBrowser();

  const [searchQuery, setSearchQuery] = useState('');

  if (!isBookmarksOpen) return null;

  const filtered = bookmarks.filter(b => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (b.title && b.title.toLowerCase().includes(q)) || (b.url && b.url.toLowerCase().includes(q));
  });

  const handleDelete = async (id) => {
    setBookmarks(prev => prev.filter(b => b.id !== id));
    try {
      await api.deleteBookmark(id);
    } catch (err) {
      console.warn('Failed to delete bookmark:', err);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.7)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 200
      }}
      onClick={() => setIsBookmarksOpen(false)}
    >
      <div
        className="glass-panel animate-scale-up"
        style={{
          width: '680px',
          height: '500px',
          borderRadius: '16px',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          boxShadow: 'var(--shadow-lg), 0 0 30px rgba(0, 0, 0, 0.8)'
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
            <Bookmark size={20} color="var(--accent-primary)" />
            <h2 style={{ fontSize: '16px', fontWeight: 600, color: 'var(--text-primary)' }}>
              Bookmarks Manager
            </h2>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
              ({filtered.length} bookmarks)
            </span>
          </div>
          <button className="btn-icon" onClick={() => setIsBookmarksOpen(false)}>
            <X size={18} />
          </button>
        </div>

        {/* Search Bar */}
        <div style={{ padding: '12px 20px', borderBottom: '1px solid var(--border-subtle)', background: 'var(--bg-surface)' }}>
          <div style={{ position: 'relative' }}>
            <Search size={15} color="var(--text-muted)" style={{ position: 'absolute', left: '12px', top: '10px' }} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search bookmarks..."
              className="input-field"
              style={{ paddingLeft: '36px' }}
            />
          </div>
        </div>

        {/* List */}
        <div style={{ flex: 1, padding: '16px 20px', overflowY: 'auto', background: 'var(--bg-surface)' }}>
          {filtered.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--text-muted)' }}>
              <Bookmark size={36} style={{ marginBottom: '12px', opacity: 0.3 }} />
              <p style={{ fontSize: '14px' }}>No bookmarks found</p>
              <p style={{ fontSize: '12px', marginTop: '4px' }}>Click the star icon in the address bar to bookmark any page</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {filtered.map((item) => (
                <div
                  key={item.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '8px 12px',
                    borderRadius: '8px',
                    background: 'rgba(30, 41, 59, 0.3)',
                    border: '1px solid var(--border-subtle)',
                    transition: 'all 0.15s ease'
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(30, 41, 59, 0.6)'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(30, 41, 59, 0.3)'; }}
                >
                  <div
                    onClick={() => {
                      navigateTo(item.url);
                      setIsBookmarksOpen(false);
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
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <button
                      className="btn-icon"
                      onClick={() => {
                        addTab({ url: item.url });
                        setIsBookmarksOpen(false);
                      }}
                      title="Open in new tab"
                    >
                      <ExternalLink size={14} />
                    </button>
                    <button
                      className="btn-icon"
                      onClick={() => handleDelete(item.id)}
                      title="Delete bookmark"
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
