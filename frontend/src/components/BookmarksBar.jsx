import React from 'react';
import { useBrowser } from '../context/BrowserContext';
import { Globe, Plus, Bookmark } from 'lucide-react';

export default function BookmarksBar() {
  const { bookmarks, navigateTo, settings, toggleBookmark, activeTab } = useBrowser();

  if (!settings.bookmarks_bar_visible) return null;

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '4px',
        padding: '3px 12px',
        background: 'var(--bg-chrome)',
        borderBottom: '1px solid var(--border-subtle)',
        overflowX: 'auto',
        scrollbarWidth: 'none',
        height: '28px',
        userSelect: 'none'
      }}
    >
      {bookmarks.map((bm) => (
        <div
          key={bm.id}
          onClick={() => navigateTo(bm.url)}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            padding: '2px 8px',
            borderRadius: '4px',
            fontSize: '11px',
            color: 'var(--text-secondary)',
            cursor: 'pointer',
            whiteSpace: 'nowrap',
            transition: 'all 0.15s ease'
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = 'var(--border-subtle)';
            e.currentTarget.style.color = 'var(--text-primary)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = 'transparent';
            e.currentTarget.style.color = 'var(--text-secondary)';
          }}
          title={bm.url}
        >
          {bm.favicon_url ? (
            <img
              src={bm.favicon_url}
              alt=""
              style={{ width: '12px', height: '12px', borderRadius: '2px' }}
              onError={(e) => { e.target.style.display = 'none'; }}
            />
          ) : (
            <Globe size={11} color="var(--text-muted)" />
          )}
          <span>{bm.title}</span>
        </div>
      ))}

      {bookmarks.length === 0 && (
        <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
          Bookmarks will appear here for fast access.
        </span>
      )}
    </div>
  );
}
