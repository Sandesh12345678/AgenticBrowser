import React, { useState } from 'react';
import { useBrowser } from '../context/BrowserContext';
import { api } from '../services/api';
import {
  X,
  User,
  Plus,
  LogIn,
  LogOut,
  Check,
  Database,
  Pencil,
  Trash2,
  Shield,
  Palette,
  ExternalLink
} from 'lucide-react';

const PROFILE_COLORS = [
  '#6366f1', // Indigo
  '#ec4899', // Pink
  '#10b981', // Emerald
  '#f59e0b', // Amber
  '#06b6d4', // Cyan
  '#8b5cf6', // Purple
  '#f43f5e', // Rose
  '#3b82f6'  // Blue
];

export default function ProfileModal() {
  const {
    isProfileOpen,
    setIsProfileOpen,
    profiles,
    activeProfileId,
    changeProfile,
    openProfileInSeparateBrowser,
    createNewProfile,
    updateProfile,
    deleteProfile,
    user,
    setUser,
    setIsAuthOpen,
    isIncognitoWindow,
    activeTab
  } = useBrowser();

  const isPrivate = isIncognitoWindow || !!activeTab?.isIncognito;

  const [newProfileName, setNewProfileName] = useState('');
  const [selectedColor, setSelectedColor] = useState('#6366f1');
  const [showAddForm, setShowAddForm] = useState(false);

  // Edit State
  const [editingProfileId, setEditingProfileId] = useState(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Strictly NO profile modal for private tabs or incognito windows
  if (!isProfileOpen || isPrivate) return null;

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!newProfileName.trim()) return;
    try {
      await createNewProfile(newProfileName.trim(), selectedColor);
      setNewProfileName('');
      setShowAddForm(false);
      setErrorMsg('');
    } catch (err) {
      setErrorMsg('Failed to create profile');
    }
  };

  const handleStartEdit = (profile, e) => {
    e.stopPropagation();
    setEditingProfileId(profile.id);
    setEditName(profile.name);
    setEditColor(profile.avatar_url || '#6366f1');
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editName.trim()) return;
    try {
      await updateProfile(editingProfileId, {
        name: editName.trim(),
        avatar_url: editColor
      });
      setEditingProfileId(null);
    } catch (err) {
      setErrorMsg('Failed to update profile');
    }
  };

  const handleDeleteProfile = async (id, e) => {
    e.stopPropagation();
    if (profiles.length <= 1) {
      alert('You cannot delete the only remaining profile in the browser.');
      return;
    }
    if (confirm('Are you sure you want to delete this profile? Associated bookmarks and history will be cleared.')) {
      try {
        await deleteProfile(id);
      } catch (err) {
        alert(err.message || 'Failed to delete profile');
      }
    }
  };

  const handleSignOut = async () => {
    try {
      await api.signOut();
    } catch (err) {
      console.warn('Sign out error:', err);
    }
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
        backgroundColor: 'var(--bg-modal-backdrop)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 500
      }}
      onClick={() => setIsProfileOpen(false)}
    >
      <div
        className="glass-panel animate-scale-up"
        style={{
          width: '520px',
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
            <User size={20} color="var(--accent-primary)" />
            <h2 style={{ fontSize: '16px', fontWeight: 600, color: 'var(--text-primary)' }}>
              Dynamic Profile Management
            </h2>
          </div>
          <button className="btn-icon" onClick={() => setIsProfileOpen(false)}>
            <X size={18} />
          </button>
        </div>

        {/* Content */}
        <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '18px', background: 'var(--bg-surface)' }}>
          {errorMsg && (
            <div style={{ padding: '8px 12px', borderRadius: '8px', background: 'rgba(239, 68, 68, 0.15)', color: '#ef4444', fontSize: '12px' }}>
              {errorMsg}
            </div>
          )}

          {/* Supabase Account Status Card */}
          <div
            style={{
              padding: '14px',
              borderRadius: '12px',
              background: 'var(--bg-card)',
              border: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div
                style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '50%',
                  background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#fff',
                  fontWeight: 600
                }}
              >
                {user ? user.email?.charAt(0).toUpperCase() : <Database size={18} />}
              </div>
              <div>
                <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
                  {user ? user.email : 'Supabase Cloud Sync'}
                </div>
                <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                  {user ? 'Profiles & Bookmarks Synced' : 'Sign in to sync profiles across devices'}
                </div>
              </div>
            </div>

            {user ? (
              <button
                onClick={handleSignOut}
                className="btn-secondary"
                style={{ padding: '5px 10px', fontSize: '11px' }}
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
                className="btn-primary"
                style={{ padding: '6px 12px', fontSize: '11px' }}
              >
                <LogIn size={13} />
                <span>Sign In</span>
              </button>
            )}
          </div>

          {/* Profiles List */}
          <div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: '10px'
              }}
            >
              <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                Profiles ({profiles.length})
              </div>
              {!showAddForm && !editingProfileId && (
                <button
                  onClick={() => setShowAddForm(true)}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--accent-primary)',
                    fontSize: '11px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}
                >
                  <Plus size={13} />
                  <span>Create Profile</span>
                </button>
              )}
            </div>

            {/* List */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {profiles.map(p => {
                const isActive = p.id === activeProfileId;
                const profileColor = p.avatar_url && p.avatar_url.startsWith('#') ? p.avatar_url : 'var(--accent-primary)';

                if (editingProfileId === p.id) {
                  return (
                    <form
                      key={p.id}
                      onSubmit={handleSaveEdit}
                      style={{
                        padding: '12px',
                        borderRadius: '10px',
                        background: 'var(--bg-surface-elevated)',
                        border: '1px solid var(--accent-primary)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '10px'
                      }}
                    >
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <input
                          type="text"
                          required
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className="input-field"
                          autoFocus
                        />
                        <button type="submit" className="btn-primary" style={{ padding: '0 12px' }}>
                          Save
                        </button>
                        <button
                          type="button"
                          className="btn-secondary"
                          style={{ padding: '0 10px' }}
                          onClick={() => setEditingProfileId(null)}
                        >
                          Cancel
                        </button>
                      </div>

                      <div style={{ display: 'flex', gap: '6px' }}>
                        {PROFILE_COLORS.map(c => (
                          <div
                            key={c}
                            onClick={() => setEditColor(c)}
                            style={{
                              width: '20px',
                              height: '20px',
                              borderRadius: '50%',
                              background: c,
                              cursor: 'pointer',
                              border: editColor === c ? '2px solid #fff' : 'none'
                            }}
                          />
                        ))}
                      </div>
                    </form>
                  );
                }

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
                      background: isActive ? 'var(--bg-surface-elevated)' : 'var(--bg-card)',
                      border: `1px solid ${isActive ? 'var(--accent-primary)' : 'var(--border-subtle)'}`,
                      cursor: 'pointer',
                      transition: 'all 0.15s ease'
                    }}
                    onMouseEnter={(e) => {
                      if (!isActive) e.currentTarget.style.background = 'var(--bg-card-hover)';
                    }}
                    onMouseLeave={(e) => {
                      if (!isActive) e.currentTarget.style.background = 'var(--bg-card)';
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <div
                        style={{
                          width: '32px',
                          height: '32px',
                          borderRadius: '50%',
                          background: profileColor,
                          color: '#fff',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '13px',
                          fontWeight: 700,
                          boxShadow: `0 2px 8px ${profileColor}44`
                        }}
                      >
                        {p.name.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <div style={{ fontSize: '13px', fontWeight: isActive ? 600 : 500, color: 'var(--text-primary)' }}>
                          {p.name}
                        </div>
                        <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                          {isActive ? 'Active in this Window' : 'Click to open in separate window'}
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      {isActive ? (
                        <span style={{ display: 'flex', alignItems: 'center', gap: '3px', fontSize: '11px', color: 'var(--accent-primary)', fontWeight: 600, marginRight: '4px' }}>
                          <Check size={14} /> This Window
                        </span>
                      ) : (
                        <button
                          className="btn-secondary"
                          style={{ padding: '3px 8px', fontSize: '11px', display: 'flex', alignItems: 'center', gap: '4px' }}
                          onClick={(e) => {
                            e.stopPropagation();
                            openProfileInSeparateBrowser(p.id, p.name);
                            setIsProfileOpen(false);
                          }}
                          title="Open this profile in a separate browser window"
                        >
                          <ExternalLink size={11} />
                          <span>Open Window</span>
                        </button>
                      )}

                      {/* Edit Button */}
                      <button
                        className="btn-icon"
                        style={{ width: '26px', height: '26px' }}
                        onClick={(e) => handleStartEdit(p, e)}
                        title="Edit profile"
                      >
                        <Pencil size={12} />
                      </button>

                      {/* Delete Button (disabled if only 1 profile) */}
                      {profiles.length > 1 && (
                        <button
                          className="btn-icon"
                          style={{ width: '26px', height: '26px' }}
                          onClick={(e) => handleDeleteProfile(p.id, e)}
                          title="Delete profile"
                        >
                          <Trash2 size={12} color="#f43f5e" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Add Profile Form */}
          {showAddForm && (
            <form
              onSubmit={handleCreate}
              className="animate-fade-in"
              style={{
                padding: '14px',
                borderRadius: '12px',
                background: 'var(--bg-surface-elevated)',
                border: '1px solid var(--border-accent)',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px'
              }}
            >
              <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)' }}>
                Create New Profile
              </div>

              <input
                type="text"
                placeholder="Profile name (e.g. Work, College, Personal)"
                value={newProfileName}
                onChange={(e) => setNewProfileName(e.target.value)}
                className="input-field"
                autoFocus
              />

              <div>
                <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-secondary)', marginBottom: '6px' }}>
                  Avatar Color
                </label>
                <div style={{ display: 'flex', gap: '8px' }}>
                  {PROFILE_COLORS.map(c => (
                    <div
                      key={c}
                      onClick={() => setSelectedColor(c)}
                      style={{
                        width: '24px',
                        height: '24px',
                        borderRadius: '50%',
                        background: c,
                        cursor: 'pointer',
                        border: selectedColor === c ? '2px solid #ffffff' : 'none',
                        boxShadow: selectedColor === c ? '0 0 8px rgba(255,255,255,0.7)' : 'none',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#fff'
                      }}
                    >
                      {selectedColor === c && <Check size={12} />}
                    </div>
                  ))}
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' }}>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setShowAddForm(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                >
                  Create Profile
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
