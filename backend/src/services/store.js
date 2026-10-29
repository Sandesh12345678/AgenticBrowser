import { supabase, isSupabaseConfigured } from '../config/supabase.js';

export const DEFAULT_PROFILE_ID = '00000000-0000-0000-0000-000000000001';

// Local resilient storage for offline or fallback
const localStore = {
  profiles: [
    {
      id: DEFAULT_PROFILE_ID,
      name: 'Primary Profile',
      avatar_url: '',
      is_active: true,
      created_at: new Date().toISOString()
    }
  ],
  activeProfileId: DEFAULT_PROFILE_ID,
  history: [],
  bookmarks: [
    {
      id: 'b-1',
      profile_id: DEFAULT_PROFILE_ID,
      title: 'Google',
      url: 'https://www.google.com',
      favicon_url: 'https://www.google.com/favicon.ico',
      folder: 'Bookmarks Bar'
    },
    {
      id: 'b-2',
      profile_id: DEFAULT_PROFILE_ID,
      title: 'GitHub',
      url: 'https://github.com',
      favicon_url: 'https://github.githubassets.com/favicons/favicon.svg',
      folder: 'Bookmarks Bar'
    },
    {
      id: 'b-3',
      profile_id: DEFAULT_PROFILE_ID,
      title: 'Wikipedia',
      url: 'https://www.wikipedia.org',
      favicon_url: 'https://en.wikipedia.org/static/favicon/wikipedia.ico',
      folder: 'Bookmarks Bar'
    },
    {
      id: 'b-4',
      profile_id: DEFAULT_PROFILE_ID,
      title: 'YouTube',
      url: 'https://www.youtube.com',
      favicon_url: 'https://www.youtube.com/favicon.ico',
      folder: 'Bookmarks Bar'
    }
  ],
  settings: {
    [DEFAULT_PROFILE_ID]: {
      profile_id: DEFAULT_PROFILE_ID,
      search_engine: 'google',
      home_page_url: 'about:blank',
      startup_behavior: 'newtab',
      theme: 'dark',
      bookmarks_bar_visible: true,
      do_not_track: true,
      clear_cache_on_exit: false,
      ai_sidepanel_enabled: true,
      gemini_api_key: ''
    }
  },
  shortcuts: [
    { id: 's-1', profile_id: DEFAULT_PROFILE_ID, title: 'Google', url: 'https://www.google.com', color: '#4285F4', icon_letter: 'G' },
    { id: 's-2', profile_id: DEFAULT_PROFILE_ID, title: 'GitHub', url: 'https://github.com', color: '#24292e', icon_letter: 'GH' },
    { id: 's-3', profile_id: DEFAULT_PROFILE_ID, title: 'YouTube', url: 'https://www.youtube.com', color: '#FF0000', icon_letter: 'YT' },
    { id: 's-4', profile_id: DEFAULT_PROFILE_ID, title: 'Supabase', url: 'https://supabase.com', color: '#3ECF8E', icon_letter: 'SB' },
    { id: 's-5', profile_id: DEFAULT_PROFILE_ID, title: 'Wikipedia', url: 'https://www.wikipedia.org', color: '#555555', icon_letter: 'W' },
    { id: 's-6', profile_id: DEFAULT_PROFILE_ID, title: 'ChatGPT', url: 'https://chatgpt.com', color: '#10a37f', icon_letter: 'AI' },
    { id: 's-7', profile_id: DEFAULT_PROFILE_ID, title: 'Reddit', url: 'https://reddit.com', color: '#FF4500', icon_letter: 'R' },
    { id: 's-8', profile_id: DEFAULT_PROFILE_ID, title: 'arXiv Papers', url: 'https://arxiv.org', color: '#B31B1B', icon_letter: 'AX' }
  ]
};

function normalizeProfileId(id) {
  if (!id || id === 'default-profile-1') return DEFAULT_PROFILE_ID;
  return id;
}

// ================= HISTORY OPERATIONS =================
export async function getHistory(profileId, searchQuery = '', limit = 100) {
  const targetProfileId = normalizeProfileId(profileId);
  if (isSupabaseConfigured) {
    try {
      let query = supabase
        .from('browser_history')
        .select('*')
        .order('visited_at', { ascending: false })
        .limit(limit);

      if (targetProfileId) {
        query = query.eq('profile_id', targetProfileId);
      }
      if (searchQuery) {
        query = query.or(`title.ilike.%${searchQuery}%,url.ilike.%${searchQuery}%`);
      }

      const { data, error } = await query;
      if (!error && data) return data;
      console.warn('Supabase history fetch error:', error?.message);
    } catch (err) {
      console.warn('Supabase query failed:', err.message);
    }
  }

  // Fallback to local
  let results = [...localStore.history];
  if (targetProfileId) {
    results = results.filter(h => h.profile_id === targetProfileId);
  }
  if (searchQuery) {
    const q = searchQuery.toLowerCase();
    results = results.filter(h => (h.title && h.title.toLowerCase().includes(q)) || (h.url && h.url.toLowerCase().includes(q)));
  }
  return results.slice(0, limit);
}

