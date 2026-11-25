import React, { useState, useEffect } from 'react';
import { useBrowser, SEARCH_ENGINES } from '../context/BrowserContext';
import {
  X,
  Search,
  Palette,
  Shield,
  HardDrive,
  User,
  Sparkles,
  Check,
  RefreshCw,
  Trash2,
  ExternalLink
} from 'lucide-react';

export default function SettingsModal() {
  const {
    isSettingsOpen,
    setIsSettingsOpen,
    settings,
    saveSettings,
    clearBrowsingCache,
    activeProfileId,
    profiles,
    openProfileInSeparateBrowser
  } = useBrowser();

  const [activeTab, setActiveTab] = useState('search');
  const [cacheSize, setCacheSize] = useState('Calculating...');
  const [isClearing, setIsClearing] = useState(false);
  const [saveStatus, setSaveStatus] = useState('');

  // Fetch cache size when opening cache tab
  useEffect(() => {
    if (isSettingsOpen && window.electronAPI) {
      window.electronAPI.getCacheSize({ profileId: activeProfileId }).then(res => {
        setCacheSize(res.mb || '0 MB');
      }).catch(() => {
        setCacheSize('Unknown');
      });
    }
  }, [isSettingsOpen, activeTab, activeProfileId]);

  if (!isSettingsOpen) return null;

  const handleClearCache = async () => {
    setIsClearing(true);
    await clearBrowsingCache({ cache: true, cookies: true, storage: true });
    // Wait for Chromium's disk cache to fully flush before re-reading size
    await new Promise(resolve => setTimeout(resolve, 800));
    if (window.electronAPI) {
      const res = await window.electronAPI.getCacheSize({ profileId: activeProfileId });
      setCacheSize(res.mb || '0 MB');
    }
    setIsClearing(false);
    setSaveStatus('Cache and browsing storage cleared!');
    setTimeout(() => setSaveStatus(''), 3000);
  };

  const navItems = [
    { id: 'search', label: 'Search Engine', icon: Search },
    { id: 'appearance', label: 'Appearance & Themes', icon: Palette },
    { id: 'privacy', label: 'Privacy & Security', icon: Shield },
    { id: 'cache', label: 'Cache & Storage', icon: HardDrive },
    { id: 'profiles', label: 'Profiles & Sync', icon: User },
    { id: 'ai', label: 'AI Co-Pilot (Phase 2)', icon: Sparkles }
  ];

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
      onClick={() => setIsSettingsOpen(false)}
    >
      <div
        className="glass-panel animate-scale-up"
        style={{
          width: '780px',
          height: '560px',
          borderRadius: '16px',
          display: 'flex',
          overflow: 'hidden',
          boxShadow: 'var(--shadow-modal)'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Settings Left Navigation Sidebar */}
        <div
          style={{
            width: '230px',
            background: 'var(--bg-chrome)',
            borderRight: '1px solid var(--border-subtle)',
            padding: '24px 12px',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px'
          }}
        >
          <div style={{ padding: '0 12px 16px 12px', borderBottom: '1px solid var(--border-subtle)', marginBottom: '8px' }}>
            <h2 style={{ fontFamily: 'var(--font-heading)', fontSize: '18px', fontWeight: 600, color: 'var(--text-primary)' }}>
              Settings
            </h2>
            <p style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Chrome-style preferences</p>
          </div>

          {navItems.map((item) => {
            const Icon = item.icon;
            const isSelected = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  padding: '10px 14px',
                  borderRadius: '10px',
                  border: 'none',
                  background: isSelected ? 'var(--accent-primary)' : 'transparent',
                  color: isSelected ? '#ffffff' : 'var(--text-secondary)',
                  fontSize: '13px',
                  fontWeight: isSelected ? 600 : 400,
                  cursor: 'pointer',
                  textAlign: 'left',
                  transition: 'all 0.15s ease'
                }}
              >
                <Icon size={16} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Settings Right Content Area */}
        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            background: 'var(--bg-surface)',
            overflow: 'hidden'
          }}
        >
          {/* Header */}
          <div
            style={{
              padding: '18px 24px',
              borderBottom: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between'
            }}
          >
            <div>
              <h3 style={{ fontSize: '16px', fontWeight: 600, color: 'var(--text-primary)' }}>
                {navItems.find(n => n.id === activeTab)?.label}
              </h3>
              {saveStatus && (
                <span style={{ fontSize: '11px', color: '#10b981', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <Check size={12} /> {saveStatus}
                </span>
              )}
            </div>
            <button className="btn-icon" onClick={() => setIsSettingsOpen(false)}>
              <X size={18} />
            </button>
          </div>

          {/* Body Content */}
          <div style={{ flex: 1, padding: '24px', overflowY: 'auto' }}>
            {/* Search Engine Tab */}
            {activeTab === 'search' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 500, marginBottom: '8px', color: 'var(--text-primary)' }}>
                    Search engine used in the address bar
                  </label>
                  <p style={{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '12px' }}>
                    Choose the search engine used by default when you type searches into the Omnibox.
                  </p>
                  <select
                    className="input-field"
                    value={settings.search_engine}
                    onChange={(e) => saveSettings({ search_engine: e.target.value })}
                    style={{ maxWidth: '320px' }}
                  >
                    <option value="google">Google (Default)</option>
                    <option value="duckduckgo">DuckDuckGo (Privacy Focus)</option>
                    <option value="bing">Microsoft Bing</option>
                    <option value="ecosia">Ecosia (Eco Trees)</option>
                  </select>
                </div>
              </div>
            )}

            {/* Appearance Tab */}
            {activeTab === 'appearance' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 500, marginBottom: '8px', color: 'var(--text-primary)' }}>
                    Theme & Color Palette
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px', marginTop: '8px' }}>
                    {[
                      { id: 'dark', label: 'Dark Slate', bg: '#0f172a', border: '#6366f1' },
                      { id: 'cyber', label: 'Cyberpunk Neon', bg: '#050508', border: '#00f2fe' },
                      { id: 'light', label: 'Clean Daylight', bg: '#ffffff', border: '#cbd5e1' }
                    ].map(t => (
                      <div
                        key={t.id}
                        onClick={() => saveSettings({ theme: t.id })}
                        style={{
                          padding: '12px',
                          borderRadius: '10px',
                          border: `2px solid ${settings.theme === t.id ? t.border : 'var(--border-subtle)'}`,
                          background: t.bg,
                          color: t.id === 'light' ? '#000' : '#fff',
                          cursor: 'pointer',
                          textAlign: 'center',
                          fontSize: '12px',
                          fontWeight: 500
                        }}
                      >
                        {t.label}
                        {settings.theme === t.id && <span style={{ display: 'block', color: 'var(--accent-primary)', fontSize: '10px', marginTop: '4px' }}>✓ Active</span>}
                      </div>
                    ))}
                  </div>
                </div>

                <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '16px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div>
                      <div style={{ fontSize: '13px', fontWeight: 500, color: 'var(--text-primary)' }}>Show bookmarks bar</div>
                      <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Display bookmarks directly under the address bar</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.bookmarks_bar_visible}
                      onChange={(e) => saveSettings({ bookmarks_bar_visible: e.target.checked })}
                      style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Privacy & Security Tab */}
            {activeTab === 'privacy' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div>
                    <div style={{ fontSize: '13px', fontWeight: 500, color: 'var(--text-primary)' }}>Send "Do Not Track" request</div>
                    <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Requests that browsing traffic is not tracked by web services</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.do_not_track}
                    onChange={(e) => saveSettings({ do_not_track: e.target.checked })}
                    style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                  />
                </div>

                <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '16px' }}>
                  <div style={{ fontSize: '13px', fontWeight: 500, color: 'var(--text-primary)', marginBottom: '8px' }}>
                    Separate Incognito Window & Storage Isolation
                  </div>
                  <p style={{ fontSize: '12px', color: 'var(--text-secondary)', lineHeight: '1.5' }}>
                    Incognito opens in an independent browser window running on an ephemeral in-memory session (<code>partition: incognito_*</code>). History is strictly not recorded, and cookies/cache vanish when the window closes.
                  </p>
                </div>
              </div>
            )}

            {/* Cache & Storage Tab */}
            {activeTab === 'cache' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                <div
                  style={{
                    padding: '16px',
                    borderRadius: '12px',
                    background: 'rgba(30, 41, 59, 0.4)',
                    border: '1px solid var(--border-subtle)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between'
                  }}
                >
                  <div>
                    <div style={{ fontSize: '13px', fontWeight: 500, color: 'var(--text-primary)' }}>Current Cache Size</div>
                    <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--accent-primary)', marginTop: '4px' }}>
                      {cacheSize}
                    </div>
                  </div>
                  <button
                    onClick={handleClearCache}
                    disabled={isClearing}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      background: 'var(--accent-rose)',
                      border: 'none',
                      color: '#ffffff',
                      padding: '8px 16px',
                      borderRadius: '8px',
                      fontSize: '12px',
                      fontWeight: 600,
                      cursor: 'pointer'
                    }}
                  >
                    <Trash2 size={15} />
                    <span>{isClearing ? 'Clearing...' : 'Clear All Cache & Data'}</span>
                  </button>
                </div>

                <p style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                  Clearing cache releases disk memory and resets session cookies, local storage, and indexed databases.
                </p>
              </div>
            )}

            {/* Profiles Tab */}
            {activeTab === 'profiles' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div>
                  <div style={{ fontSize: '13px', fontWeight: 500, color: 'var(--text-primary)', marginBottom: '4px' }}>
                    Profile Management & Supabase Sync
                  </div>
                  <p style={{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '12px' }}>
                    Profiles let you keep browsing history, bookmarks, and settings separate.
                  </p>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {profiles.map(p => (
                    <div
                      key={p.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '12px',
                        borderRadius: '10px',
                        background: 'rgba(30, 41, 59, 0.4)',
                        border: p.id === activeProfileId ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div style={{ width: '32px', height: '32px', borderRadius: '50%', background: 'var(--accent-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: 600 }}>
                          {p.name.charAt(0)}
                        </div>
                        <div>
                          <div style={{ fontSize: '13px', fontWeight: 500, color: 'var(--text-primary)' }}>{p.name}</div>
                          <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>ID: {p.id}</div>
                        </div>
                      </div>
                      {p.id === activeProfileId ? (
                        <span style={{ fontSize: '11px', color: 'var(--accent-primary)', fontWeight: 600 }}>Active in this Window</span>
                      ) : (
                        <button
                          className="btn-secondary"
                          style={{ padding: '4px 10px', fontSize: '11px', display: 'flex', alignItems: 'center', gap: '5px' }}
                          onClick={() => {
                            openProfileInSeparateBrowser(p.id, p.name);
                            setIsSettingsOpen(false);
                          }}
                          title="Open this profile in a separate browser window"
                        >
                          <ExternalLink size={12} />
                          <span>Open Window</span>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* AI Co-Pilot Tab (Phase 2 Prep) */}
            {activeTab === 'ai' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                <div
                  style={{
                    padding: '14px',
                    borderRadius: '12px',
                    background: 'rgba(99, 102, 241, 0.1)',
                    border: '1px solid rgba(99, 102, 241, 0.25)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px'
                  }}
                >
                  <Sparkles size={24} color="var(--accent-primary)" />
                  <div>
                    <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
                      VIT Project Architecture: AI Co-Pilot Ready
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                      Connected to Chrome DevTools Protocol (CDP) & Google Gemini 2.0 Flash
                    </div>
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 500, marginBottom: '6px', color: 'var(--text-primary)' }}>
                    Google Gemini API Key
                  </label>
                  <input
                    type="password"
                    className="input-field"
                    placeholder="Enter AI API Key (AIzaSy...)"
                    value={settings.gemini_api_key || ''}
                    onChange={(e) => saveSettings({ gemini_api_key: e.target.value })}
                  />
                  <p style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>
                    Stored securely for autonomous page analysis and DevTools automation.
                  </p>
                </div>

                <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '14px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div>
                      <div style={{ fontSize: '13px', fontWeight: 500, color: 'var(--text-primary)' }}>Human-in-the-Loop Safety Pause</div>
                      <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Automatically pauses AI when encountering passwords, OTPs, and payment gateways</div>
                    </div>
                    <input 
                      type="checkbox" 
                      checked={settings.ai_human_pause !== false}
                      onChange={(e) => saveSettings({ ai_human_pause: e.target.checked })}
                      style={{ width: '18px', height: '18px', cursor: 'pointer' }} 
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
