import React, { useState } from 'react';
import { useBrowser } from '../context/BrowserContext';
import { X, User, Plus, LogIn, LogOut, Check, Database, Shield } from 'lucide-react';

export default function ProfileModal() {
  const {
    isProfileOpen,
    setIsProfileOpen,
    profiles,
    activeProfileId,
    changeProfile,
    createNewProfile,
    user,
    setUser,
    setIsAuthOpen
  } = useBrowser();

  const [newProfileName, setNewProfileName] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);

  if (!isProfileOpen) return null;

  const handleCreate = async (e) => {
    e.preventDefault();
    if (newProfileName.trim()) {
      await createNewProfile(newProfileName.trim());
      setNewProfileName('');
      setShowAddForm(false);
    }
  };

  const handleSignOut = () => {
    localStorage.removeItem('nexus_auth_token');
    setUser(null);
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
      onClick={() => setIsProfileOpen(false)}
    >
      <div
        className="glass-panel animate-scale-up"
        style={{
          width: '480px',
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
            <User size={20} color="var(--accent-primary)" />
            <h2 style={{ fontSize: '16px', fontWeight: 600, color: 'var(--text-primary)' }}>
              Profile Management
            </h2>
          </div>
          <button className="btn-icon" onClick={() => setIsProfileOpen(false)}>
            <X size={18} />
          </button>
        </div>

        {/* Content */}
        <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '18px', background: 'var(--bg-surface)' }}>
          {/* Supabase Account Status Card */}
          <div
            style={{
              padding: '14px',
              borderRadius: '12px',
              background: 'rgba(30, 41, 59, 0.5)',
              border: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div style={{ width: '38px', height: '38px', borderRadius: '50%', background: 'linear-gradient(135deg, #6366f1, #8b5cf6)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: 600 }}>
                {user ? user.email?.charAt(0).toUpperCase() : <Database size={18} />}
              </div>
              <div>
                <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
                  {user ? user.email : 'Supabase Cloud Sync'}
                </div>
                <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                  {user ? 'Authenticated via Supabase' : 'Sign in to sync history & bookmarks'}
                </div>
              </div>
            </div>

            {user ? (
              <button
                onClick={handleSignOut}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  background: 'transparent',
                  border: '1px solid var(--border-medium)',
                  color: 'var(--text-secondary)',
                  padding: '6px 10px',
                  borderRadius: '6px',
                  fontSize: '11px',
                  cursor: 'pointer'
                }}
              >
                <LogOut size={13} />
                <span>Sign Out</span>
              </button>
            ) : (
              <button
                onClick={() => {
                  setIsProfileOpen(false);
                  setIsAuthOpen(true);
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  background: 'var(--accent-primary)',
                  border: 'none',
                  color: '#ffffff',
                  padding: '6px 12px',
                  borderRadius: '6px',
                  fontSize: '11px',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                <LogIn size={13} />
                <span>Sign In</span>
              </button>
            )}
          </div>

          {/* Profiles List */}
          <div>
            <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Browser Profiles
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {profiles.map(p => {
                const isActive = p.id === activeProfileId;
                return (
                  <div
                    key={p.id}
                    onClick={() => changeProfile(p.id)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '10px 14px',
                      borderRadius: '10px',
                      background: isActive ? 'rgba(99, 102, 241, 0.15)' : 'rgba(30, 41, 59, 0.3)',
                      border: `1px solid ${isActive ? 'var(--accent-primary)' : 'var(--border-subtle)'}`,
                      cursor: 'pointer',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <div
                        style={{
                          width: '28px',
                          height: '28px',
                          borderRadius: '50%',
                          background: isActive ? 'var(--accent-primary)' : 'var(--bg-surface-elevated)',
                          color: '#fff',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '12px',
                          fontWeight: 600
                        }}
                      >
                        {p.name.charAt(0)}
                      </div>
                      <span style={{ fontSize: '13px', fontWeight: isActive ? 600 : 400, color: 'var(--text-primary)' }}>
                        {p.name}
                      </span>
                    </div>

                    {isActive && (
                      <span style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '11px', color: 'var(--accent-primary)', fontWeight: 600 }}>
                        <Check size={14} /> Active
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Add Profile Section */}
          {showAddForm ? (
            <form onSubmit={handleCreate} style={{ display: 'flex', gap: '8px' }}>
              <input
                type="text"
                placeholder="New profile name (e.g. Work)"
                value={newProfileName}
                onChange={(e) => setNewProfileName(e.target.value)}
                className="input-field"
                autoFocus
              />
              <button
                type="submit"
                style={{
                  background: 'var(--accent-primary)',
                  border: 'none',
                  color: '#fff',
                  padding: '0 14px',
                  borderRadius: '8px',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                Add
              </button>
              <button
                type="button"
                className="btn-icon"
                onClick={() => setShowAddForm(false)}
              >
                <X size={16} />
              </button>
            </form>
          ) : (
            <button
              onClick={() => setShowAddForm(true)}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                padding: '10px',
                borderRadius: '10px',
                border: '1px dashed var(--border-medium)',
                background: 'transparent',
                color: 'var(--text-secondary)',
                fontSize: '12px',
                fontWeight: 500,
                cursor: 'pointer'
              }}
            >
              <Plus size={15} />
              <span>Create New Profile</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
