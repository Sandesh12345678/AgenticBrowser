import React, { useState } from 'react';
import { useBrowser } from '../context/BrowserContext';
import { Globe, Plus, Bookmark, X, Pencil, Trash2, ExternalLink } from 'lucide-react';

export default function BookmarksBar() {
  const {
    bookmarks,
    navigateTo,
    settings,
    addBookmark,
    updateBookmark,
    deleteBookmark,
    activeTab,
    addTab
  } = useBrowser();

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [contextMenu, setContextMenu] = useState(null); // { id, x, y }

  if (!settings.bookmarks_bar_visible) return null;

  const handleOpenAdd = () => {
    setTitle(activeTab && activeTab.url !== 'about:blank' ? activeTab.title || '' : '');
    setUrl(activeTab && activeTab.url !== 'about:blank' ? activeTab.url : 'https://');
    setEditingId(null);
    setIsAddOpen(true);
  };

  const handleOpenEdit = (bm, e) => {
    e.stopPropagation();
    setContextMenu(null);
    setTitle(bm.title);
    setUrl(bm.url);
    setEditingId(bm.id);
    setIsAddOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!title.trim() || !url.trim()) return;

    let finalUrl = url.trim();
    if (!/^https?:\/\//i.test(finalUrl)) finalUrl = 'https://' + finalUrl;

    if (editingId) {
      await updateBookmark(editingId, { title: title.trim(), url: finalUrl });
    } else {
      await addBookmark({
        title: title.trim(),
        url: finalUrl,
        favicon_url: `https://www.google.com/s2/favicons?domain=${encodeURIComponent(finalUrl)}&sz=32`
      });
    }

    setIsAddOpen(false);
  };

  return (
    <>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '4px',
          padding: '2px 10px',
          background: 'var(--bg-chrome)',
          borderBottom: '1px solid var(--border-subtle)',
          overflowX: 'auto',
          scrollbarWidth: 'none',
          height: '30px',
          userSelect: 'none',
          transition: 'background-color 0.25s ease'
        }}
      >
        {/* Bookmarks List */}
        {bookmarks.map((bm) => (
          <div
            key={bm.id}
            onClick={() => navigateTo(bm.url)}
            onContextMenu={(e) => {
              e.preventDefault();
              setContextMenu({ id: bm.id, x: e.clientX, y: e.clientY, bm });
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '2px 8px',
              borderRadius: '6px',
              fontSize: '11px',
              color: 'var(--text-secondary)',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              maxWidth: '180px',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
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
            title={`${bm.title}\n${bm.url}\n(Right-click for options)`}
          >
            {bm.favicon_url ? (
              <img
                src={bm.favicon_url}
                alt=""
                style={{ width: '13px', height: '13px', borderRadius: '2px', flexShrink: 0 }}
                onError={(e) => { e.target.style.display = 'none'; }}
              />
            ) : (
              <Globe size={12} color="var(--text-muted)" style={{ flexShrink: 0 }} />
            )}
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {bm.title}
            </span>
          </div>
        ))}

        {/* Quick Add Bookmark Button */}
        <button
          onClick={handleOpenAdd}
          style={{
            background: 'transparent',
            border: 'none',
            color: 'var(--text-muted)',
            cursor: 'pointer',
            padding: '2px 6px',
            borderRadius: '4px',
            display: 'flex',
            alignItems: 'center',
            gap: '3px',
            fontSize: '11px'
          }}
          title="Add bookmark"
          onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--accent-primary)'; e.currentTarget.style.background = 'var(--border-subtle)'; }}
          onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-muted)'; e.currentTarget.style.background = 'transparent'; }}
        >
          <Plus size={12} />
          {bookmarks.length === 0 && <span>Add bookmark</span>}
        </button>
      </div>

      {/* Context Menu on Right Click */}
      {contextMenu && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            zIndex: 500
          }}
          onClick={() => setContextMenu(null)}
          onContextMenu={(e) => { e.preventDefault(); setContextMenu(null); }}
        >
          <div
            className="glass-panel animate-scale-up"
            style={{
              position: 'absolute',
              top: `${contextMenu.y}px`,
              left: `${contextMenu.x}px`,
              padding: '4px',
              borderRadius: '8px',
              minWidth: '150px',
              boxShadow: 'var(--shadow-lg)'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              onClick={() => {
                addTab({ url: contextMenu.bm.url });
                setContextMenu(null);
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '6px 10px',
                fontSize: '11px',
                color: 'var(--text-primary)',
                borderRadius: '4px',
                cursor: 'pointer'
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--border-subtle)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
            >
              <ExternalLink size={12} />
              <span>Open in new tab</span>
            </div>

            <div
              onClick={(e) => handleOpenEdit(contextMenu.bm, e)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '6px 10px',
                fontSize: '11px',
                color: 'var(--text-primary)',
                borderRadius: '4px',
                cursor: 'pointer'
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--border-subtle)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
            >
              <Pencil size={12} />
              <span>Edit bookmark</span>
            </div>

            <div
              onClick={async () => {
                await deleteBookmark(contextMenu.id);
                setContextMenu(null);
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '6px 10px',
                fontSize: '11px',
                color: '#f43f5e',
                borderRadius: '4px',
                cursor: 'pointer'
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(244, 63, 94, 0.15)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
            >
              <Trash2 size={12} />
              <span>Delete</span>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Bookmark Modal */}
      {isAddOpen && (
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
            zIndex: 600
          }}
          onClick={() => setIsAddOpen(false)}
        >
          <div
            className="glass-panel animate-scale-up"
            style={{
              width: '400px',
              borderRadius: '14px',
              overflow: 'hidden',
              boxShadow: 'var(--shadow-modal)'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                padding: '14px 18px',
                borderBottom: '1px solid var(--border-subtle)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                background: 'var(--bg-chrome)'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Bookmark size={16} color="var(--accent-primary)" />
                <h4 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)' }}>
                  {editingId ? 'Edit Bookmark' : 'Add Bookmark'}
                </h4>
              </div>
              <button className="btn-icon" onClick={() => setIsAddOpen(false)}>
                <X size={15} />
              </button>
            </div>

            <form onSubmit={handleSave} style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '4px' }}>
                  Name
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Documentation"
                  className="input-field"
                  autoFocus
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '4px' }}>
                  URL
                </label>
                <input
                  type="text"
                  required
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://..."
                  className="input-field"
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' }}>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setIsAddOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                >
                  {editingId ? 'Save' : 'Add'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