export async function addHistory(item) {
  const profile_id = normalizeProfileId(item.profile_id || localStore.activeProfileId);
  
  if (isSupabaseConfigured) {
    try {
      const { data, error } = await supabase.from('browser_history').insert([{
        profile_id,
        url: item.url,
        title: item.title || item.url,
        favicon_url: item.favicon_url || '',
        visited_at: new Date().toISOString()
      }]).select();

      if (!error && data && data[0]) {
        localStore.history.unshift(data[0]);
        return data[0];
      }
      console.warn('Supabase history insert error:', error?.message);
    } catch (err) {
      console.warn('Supabase history insert failed:', err.message);
    }
  }

  const newEntry = {
    id: 'h-' + Date.now(),
    profile_id,
    url: item.url,
    title: item.title || item.url,
    favicon_url: item.favicon_url || '',
    visit_count: 1,
    visited_at: new Date().toISOString()
  };

  localStore.history.unshift(newEntry);
  return newEntry;
}

export async function deleteHistoryItem(id) {
  localStore.history = localStore.history.filter(h => h.id !== id);
  if (isSupabaseConfigured) {
    try {
      await supabase.from('browser_history').delete().eq('id', id);
    } catch (err) {
      console.warn('Supabase history delete failed:', err.message);
    }
  }
  return true;
}

export async function clearAllHistory(profileId) {
  const targetProfileId = normalizeProfileId(profileId);
  if (targetProfileId) {
    localStore.history = localStore.history.filter(h => h.profile_id !== targetProfileId);
  } else {
    localStore.history = [];
  }

  if (isSupabaseConfigured) {
    try {
      if (targetProfileId) {
        await supabase.from('browser_history').delete().eq('profile_id', targetProfileId);
      } else {
        await supabase.from('browser_history').delete().neq('url', '__never_match__');
      }
    } catch (err) {
      console.warn('Supabase history clear failed:', err.message);
    }
  }
  return true;
}

// ================= BOOKMARKS OPERATIONS =================
export async function getBookmarks(profileId) {
  const targetProfileId = normalizeProfileId(profileId);
  if (isSupabaseConfigured) {
    try {
      let query = supabase.from('bookmarks').select('*').order('created_at', { ascending: true });
      if (targetProfileId) query = query.eq('profile_id', targetProfileId);
      const { data, error } = await query;
      if (!error && data) return data;
      console.warn('Supabase bookmarks fetch warning:', error?.message);
    } catch (err) {
      console.warn('Supabase bookmarks fetch failed:', err.message);
    }
  }

  return localStore.bookmarks.filter(b => !targetProfileId || b.profile_id === targetProfileId);
}

export async function addBookmark(item) {
  const profile_id = normalizeProfileId(item.profile_id || localStore.activeProfileId);

  if (isSupabaseConfigured) {
    try {
      const { data, error } = await supabase.from('bookmarks').insert([{
        profile_id,
        title: item.title || item.url,
        url: item.url,
        favicon_url: item.favicon_url || '',
        folder: item.folder || 'Bookmarks Bar'
      }]).select();

      if (!error && data && data[0]) {
        localStore.bookmarks.push(data[0]);
        return data[0];
      }
      console.warn('Supabase bookmark insert error:', error?.message);
    } catch (err) {
      console.warn('Supabase bookmark insert failed:', err.message);
    }
  }

  const newBookmark = {
    id: 'b-' + Date.now(),
    profile_id,
    title: item.title || item.url,
    url: item.url,
    favicon_url: item.favicon_url || '',
    folder: item.folder || 'Bookmarks Bar',
    created_at: new Date().toISOString()
  };

  localStore.bookmarks.push(newBookmark);
  return newBookmark;
}

export async function deleteBookmark(id) {
  localStore.bookmarks = localStore.bookmarks.filter(b => b.id !== id);
  if (isSupabaseConfigured) {
    try {
      await supabase.from('bookmarks').delete().eq('id', id);
    } catch (err) {
      console.warn('Supabase bookmark delete failed:', err.message);
    }
  }
  return true;
}

