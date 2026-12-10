import React, { useEffect, useRef } from 'react';

/**
 * Generic right-click context menu component.
 *
 * Props:
 *  x, y       – screen coordinates where the menu should appear
 *  items      – array of menu item descriptors (see below)
 *  onClose    – called when the menu should close
 *
 * Item descriptor shape:
 *  { label, icon?, shortcut?, onClick, disabled?, danger?, divider? }
 *  When `divider: true` a separator line is rendered instead of a button row.
 */
export default function ContextMenu({ x, y, items, onClose }) {
  const menuRef = useRef(null);

  // Reposition so the menu never overflows the viewport
  useEffect(() => {
    const el = menuRef.current;
    if (!el) return;

    const { width, height } = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let left = x;
    let top = y;

    if (left + width > vw - 8) left = vw - width - 8;
    if (top + height > vh - 8) top = vh - height - 8;
    if (left < 8) left = 8;
    if (top < 8) top = 8;

    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
  }, [x, y]);

  // Close on: click-outside, Escape, scroll, wheel, window blur (tab/app switch)
  useEffect(() => {
    function handleDown(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) onClose();
    }
    function handleKey(e) {
      if (e.key === 'Escape') onClose();
    }
    // Scroll or wheel anywhere → close (user is navigating away)
    function handleScroll() { onClose(); }
    // Window loses focus → user switched tab or app
    function handleBlur() { onClose(); }

    document.addEventListener('mousedown', handleDown, true);
    document.addEventListener('keydown', handleKey, true);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('wheel', handleScroll, { passive: true, capture: true });
    window.addEventListener('blur', handleBlur);

    return () => {
      document.removeEventListener('mousedown', handleDown, true);
      document.removeEventListener('keydown', handleKey, true);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('wheel', handleScroll, true);
      window.removeEventListener('blur', handleBlur);
    };
  }, [onClose]);

  return (
    <div
      ref={menuRef}
      style={{
        position: 'fixed',
        left: x,
        top: y,
        zIndex: 9999,
        minWidth: '200px',
        background: 'var(--bg-card, #1e293b)',
        border: '1px solid var(--border-subtle, rgba(255,255,255,0.08))',
        borderRadius: '10px',
        boxShadow: '0 8px 32px rgba(0,0,0,0.45)',
        padding: '5px',
        fontFamily: 'Segoe UI, Roboto, Arial, sans-serif',
        fontSize: '13px',
        userSelect: 'none',
        animation: 'ctx-fade-in 0.1s ease'
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <style>{`
        @keyframes ctx-fade-in {
          from { opacity: 0; transform: scale(0.95); }
          to   { opacity: 1; transform: scale(1); }
        }
      `}</style>

      {items.map((item, idx) => {
        if (item.divider) {
          return (
            <div
              key={idx}
              style={{
                height: '1px',
                background: 'var(--border-subtle, rgba(255,255,255,0.08))',
                margin: '4px 0'
              }}
            />
          );
        }

        return (
          <button
            key={idx}
            disabled={item.disabled}
            onClick={() => {
              onClose();
              if (!item.disabled && item.onClick) item.onClick();
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              width: '100%',
              padding: '7px 10px',
              borderRadius: '6px',
              border: 'none',
              background: 'transparent',
              color: item.danger
                ? '#ef4444'
                : item.disabled
                ? 'var(--text-muted, #6b7280)'
                : 'var(--text-primary, #e2e8f0)',
              cursor: item.disabled ? 'default' : 'pointer',
              textAlign: 'left',
              fontSize: '13px',
              transition: 'background 0.1s ease',
              opacity: item.disabled ? 0.5 : 1
            }}
            onMouseEnter={(e) => {
              if (!item.disabled) {
                e.currentTarget.style.background = item.danger
                  ? 'rgba(239,68,68,0.12)'
                  : 'var(--border-subtle, rgba(255,255,255,0.07))';
              }
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'transparent';
            }}
          >
            {/* Icon slot */}
            {item.icon && (
              <span style={{ width: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                {item.icon}
              </span>
            )}

            {/* Label */}
            <span style={{ flex: 1 }}>{item.label}</span>

            {/* Keyboard shortcut hint */}
            {item.shortcut && (
              <span
                style={{
                  fontSize: '11px',
                  color: 'var(--text-muted, #6b7280)',
                  marginLeft: '8px',
                  flexShrink: 0
                }}
              >
                {item.shortcut}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
