import React, { useState } from 'react';
import { useBrowser } from '../context/BrowserContext';
import {
  X,
  Search,
  Bookmark,
  Trash2,
  Globe,
  ExternalLink,
  Plus,
  Pencil,
  Download,
  Upload,
  Check
} from 'lucide-react';

export default function BookmarksModal() {
  const {
    isBookmarksOpen,
    setIsBookmarksOpen,
    bookmarks,
    addBookmark,
    updateBookmark,
    deleteBookmark,
    navigateTo,
    addTab
  } = useBrowser();

  const [searchQuery, setSearchQuery] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [formTitle, setFormTitle] = useState('');
  const [formUrl, setFormUrl] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  if (!isBookmarksOpen) return null;

  const filtered = bookmarks.filter(b => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (b.title && b.title.toLowerCase().includes(q)) || (b.url && b.url.toLowerCase().includes(q));
  });

  const handleOpenAdd = () => {
    setEditingItem(null);
    setFormTitle('');
    setFormUrl('https://');
    setIsEditing(true);
  };

  const handleOpenEdit = (bm, e) => {
    e.stopPropagation();
    setEditingItem(bm);
    setFormTitle(bm.title);
    setFormUrl(bm.url);
    setIsEditing(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!formTitle.trim() || !formUrl.trim()) return;

    let finalUrl = formUrl.trim();
    if (!/^https?:\/\//i.test(finalUrl)) finalUrl = 'https://' + finalUrl;

    if (editingItem) {
      await updateBookmark(editingItem.id, {
        title: formTitle.trim(),
        url: finalUrl
      });
      setStatusMsg('Bookmark updated');
    } else {
      await addBookmark({
        title: formTitle.trim(),
        url: finalUrl,
        favicon_url: `https://www.google.com/s2/favicons?domain=${encodeURIComponent(finalUrl)}&sz=32`
      });
      setStatusMsg('Bookmark created');
    }

    setIsEditing(false);
    setTimeout(() => setStatusMsg(''), 2500);
  };

  const handleDelete = async (id, e) => {
    if (e) e.stopPropagation();
    await deleteBookmark(id);
    setStatusMsg('Bookmark removed');
    setTimeout(() => setStatusMsg(''), 2500);
  };

  const handleExport = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(bookmarks, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', 'bookmarks_export.json');
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const handleImport = (e) => {
    const fileReader = new FileReader();
    if (e.target.files && e.target.files[0]) {
      fileReader.readAsText(e.target.files[0], 'UTF-8');
      fileReader.onload = async (event) => {
        try {
          const parsed = JSON.parse(event.target.result);
          if (Array.isArray(parsed)) {
            for (const item of parsed) {
              if (item.title && item.url) {
                await addBookmark({ title: item.title, url: item.url, favicon_url: item.favicon_url });
              }
            }
            setStatusMsg(`Imported ${parsed.length} bookmarks`);
            setTimeout(() => setStatusMsg(''), 3000);
          }
        } catch (err) {
          alert('Invalid JSON file format');
        }
      };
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
        backgroundColor: 'var(--bg-modal-backdrop)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 500
      }}
      onClick={() => setIsBookmarksOpen(false)}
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
            <Bookmark size={20} color="var(--accent-primary)" />
            <h2 style={{ fontSize: '16px', fontWeight: 600, color: 'var(--text-primary)' }}>
              Dynamic Bookmarks Manager
            </h2>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
              ({filtered.length} bookmarks)
            </span>
            {statusMsg && (
              <span style={{ fontSize: '11px', color: '#10b981', display: 'flex', alignItems: 'center', gap: '3px' }}>
                <Check size={12} /> {statusMsg}
              </span>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            {/* Add Bookmark Button */}
            <button
              onClick={handleOpenAdd}
              className="btn-primary"
              style={{ padding: '5px 12px', fontSize: '11px' }}
            >
              <Plus size={13} />
              <span>Add Bookmark</span>
            </button>

            {/* Export */}
            <button
              className="btn-icon"
              onClick={handleExport}
              title="Export Bookmarks as JSON"
            >
              <Download size={15} />
            </button>

            {/* Import */}
            <label
              className="btn-icon"
              title="Import Bookmarks JSON"
              style={{ cursor: 'pointer', margin: 0 }}
            >
              <Upload size={15} />
              <input
                type="file"
                accept=".json"
                onChange={handleImport}
                style={{ display: 'none' }}
              />
            </label>

            <button className="btn-icon" onClick={() => setIsBookmarksOpen(false)}>
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Search & Actions Bar */}
        <div style={{ padding: '12px 20px', borderBottom: '1px solid var(--border-subtle)', background: 'var(--bg-surface)' }}>
          <div style={{ position: 'relative' }}>
            <Search size={15} color="var(--text-muted)" style={{ position: 'absolute', left: '12px', top: '10px' }} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search bookmarks by name or URL..."
              className="input-field"
              style={{ paddingLeft: '36px' }}
            />
          </div>
        </div>

        {/* Add / Edit Form Panel (if open) */}
        {isEditing && (
          <form
            onSubmit={handleSave}
            style={{
              padding: '14px 20px',
              background: 'var(--bg-surface-elevated)',
              borderBottom: '1px solid var(--border-subtle)',
              display: 'flex',
              gap: '10px',
              alignItems: 'center'
            }}
          >
            <input
              type="text"
              required
              placeholder="Bookmark name"
              value={formTitle}
              onChange={(e) => setFormTitle(e.target.value)}
              className="input-field"
              style={{ flex: 1 }}
              autoFocus
            />
            <input
              type="text"
              required
              placeholder="URL (https://...)"
              value={formUrl}
              onChange={(e) => setFormUrl(e.target.value)}
              className="input-field"
              style={{ flex: 1.5 }}
            />
            <button type="submit" className="btn-primary" style={{ padding: '8px 14px' }}>
              Save
            </button>
            <button
              type="button"
              className="btn-secondary"
              style={{ padding: '8px 12px' }}
              onClick={() => setIsEditing(false)}
            >
              Cancel
            </button>
          </form>
        )}

        {/* Bookmarks List */}
        <div style={{ flex: 1, padding: '16px 20px', overflowY: 'auto', background: 'var(--bg-surface)' }}>
          {filtered.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--text-muted)' }}>
              <Bookmark size={40} style={{ marginBottom: '12px', opacity: 0.3 }} />
              <p style={{ fontSize: '14px', fontWeight: 500 }}>No bookmarks found</p>
              <p style={{ fontSize: '12px', marginTop: '4px' }}>
                Click "Add Bookmark" or click the star in the address bar while browsing.
              </p>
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
                    background: 'var(--bg-card)',
                    border: '1px solid var(--border-subtle)',
                    transition: 'all 0.15s ease'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = 'var(--bg-card-hover)';
                    e.currentTarget.style.borderColor = 'var(--border-accent)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = 'var(--bg-card)';
                    e.currentTarget.style.borderColor = 'var(--border-subtle)';
                  }}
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
                      onClick={(e) => handleOpenEdit(item, e)}
                      title="Edit bookmark"
                    >
                      <Pencil size={13} />
                    </button>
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
                      onClick={(e) => handleDelete(item.id, e)}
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
