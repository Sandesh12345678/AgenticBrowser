import React, { useState, useEffect } from 'react';
import { useBrowser, SEARCH_ENGINES } from '../context/BrowserContext';
import {
  Search,
  Sparkles,
  Globe,
  Compass,
  Shield,
  ArrowUpRight,
  Plus,
  Pencil,
  Trash2,
  X,
  Check,
  Lock,
  ExternalLink
} from 'lucide-react';

const PRESET_COLORS = [
  '#6366f1', // Indigo
  '#8b5cf6', // Violet
  '#06b6d4', // Cyan
  '#10b981', // Emerald
  '#f59e0b', // Amber
  '#f43f5e', // Rose
  '#4285F4', // Google Blue
  '#24292e'  // GitHub Dark
];

export default function NewTabPage() {
  const {
    navigateTo,
    settings,
    saveSettings,
    shortcuts,
    addShortcut,
    updateShortcut,
    deleteShortcut,
    isIncognitoWindow,
    activeTab
  } = useBrowser();

  const [query, setQuery] = useState('');
  const [timeStr, setTimeStr] = useState('');
  const [dateStr, setDateStr] = useState('');
  const [greeting, setGreeting] = useState('Welcome');

  // Shortcut Modal State (for creating or editing)
  const [isShortcutModalOpen, setIsShortcutModalOpen] = useState(false);
  const [editingShortcut, setEditingShortcut] = useState(null);
  const [formTitle, setFormTitle] = useState('');
  const [formUrl, setFormUrl] = useState('');
  const [formColor, setFormColor] = useState('#6366f1');

  useEffect(() => {
    function updateClock() {
      const now = new Date();
      setTimeStr(now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      setDateStr(now.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' }));
      const hour = now.getHours();
      if (hour < 12) setGreeting('Good morning');
      else if (hour < 18) setGreeting('Good afternoon');
      else setGreeting('Good evening');
    }
    updateClock();
    const timer = setInterval(updateClock, 1000);
    return () => clearInterval(timer);
  }, []);

  const handleSearch = (e) => {
    e.preventDefault();
    if (query.trim()) {
      navigateTo(query);
    }
  };

  const handleOpenAddModal = () => {
    setEditingShortcut(null);
    setFormTitle('');
    setFormUrl('');
    setFormColor('#6366f1');
    setIsShortcutModalOpen(true);
  };

  const handleOpenEditModal = (shortcut, e) => {
    e.stopPropagation();
    setEditingShortcut(shortcut);
    setFormTitle(shortcut.title);
    setFormUrl(shortcut.url);
    setFormColor(shortcut.color || '#6366f1');
    setIsShortcutModalOpen(true);
  };

  const handleDeleteShortcut = (id, e) => {
    e.stopPropagation();
    deleteShortcut(id);
  };

  const handleSaveShortcut = async (e) => {
    e.preventDefault();
    if (!formTitle.trim() || !formUrl.trim()) return;

    let finalUrl = formUrl.trim();
    if (!/^https?:\/\//i.test(finalUrl)) {
      finalUrl = 'https://' + finalUrl;
    }

    const iconLetter = formTitle.trim().slice(0, 2).toUpperCase();

    if (editingShortcut) {
      await updateShortcut(editingShortcut.id, {
        title: formTitle.trim(),
        url: finalUrl,
        color: formColor,
        icon_letter: iconLetter
      });
    } else {
      await addShortcut({
        title: formTitle.trim(),
        url: finalUrl,
        color: formColor,
        icon_letter: iconLetter
      });
    }

    setIsShortcutModalOpen(false);
  };

  const activeEngine = SEARCH_ENGINES[settings.search_engine] || SEARCH_ENGINES.google;
  const isIncog = isIncognitoWindow || activeTab?.isIncognito;

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        overflowY: 'auto',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        padding: '36px 20px',
        background: isIncog
          ? 'radial-gradient(ellipse at 50% 20%, rgba(147, 51, 234, 0.15) 0%, var(--bg-base) 75%)'
          : 'radial-gradient(ellipse at 50% 20%, rgba(99, 102, 241, 0.12) 0%, var(--bg-base) 75%)',
        userSelect: 'none',
        transition: 'background 0.25s ease'
      }}
    >
      {/* Incognito Banner in Private Window */}
      {isIncog && (
        <div
          className="animate-fade-in"
          style={{
            width: '100%',
            maxWidth: '680px',
            marginBottom: '24px',
            padding: '14px 20px',
            borderRadius: '16px',
            background: 'linear-gradient(135deg, rgba(88, 28, 135, 0.4), rgba(126, 34, 206, 0.2))',
            border: '1px solid rgba(192, 132, 252, 0.3)',
            display: 'flex',
            alignItems: 'center',
            gap: '14px',
            boxShadow: '0 8px 24px rgba(88, 28, 135, 0.25)'
          }}
        >
          <div
            style={{
              width: '42px',
              height: '42px',
              borderRadius: '12px',
              background: '#9333ea',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff',
              boxShadow: '0 4px 14px rgba(147, 51, 234, 0.4)'
            }}
          >
            <Shield size={22} />
          </div>
          <div>
            <div style={{ fontSize: '14px', fontWeight: 600, color: '#f3e8ff' }}>
              Separate Incognito Browser Window Active
            </div>
            <div style={{ fontSize: '12px', color: '#d8b4fe', marginTop: '2px' }}>
              Pages you view in this window will not be saved in your browsing history, cookies, or database.
            </div>
          </div>
        </div>
      )}

      {/* Clock & Greeting */}
      <div style={{ textAlign: 'center', marginBottom: '32px' }} className="animate-fade-in">
        <h1
          style={{
            fontFamily: 'var(--font-heading)',
            fontSize: '58px',
            fontWeight: 800,
            letterSpacing: '-1.5px',
            background: isIncog
              ? 'linear-gradient(135deg, #f5d0fe 20%, #c084fc 80%)'
              : 'linear-gradient(135deg, var(--text-primary) 30%, var(--text-secondary))',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            marginBottom: '4px'
          }}
        >
          {timeStr || '12:00'}
        </h1>
        <p style={{ fontSize: '14px', color: 'var(--text-secondary)', fontWeight: 500 }}>
          {dateStr && <span style={{ marginRight: '8px' }}>{dateStr} •</span>}
          {isIncog ? '🕵️ Private Browsing' : `${greeting}, what do you want to explore?`}
        </p>
      </div>

      {/* Prominent Search Bar */}
      <form
        onSubmit={handleSearch}
        style={{
          width: '100%',
          maxWidth: '680px',
          marginBottom: '38px'
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            background: 'var(--bg-glass)',
            backdropFilter: 'blur(16px)',
            border: '1px solid var(--border-medium)',
            borderRadius: '24px',
            padding: '5px 10px 5px 18px',
            boxShadow: 'var(--shadow-lg), 0 0 20px var(--accent-glow)',
            transition: 'all 0.2s ease'
          }}
        >
          <Search size={18} color="var(--accent-primary)" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search with ${activeEngine.name} or type web address...`}
            autoFocus
            style={{
              flex: 1,
              background: 'transparent',
              border: 'none',
              outline: 'none',
              color: 'var(--text-primary)',
              fontSize: '15px',
              padding: '10px 14px',
              fontFamily: 'var(--font-sans)'
            }}
          />

          {/* Quick Engine Dropdown */}
          <select
            value={settings.search_engine}
            onChange={(e) => saveSettings({ search_engine: e.target.value })}
            style={{
              background: 'var(--bg-surface-elevated)',
              border: '1px solid var(--border-subtle)',
              color: 'var(--text-secondary)',
              fontSize: '11px',
              fontWeight: 500,
              borderRadius: '14px',
              padding: '6px 10px',
              outline: 'none',
              cursor: 'pointer'
            }}
          >
            <option value="google">Google</option>
            <option value="duckduckgo">DuckDuckGo</option>
            <option value="bing">Bing</option>
            <option value="ecosia">Ecosia</option>
          </select>

          <button
            type="submit"
            style={{
              background: 'var(--accent-primary)',
              border: 'none',
              color: '#ffffff',
              borderRadius: '50%',
              width: '36px',
              height: '36px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginLeft: '8px',
              cursor: 'pointer',
              transition: 'transform 0.15s ease',
              boxShadow: '0 2px 8px var(--accent-glow)'
            }}
            title="Search"
          >
            <ArrowUpRight size={18} />
          </button>
        </div>
      </form>

      {/* Dynamic Shortcuts Section — Hidden in private tab / incognito window */}
      {!isIncog ? (
      <div style={{ width: '100%', maxWidth: '820px', marginBottom: '36px' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '14px'
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              color: 'var(--text-muted)',
              fontSize: '12px',
              fontWeight: 600,
              textTransform: 'uppercase',
              letterSpacing: '0.8px'
            }}
          >
            <Compass size={14} />
            <span>Dynamic Shortcuts ({shortcuts.length})</span>
          </div>

          <button
            onClick={handleOpenAddModal}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              background: 'transparent',
              border: '1px solid var(--border-subtle)',
              color: 'var(--accent-primary)',
              padding: '4px 10px',
              borderRadius: '12px',
              fontSize: '11px',
              fontWeight: 600,
              cursor: 'pointer',
              transition: 'all 0.15s ease'
            }}
          >
            <Plus size={13} />
            <span>Add Shortcut</span>
          </button>
        </div>

        {/* Shortcuts Grid */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))',
            gap: '16px'
          }}
        >
          {shortcuts.map((site) => (
            <div
              key={site.id}
              onClick={() => navigateTo(site.url)}
              style={{
                position: 'relative',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '8px',
                padding: '14px 8px',
                borderRadius: '14px',
                background: 'var(--bg-card)',
                border: '1px solid var(--border-subtle)',
                cursor: 'pointer',
                transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)'
              }}
              className="shortcut-tile"
              onMouseEnter={(e) => {
                e.currentTarget.style.transform = 'translateY(-3px)';
                e.currentTarget.style.background = 'var(--bg-card-hover)';
                e.currentTarget.style.borderColor = 'var(--border-accent)';
                e.currentTarget.style.boxShadow = 'var(--shadow-md)';
                const actions = e.currentTarget.querySelector('.shortcut-actions');
                if (actions) actions.style.opacity = '1';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = 'translateY(0)';
                e.currentTarget.style.background = 'var(--bg-card)';
                e.currentTarget.style.borderColor = 'var(--border-subtle)';
                e.currentTarget.style.boxShadow = 'none';
                const actions = e.currentTarget.querySelector('.shortcut-actions');
                if (actions) actions.style.opacity = '0';
              }}
            >
              {/* Quick Actions (Edit / Delete) */}
              <div
                className="shortcut-actions"
                style={{
                  position: 'absolute',
                  top: '4px',
                  right: '4px',
                  display: 'flex',
                  gap: '2px',
                  opacity: 0,
                  transition: 'opacity 0.15s ease',
                  background: 'var(--bg-surface-elevated)',
                  borderRadius: '6px',
                  padding: '2px',
                  boxShadow: 'var(--shadow-sm)'
                }}
              >
                <button
                  onClick={(e) => handleOpenEditModal(site, e)}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--text-secondary)',
                    cursor: 'pointer',
                    padding: '2px',
                    display: 'flex'
                  }}
                  title="Edit Shortcut"
                >
                  <Pencil size={11} />
                </button>
                <button
                  onClick={(e) => handleDeleteShortcut(site.id, e)}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: '#f43f5e',
                    cursor: 'pointer',
                    padding: '2px',
                    display: 'flex'
                  }}
                  title="Delete Shortcut"
                >
                  <Trash2 size={11} />
                </button>
              </div>

              {/* Shortcut Color & Icon Letter */}
              <div
                style={{
                  width: '44px',
                  height: '44px',
                  borderRadius: '12px',
                  background: site.color || '#6366f1',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#ffffff',
                  fontWeight: 700,
                  fontSize: '14px',
                  boxShadow: `0 4px 12px ${(site.color || '#6366f1')}44`
                }}
              >
                {site.icon_letter || site.title.slice(0, 2).toUpperCase()}
              </div>

              <span
                style={{
                  fontSize: '11px',
                  color: 'var(--text-primary)',
                  fontWeight: 500,
                  textAlign: 'center',
                  maxWidth: '85px',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis'
                }}
              >
                {site.title}
              </span>
            </div>
          ))}

          {/* Add New Shortcut Tile */}
          <div
            onClick={handleOpenAddModal}
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              padding: '14px 8px',
              borderRadius: '14px',
              background: 'transparent',
              border: '1px dashed var(--border-medium)',
              cursor: 'pointer',
              transition: 'all 0.15s ease'
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.borderColor = 'var(--accent-primary)';
              e.currentTarget.style.background = 'var(--bg-card)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.borderColor = 'var(--border-medium)';
              e.currentTarget.style.background = 'transparent';
            }}
            title="Add a custom shortcut"
          >
            <div
              style={{
                width: '44px',
                height: '44px',
                borderRadius: '12px',
                background: 'var(--bg-surface-elevated)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--text-muted)'
              }}
            >
              <Plus size={20} />
            </div>
            <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 500 }}>
              Add
            </span>
          </div>
        </div>
      </div>
      ) : (
        <div
          className="glass-panel animate-fade-in"
          style={{
            width: '100%',
            maxWidth: '680px',
            padding: '24px',
            borderRadius: '16px',
            marginBottom: '36px',
            background: 'linear-gradient(135deg, rgba(30, 20, 50, 0.7), rgba(45, 20, 80, 0.4))',
            border: '1px solid rgba(192, 132, 252, 0.25)',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px'
          }}
        >
          <div style={{ fontSize: '15px', fontWeight: 600, color: '#f3e8ff' }}>
            Now you're browsing in private
          </div>
          <div style={{ fontSize: '13px', color: '#d8b4fe', lineHeight: '1.6' }}>
            AI-Browser won't save the following information in this private tab:
            <ul style={{ margin: '8px 0 0 18px', padding: 0, color: '#c084fc' }}>
              <li>Your browsing history</li>
              <li>Cookies and site data</li>
              <li>Information entered in forms</li>
              <li>Profiles or shortcuts (Strictly no profile is linked)</li>
            </ul>
          </div>
        </div>
      )}

      {/* Autonomous AI Architecture Badge Banner */}
      <div
        className="glass-panel"
        style={{
          width: '100%',
          maxWidth: '820px',
          padding: '16px 20px',
          borderRadius: '16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          border: '1px solid var(--border-accent)',
          background: isIncog
            ? 'linear-gradient(90deg, rgba(27, 18, 54, 0.7) 0%, rgba(88, 28, 135, 0.3) 100%)'
            : 'linear-gradient(90deg, var(--bg-card) 0%, rgba(99, 102, 241, 0.15) 100%)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div
            style={{
              width: '38px',
              height: '38px',
              borderRadius: '10px',
              background: isIncog
                ? 'linear-gradient(135deg, #a855f7, #c084fc)'
                : 'linear-gradient(135deg, #6366f1, #a855f7)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff'
            }}
          >
            <Sparkles size={20} />
          </div>
          <div>
            <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
              Autonomous Agentic Web Browser
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
              Built with PERN Architecture, Supabase PostgreSQL, CDP & Dynamic Profiles
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span
            style={{
              fontSize: '11px',
              padding: '4px 10px',
              borderRadius: '20px',
              background: 'rgba(16, 185, 129, 0.15)',
              color: '#10b981',
              fontWeight: 600,
              border: '1px solid rgba(16, 185, 129, 0.3)'
            }}
          >
            ● Engine Active
          </span>
        </div>
      </div>

      {/* Add / Edit Shortcut Modal Dialog */}
      {isShortcutModalOpen && (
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
            zIndex: 300
          }}
          onClick={() => setIsShortcutModalOpen(false)}
        >
          <div
            className="glass-panel animate-scale-up"
            style={{
              width: '420px',
              borderRadius: '16px',
              overflow: 'hidden',
              boxShadow: 'var(--shadow-modal)'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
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
              <h3 style={{ fontSize: '15px', fontWeight: 600, color: 'var(--text-primary)' }}>
                {editingShortcut ? 'Edit Shortcut' : 'Add Shortcut'}
              </h3>
              <button className="btn-icon" onClick={() => setIsShortcutModalOpen(false)}>
                <X size={16} />
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleSaveShortcut} style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 500, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                  Name
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. GitHub"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  className="input-field"
                  autoFocus
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 500, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                  URL
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. github.com"
                  value={formUrl}
                  onChange={(e) => setFormUrl(e.target.value)}
                  className="input-field"
                />
              </div>

              {/* Color Presets */}
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 500, color: 'var(--text-secondary)', marginBottom: '8px' }}>
                  Badge Color
                </label>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {PRESET_COLORS.map(c => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setFormColor(c)}
                      style={{
                        width: '28px',
                        height: '28px',
                        borderRadius: '8px',
                        background: c,
                        border: formColor === c ? '2px solid #ffffff' : 'none',
                        boxShadow: formColor === c ? '0 0 8px rgba(255,255,255,0.6)' : 'none',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#fff'
                      }}
                    >
                      {formColor === c && <Check size={14} />}
                    </button>
                  ))}
                </div>
              </div>

              {/* Preview */}
              <div
                style={{
                  padding: '12px',
                  borderRadius: '10px',
                  background: 'var(--bg-surface-elevated)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px'
                }}
              >
                <div
                  style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '10px',
                    background: formColor,
                    color: '#fff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 700,
                    fontSize: '12px'
                  }}
                >
                  {(formTitle || 'W').slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)' }}>
                    {formTitle || 'Shortcut Title'}
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                    {formUrl || 'https://...'}
                  </div>
                </div>
              </div>

              {/* Actions */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setIsShortcutModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                >
                  {editingShortcut ? 'Save Changes' : 'Add Shortcut'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
