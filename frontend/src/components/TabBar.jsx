import React from 'react';
import { useBrowser } from '../context/BrowserContext';
import { Plus, X, Globe, Shield, Minus, Square, Copy } from 'lucide-react';

export default function TabBar() {
  const { tabs, activeTabId, setActiveTabId, addTab, closeTab } = useBrowser();

  const handleMinimize = () => window.electronAPI?.minimizeWindow();
  const handleMaximize = () => window.electronAPI?.maximizeWindow();
  const handleClose = () => window.electronAPI?.closeWindow();

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        background: 'var(--bg-chrome)',
        height: '42px',
        paddingLeft: '10px',
        paddingRight: '6px',
        borderBottom: '1px solid var(--border-subtle)',
        userSelect: 'none'
      }}
      className="drag-region"
    >
      {/* Tab Strip */}
      <div
        className="no-drag"
        style={{
          display: 'flex',
          alignItems: 'center',
          flex: 1,
          overflowX: 'auto',
          overflowY: 'hidden',
          scrollbarWidth: 'none',
          gap: '4px',
          height: '100%',
          paddingTop: '6px'
        }}
      >
        {tabs.map((tab) => {
          const isActive = tab.id === activeTabId;
          const isIncognito = tab.isIncognito;

          return (
            <div
              key={tab.id}
              onClick={() => setActiveTabId(tab.id)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '0 12px',
                height: '34px',
                maxWidth: '220px',
                minWidth: '130px',
                borderRadius: '8px 8px 0 0',
                background: isActive
                  ? isIncognito ? 'rgba(88, 28, 135, 0.45)' : 'var(--bg-tab-active)'
                  : isIncognito ? 'rgba(59, 7, 100, 0.2)' : 'var(--bg-tab-inactive)',
                borderTop: isActive ? `2px solid ${isIncognito ? '#c084fc' : 'var(--accent-primary)'}` : '2px solid transparent',
                borderLeft: '1px solid var(--border-subtle)',
                borderRight: '1px solid var(--border-subtle)',
                color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)',
                fontSize: '12px',
                fontWeight: isActive ? 500 : 400,
                cursor: 'pointer',
                transition: 'all 0.15s ease',
                position: 'relative'
              }}
              title={tab.title}
            >
              {/* Tab Icon / Spinner */}
              {tab.isLoading ? (
                <div
                  style={{
                    width: '14px',
                    height: '14px',
                    borderRadius: '50%',
                    border: '2px solid var(--accent-primary)',
                    borderTopColor: 'transparent',
                    animation: 'spin 0.8s linear infinite'
                  }}
                />
              ) : isIncognito ? (
                <Shield size={14} color="#c084fc" />
              ) : tab.favicon ? (
                <img
                  src={tab.favicon}
                  alt=""
                  style={{ width: '14px', height: '14px', borderRadius: '2px' }}
                  onError={(e) => { e.target.style.display = 'none'; }}
                />
              ) : (
                <Globe size={14} color="var(--text-muted)" />
              )}

              {/* Tab Title */}
              <span
                style={{
                  flex: 1,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis'
                }}
              >
                {tab.title || (isIncognito ? 'Incognito' : 'New Tab')}
              </span>

              {/* Close Button */}
              <button
                className="btn-icon"
                style={{
                  width: '18px',
                  height: '18px',
                  padding: 0,
                  borderRadius: '50%',
                  opacity: isActive ? 0.85 : 0.4
                }}
                onClick={(e) => closeTab(tab.id, e)}
                title="Close tab"
              >
                <X size={12} />
              </button>
            </div>
          );
        })}

        {/* New Tab Button */}
        <button
          className="btn-icon no-drag"
          style={{ width: '28px', height: '28px', marginLeft: '4px' }}
          onClick={() => addTab()}
          title="New Tab"
        >
          <Plus size={16} />
        </button>

        {/* New Incognito Tab Button */}
        <button
          className="btn-icon no-drag"
          style={{ width: '28px', height: '28px' }}
          onClick={() => addTab({ isIncognito: true })}
          title="New Incognito Tab"
        >
          <Shield size={15} color="#c084fc" />
        </button>
      </div>

      {/* Desktop Window Controls */}
      <div
        className="no-drag"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '2px',
          marginLeft: '8px'
        }}
      >
        <button
          className="btn-icon"
          style={{ width: '28px', height: '26px' }}
          onClick={handleMinimize}
          title="Minimize"
        >
          <Minus size={13} />
        </button>
        <button
          className="btn-icon"
          style={{ width: '28px', height: '26px' }}
          onClick={handleMaximize}
          title="Maximize"
        >
          <Square size={11} />
        </button>
        <button
          className="btn-icon"
          style={{ width: '28px', height: '26px' }}
          onClick={handleClose}
          title="Close"
          onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#ef4444'; e.currentTarget.style.color = '#fff'; }}
          onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; e.currentTarget.style.color = 'var(--text-secondary)'; }}
        >
          <X size={13} />
        </button>
      </div>

      <style>{`
        @keyframes spin {
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}
