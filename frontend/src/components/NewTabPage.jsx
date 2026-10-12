import React, { useState, useEffect } from 'react';
import { useBrowser, SEARCH_ENGINES } from '../context/BrowserContext';
import { Search, Sparkles, Globe, Clock, Compass, Shield, ArrowUpRight } from 'lucide-react';

const TOP_SITES = [
  { title: 'Google', url: 'https://www.google.com', color: '#4285F4', iconLetter: 'G' },
  { title: 'GitHub', url: 'https://github.com', color: '#24292e', iconLetter: 'GH' },
  { title: 'YouTube', url: 'https://www.youtube.com', color: '#FF0000', iconLetter: 'YT' },
  { title: 'Supabase', url: 'https://supabase.com', color: '#3ECF8E', iconLetter: 'SB' },
  { title: 'Wikipedia', url: 'https://www.wikipedia.org', color: '#555555', iconLetter: 'W' },
  { title: 'ChatGPT', url: 'https://chatgpt.com', color: '#10a37f', iconLetter: 'AI' },
  { title: 'Reddit', url: 'https://reddit.com', color: '#FF4500', iconLetter: 'R' },
  { title: 'arXiv Papers', url: 'https://arxiv.org', color: '#B31B1B', iconLetter: 'AX' }
];

export default function NewTabPage() {
  const { navigateTo, settings, saveSettings, history, activeTab } = useBrowser();
  const [query, setQuery] = useState('');
  const [timeStr, setTimeStr] = useState('');
  const [greeting, setGreeting] = useState('Welcome');

  useEffect(() => {
    function updateClock() {
      const now = new Date();
      setTimeStr(now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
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

  const activeEngine = SEARCH_ENGINES[settings.search_engine] || SEARCH_ENGINES.google;

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        overflowY: 'auto',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        padding: '40px 20px',
        background: 'radial-gradient(ellipse at 50% 20%, rgba(99, 102, 241, 0.12) 0%, rgba(15, 23, 42, 0.98) 70%)',
        userSelect: 'none'
      }}
    >
      {/* Clock & Greeting */}
      <div style={{ textAlign: 'center', marginBottom: '32px' }} className="animate-fade-in">
        <h1
          style={{
            fontFamily: 'var(--font-heading)',
            fontSize: '56px',
            fontWeight: 700,
            letterSpacing: '-1px',
            background: 'linear-gradient(135deg, #f8fafc 40%, #94a3b8)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            marginBottom: '4px'
          }}
        >
          {timeStr || '12:00'}
        </h1>
        <p style={{ fontSize: '16px', color: 'var(--text-secondary)' }}>
          {activeTab?.isIncognito ? '🕵️ Private Browsing Mode Active' : `${greeting}, ready to explore the web.`}
        </p>
      </div>

      {/* Prominent Search Bar */}
      <form
        onSubmit={handleSearch}
        style={{
          width: '100%',
          maxWidth: '680px',
          marginBottom: '40px'
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            background: 'rgba(30, 41, 59, 0.7)',
            backdropFilter: 'blur(12px)',
            border: '1px solid rgba(255, 255, 255, 0.12)',
            borderRadius: '24px',
            padding: '4px 8px 4px 18px',
            boxShadow: 'var(--shadow-lg), 0 0 20px rgba(99, 102, 241, 0.15)',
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
              background: 'rgba(15, 23, 42, 0.8)',
              border: '1px solid var(--border-subtle)',
              color: 'var(--text-secondary)',
              fontSize: '11px',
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
              width: '34px',
              height: '34px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginLeft: '8px',
              cursor: 'pointer',
              transition: 'transform 0.15s ease'
            }}
            title="Search"
          >
            <ArrowUpRight size={18} />
          </button>
        </div>
      </form>

      {/* Top Shortcuts Grid */}
      <div style={{ width: '100%', maxWidth: '780px', marginBottom: '36px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px', color: 'var(--text-muted)', fontSize: '12px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.8px' }}>
          <Compass size={14} />
          <span>Top Shortcuts</span>
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(88px, 1fr))',
            gap: '16px'
          }}
        >
          {TOP_SITES.map((site) => (
            <div
              key={site.title}
              onClick={() => navigateTo(site.url)}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '8px',
                padding: '14px 8px',
                borderRadius: '14px',
                background: 'rgba(30, 41, 59, 0.45)',
                border: '1px solid rgba(255, 255, 255, 0.05)',
                cursor: 'pointer',
                transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.transform = 'translateY(-3px)';
                e.currentTarget.style.background = 'rgba(30, 41, 59, 0.8)';
                e.currentTarget.style.borderColor = 'var(--border-accent)';
                e.currentTarget.style.boxShadow = '0 6px 14px rgba(0, 0, 0, 0.4)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = 'translateY(0)';
                e.currentTarget.style.background = 'rgba(30, 41, 59, 0.45)';
                e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.05)';
                e.currentTarget.style.boxShadow = 'none';
              }}
            >
              <div
                style={{
                  width: '42px',
                  height: '42px',
                  borderRadius: '12px',
                  background: site.color,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#ffffff',
                  fontWeight: 700,
                  fontSize: '14px',
                  boxShadow: `0 4px 10px ${site.color}44`
                }}
              >
                {site.iconLetter}
              </div>
              <span style={{ fontSize: '11px', color: 'var(--text-secondary)', fontWeight: 500 }}>
                {site.title}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Autonomous AI Architecture Badge Banner */}
      <div
        className="glass-panel"
        style={{
          width: '100%',
          maxWidth: '780px',
          padding: '16px 20px',
          borderRadius: '16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          border: '1px solid rgba(99, 102, 241, 0.2)',
          background: 'linear-gradient(90deg, rgba(30, 41, 59, 0.6) 0%, rgba(88, 28, 135, 0.2) 100%)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div
            style={{
              width: '38px',
              height: '38px',
              borderRadius: '10px',
              background: 'linear-gradient(135deg, #6366f1, #a855f7)',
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
              VIT Final Year Project: Autonomous Agentic Web Browser
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
              Built with PERN Architecture, Supabase PostgreSQL & Chrome DevTools Protocol (CDP)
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
            ● Architecture Active
          </span>
        </div>
      </div>
    </div>
  );
}