export async function updateBookmark(id, updates) {
  const index = localStore.bookmarks.findIndex(b => b.id === id);
  if (index !== -1) {
    localStore.bookmarks[index] = { ...localStore.bookmarks[index], ...updates };
  }
  if (isSupabaseConfigured) {
    try {
      const { data, error } = await supabase.from('bookmarks').update(updates).eq('id', id).select();
      if (!error && data && data[0]) return data[0];
    } catch (err) {
      console.warn('Supabase bookmark update failed:', err.message);
    }
  }
  return localStore.bookmarks[index] || null;
}

// ================= SETTINGS OPERATIONS =================
export async function getSettings(profileId = DEFAULT_PROFILE_ID) {
  const targetProfileId = normalizeProfileId(profileId);
  if (isSupabaseConfigured) {
    try {
      const { data, error } = await supabase
        .from('browser_settings')
        .select('*')
        .eq('profile_id', targetProfileId)
        .maybeSingle();

      if (!error && data) return data;
    } catch (err) {
      console.warn('Supabase settings fetch failed:', err.message);
    }
  }

  return localStore.settings[targetProfileId] || {
    profile_id: targetProfileId,
    search_engine: 'google',
    home_page_url: 'about:blank',
    startup_behavior: 'newtab',
    theme: 'dark',
    bookmarks_bar_visible: true,
    do_not_track: true,
    clear_cache_on_exit: false,
    ai_sidepanel_enabled: true,
    gemini_api_key: ''
  };
}

export async function updateSettings(profileId, newSettings) {
  const targetProfileId = normalizeProfileId(profileId);
  const current = await getSettings(targetProfileId);
  const updated = { ...current, ...newSettings, profile_id: targetProfileId, updated_at: new Date().toISOString() };
  localStore.settings[targetProfileId] = updated;

  if (isSupabaseConfigured) {
    try {
      const { data, error } = await supabase
        .from('browser_settings')
        .upsert([updated], { onConflict: 'profile_id' })
        .select();

      if (!error && data && data[0]) return data[0];
      if (error) console.warn('Supabase settings update error:', error.message);
    } catch (err) {
      console.warn('Supabase settings update failed:', err.message);
    }
  }

  return updated;
}

// ================= PROFILES OPERATIONS =================
export async function getProfiles() {
  if (isSupabaseConfigured) {
    try {
      const { data, error } = await supabase.from('profiles').select('*').order('created_at', { ascending: true });
      if (!error && data && data.length > 0) return data;
      if (error) console.warn('Supabase profiles fetch error:', error.message);
    } catch (err) {
      console.warn('Supabase profiles fetch failed:', err.message);
    }
  }

  return localStore.profiles;
}

export async function createProfile(name, avatar_url = '') {
  if (isSupabaseConfigured) {
    try {
      const { data: profData, error: profErr } = await supabase
        .from('profiles')
        .insert([{ name, avatar_url, is_active: false }])
        .select();

      if (!profErr && profData && profData[0]) {
        const createdProfile = profData[0];
        await supabase.from('browser_settings').insert([{
          profile_id: createdProfile.id,
          search_engine: 'google',
          theme: 'dark'
        }]);
        localStore.profiles.push(createdProfile);
        return createdProfile;
      }
      if (profErr) console.warn('Supabase profile create error:', profErr.message);
    } catch (err) {
      console.warn('Supabase profile create failed:', err.message);
    }
  }

  const id = 'profile-' + Date.now();
  const fallback = { id, name, avatar_url, is_active: false, created_at: new Date().toISOString() };
  localStore.profiles.push(fallback);
  return fallback;
}

export async function switchProfile(id) {
  const targetId = normalizeProfileId(id);
  localStore.activeProfileId = targetId;
  localStore.profiles.forEach(p => {
    p.is_active = p.id === targetId;
  });
  return targetId;
}

export async function updateProfile(id, updates) {
  const targetId = normalizeProfileId(id);
  const index = localStore.profiles.findIndex(p => p.id === targetId);
  if (index !== -1) {
    localStore.profiles[index] = { ...localStore.profiles[index], ...updates, updated_at: new Date().toISOString() };
  }
  if (isSupabaseConfigured) {
    try {
      const { data, error } = await supabase.from('profiles').update(updates).eq('id', targetId).select();
      if (!error && data && data[0]) return data[0];
    } catch (err) {
      console.warn('Supabase profile update failed:', err.message);
    }
  }
  return localStore.profiles[index] || null;
}

export async function deleteProfile(id) {
  const targetId = normalizeProfileId(id);
  // Prevent deleting when only 1 profile remains
  if (localStore.profiles.length <= 1) {
    throw new Error('Cannot delete the last remaining profile');
  }

  localStore.profiles = localStore.profiles.filter(p => p.id !== targetId);
  localStore.history = localStore.history.filter(h => h.profile_id !== targetId);
  localStore.bookmarks = localStore.bookmarks.filter(b => b.profile_id !== targetId);
  localStore.shortcuts = localStore.shortcuts.filter(s => s.profile_id !== targetId);
  delete localStore.settings[targetId];

  // If deleted profile was active, switch to first available profile
  if (localStore.activeProfileId === targetId) {
    localStore.activeProfileId = localStore.profiles[0].id;
    localStore.profiles[0].is_active = true;
  }

  if (isSupabaseConfigured) {
    try {
      await supabase.from('profiles').delete().eq('id', targetId);
    } catch (err) {
      console.warn('Supabase profile delete failed:', err.message);
    }
  }

  return { success: true, activeProfileId: localStore.activeProfileId };
}

// ================= SHORTCUTS OPERATIONS =================
export async function getShortcuts(profileId) {
  const targetProfileId = normalizeProfileId(profileId);
  if (isSupabaseConfigured) {
    try {
      let query = supabase.from('shortcuts').select('*').order('created_at', { ascending: true });
      if (targetProfileId) query = query.eq('profile_id', targetProfileId);
      const { data, error } = await query;
      if (!error && data && data.length > 0) return data;
    } catch (err) {
      console.warn('Supabase shortcuts fetch failed:', err.message);
    }
  }

  let list = localStore.shortcuts.filter(s => !targetProfileId || s.profile_id === targetProfileId);
  // If user has no shortcuts for this profile, provide sensible defaults
  if (list.length === 0 && targetProfileId) {
    const defaults = [
      { id: 's-' + Date.now() + '-1', profile_id: targetProfileId, title: 'Google', url: 'https://www.google.com', color: '#4285F4', icon_letter: 'G' },
      { id: 's-' + Date.now() + '-2', profile_id: targetProfileId, title: 'GitHub', url: 'https://github.com', color: '#24292e', icon_letter: 'GH' },
      { id: 's-' + Date.now() + '-3', profile_id: targetProfileId, title: 'YouTube', url: 'https://www.youtube.com', color: '#FF0000', icon_letter: 'YT' },
      { id: 's-' + Date.now() + '-4', profile_id: targetProfileId, title: 'Supabase', url: 'https://supabase.com', color: '#3ECF8E', icon_letter: 'SB' },
      { id: 's-' + Date.now() + '-5', profile_id: targetProfileId, title: 'Wikipedia', url: 'https://www.wikipedia.org', color: '#555555', icon_letter: 'W' },
      { id: 's-' + Date.now() + '-6', profile_id: targetProfileId, title: 'ChatGPT', url: 'https://chatgpt.com', color: '#10a37f', icon_letter: 'AI' }
    ];
    localStore.shortcuts.push(...defaults);
    return defaults;
  }
  return list;
}

export async function addShortcut(item) {
  const profile_id = normalizeProfileId(item.profile_id || localStore.activeProfileId);
  const color = item.color || '#6366f1';
  const icon_letter = item.icon_letter || (item.title ? item.title.slice(0, 2).toUpperCase() : 'W');

  if (isSupabaseConfigured) {
    try {
      const { data, error } = await supabase.from('shortcuts').insert([{
        profile_id,
        title: item.title || item.url,
        url: item.url,
        color,
        icon_letter
      }]).select();

      if (!error && data && data[0]) {
        localStore.shortcuts.push(data[0]);
        return data[0];
      }
    } catch (err) {
      console.warn('Supabase shortcut insert failed:', err.message);
    }
  }

  const newShortcut = {
    id: 's-' + Date.now(),
    profile_id,
    title: item.title || item.url,
    url: item.url,
    color,
    icon_letter,
    created_at: new Date().toISOString()
  };

  localStore.shortcuts.push(newShortcut);
  return newShortcut;
}

export async function updateShortcut(id, updates) {
  const index = localStore.shortcuts.findIndex(s => s.id === id);
  if (index !== -1) {
    localStore.shortcuts[index] = { ...localStore.shortcuts[index], ...updates };
  }

  if (isSupabaseConfigured) {
    try {
      const { data, error } = await supabase.from('shortcuts').update(updates).eq('id', id).select();
      if (!error && data && data[0]) return data[0];
    } catch (err) {
      console.warn('Supabase shortcut update failed:', err.message);
    }
  }

  return localStore.shortcuts[index] || null;
}

export async function deleteShortcut(id) {
  localStore.shortcuts = localStore.shortcuts.filter(s => s.id !== id);
  if (isSupabaseConfigured) {
    try {
      await supabase.from('shortcuts').delete().eq('id', id);
    } catch (err) {
      console.warn('Supabase shortcut delete failed:', err.message);
    }
  }
  return true;
}

