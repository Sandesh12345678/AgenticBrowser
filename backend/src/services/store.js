import crypto from 'crypto';
import { supabase, isSupabaseConfigured } from '../config/supabase.js';

export const DEFAULT_USER_ID = '00000000-0000-0000-0000-000000000000';
export const DEFAULT_PROFILE_ID = '00000000-0000-0000-0000-000000000001';

export function isValidUuid(id) {
  return typeof id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

// In-Memory Multi-Tenant Resilient Store
const localStore = {
  users: [
    {
      id: DEFAULT_USER_ID,
      email: 'demo@ai-browser.local',
      password_hash: '',
      name: 'Default User',
      created_at: new Date().toISOString(),
      last_login_at: new Date().toISOString()
    }
  ],
  otpCodes: [], // { id, email, otp_code, purpose, expires_at, used, created_at }
  // Map of userId -> { profiles, activeProfileId, history, bookmarks, settings, shortcuts }
  userStores: {}
};

function normalizeUserId(userId) {
  if (!userId || !isValidUuid(userId)) return DEFAULT_USER_ID;
  return userId;
}

function normalizeProfileId(id) {
  if (!id) return null;
  if (id === 'default-profile-1' || !isValidUuid(id)) return DEFAULT_PROFILE_ID;
  return id;
}

/**
 * Get or initialize an isolated data partition for a specific user.
 * Guarantees 100% data separation between different browser accounts.
 */
function getUserStore(rawUserId) {
  const userId = normalizeUserId(rawUserId);
  if (!localStore.userStores[userId]) {
    const userProfileId = userId === DEFAULT_USER_ID ? DEFAULT_PROFILE_ID : crypto.randomUUID();
    localStore.userStores[userId] = {
      profiles: [
        {
          id: userProfileId,
          user_id: userId,
          name: 'Primary Profile',
          avatar_url: '#6366f1',
          is_active: true,
          created_at: new Date().toISOString()
        }
      ],
      activeProfileId: userProfileId,
      history: [],
      bookmarks: [],
      settings: {
        [userProfileId]: {
          profile_id: userProfileId,
          user_id: userId,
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
      shortcuts: [],
      chats: [],
      chatMessages: {}
    };
  }
  if (!localStore.userStores[userId].chats) localStore.userStores[userId].chats = [];
  if (!localStore.userStores[userId].chatMessages) localStore.userStores[userId].chatMessages = {};
  return localStore.userStores[userId];
}

// Initialize default user store
getUserStore(DEFAULT_USER_ID);

// ================= USER & AUTHENTICATION OPERATIONS =================

export async function findUserByEmail(email) {
  if (!email) return null;
  const cleanEmail = email.trim().toLowerCase();

  if (isSupabaseConfigured) {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('email', cleanEmail)
        .maybeSingle();

      if (!error && data) return data;
    } catch (err) {
      console.warn('Supabase findUserByEmail failed:', err.message);
    }
  }

  return localStore.users.find(u => u.email.toLowerCase() === cleanEmail) || null;
}

export async function findUserById(id) {
  if (!id) return null;

  if (isSupabaseConfigured) {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('id, email, name, last_login_at, created_at')
        .eq('id', id)
        .maybeSingle();

      if (!error && data) return data;
    } catch (err) {
      console.warn('Supabase findUserById failed:', err.message);
    }
  }

  const u = localStore.users.find(user => user.id === id);
  if (!u) return null;
  const { password_hash, ...safeUser } = u;
  return safeUser;
}

export async function createUser({ email, password_hash, name = '' }) {
  const cleanEmail = email.trim().toLowerCase();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  if (isSupabaseConfigured) {
    try {
      const { data, error } = await supabase
        .from('users')
        .insert([{
          email: cleanEmail,
          password_hash,
          name: name || cleanEmail.split('@')[0],
          created_at: now
        }])
        .select();

      if (!error && data && data[0]) {
        const created = data[0];
        // Auto-create primary profile in Supabase
        const profId = crypto.randomUUID();
        const { data: profData, error: profErr } = await supabase.from('profiles').insert([{
          id: profId,
          user_id: created.id,
          name: 'Primary Profile',
          avatar_url: '#6366f1',
          is_active: true
        }]).select();

        if (profErr) {
          console.warn('Supabase profile auto-create error:', profErr.message);
        }

        const activeProfileId = (profData && profData[0]) ? profData[0].id : profId;
        const { error: setErr } = await supabase.from('browser_settings').insert([{
          profile_id: activeProfileId,
          search_engine: 'google',
          theme: 'dark'
        }]);

        if (setErr) {
          console.warn('Supabase settings auto-create error:', setErr.message);
        }

        const uStore = getUserStore(created.id);
        if (profData && profData[0]) {
          uStore.profiles = profData;
          uStore.activeProfileId = activeProfileId;
        }
        return created;
      }
      console.warn('Supabase createUser error:', error?.message);
    } catch (err) {
      console.warn('Supabase createUser failed:', err.message);
    }
  }

  const newUser = {
    id,
    email: cleanEmail,
    password_hash,
    name: name || cleanEmail.split('@')[0],
    created_at: now,
    last_login_at: now
  };

  localStore.users.push(newUser);
  getUserStore(id); // Initialize isolated storage
  return newUser;
}

export async function updateUserPassword(email, password_hash) {
  const cleanEmail = email.trim().toLowerCase();
  const now = new Date().toISOString();

  if (isSupabaseConfigured) {
    try {
      const { data, error } = await supabase
        .from('users')
        .update({ password_hash, updated_at: now })
        .eq('email', cleanEmail)
        .select();

      if (!error && data && data[0]) return data[0];
    } catch (err) {
      console.warn('Supabase updateUserPassword failed:', err.message);
    }
  }

  const user = localStore.users.find(u => u.email.toLowerCase() === cleanEmail);
  if (user) {
    user.password_hash = password_hash;
    user.updated_at = now;
    return user;
  }
  return null;
}

export async function updateUserLastLogin(id) {
  const now = new Date().toISOString();
  if (isSupabaseConfigured) {
    try {
      await supabase.from('users').update({ last_login_at: now }).eq('id', id);
    } catch {}
  }
  const user = localStore.users.find(u => u.id === id);
  if (user) user.last_login_at = now;
}

// ================= OTP CODES OPERATIONS =================

export async function saveOtp({ email, otp_code, purpose, expires_in_minutes = 10 }) {
  const cleanEmail = email.trim().toLowerCase();
  const id = 'otp-' + Date.now();
  const expiresAt = new Date(Date.now() + expires_in_minutes * 60 * 1000).toISOString();
  const now = new Date().toISOString();

  // Invalidate any existing unused OTPs for this email and purpose
  localStore.otpCodes.forEach(o => {
    if (o.email === cleanEmail && o.purpose === purpose && !o.used) {
      o.used = true;
    }
  });

  if (isSupabaseConfigured) {
    try {
      await supabase
        .from('otp_codes')
        .update({ used: true })
        .eq('email', cleanEmail)
        .eq('purpose', purpose);

      const { data, error } = await supabase
        .from('otp_codes')
        .insert([{
          email: cleanEmail,
          otp_code,
          purpose,
          expires_at: expiresAt,
          used: false,
          created_at: now
        }])
        .select();

      if (!error && data && data[0]) return data[0];
    } catch (err) {
      console.warn('Supabase saveOtp failed:', err.message);
    }
  }

  const otpRecord = {
    id,
    email: cleanEmail,
    otp_code,
    purpose,
    expires_at: expiresAt,
    used: false,
    created_at: now
  };

  localStore.otpCodes.push(otpRecord);
  return otpRecord;
}

export async function verifyAndConsumeOtp({ email, otp_code, purpose }) {
  const cleanEmail = email.trim().toLowerCase();
  const cleanCode = (otp_code || '').trim();
  const now = new Date();

  if (isSupabaseConfigured) {
    try {
      const { data, error } = await supabase
        .from('otp_codes')
        .select('*')
        .eq('email', cleanEmail)
        .eq('purpose', purpose)
        .eq('otp_code', cleanCode)
        .eq('used', false)
        .order('created_at', { ascending: false })
        .limit(1);

      if (!error && data && data.length > 0) {
        const record = data[0];
        if (new Date(record.expires_at) > now) {
          await supabase.from('otp_codes').update({ used: true }).eq('id', record.id);
          return { valid: true, record };
        } else {
          return { valid: false, message: 'Verification code has expired. Please request a new one.' };
        }
      }
    } catch (err) {
      console.warn('Supabase verifyAndConsumeOtp failed:', err.message);
    }
  }

  const record = localStore.otpCodes.find(o =>
    o.email === cleanEmail &&
    o.purpose === purpose &&
    o.otp_code === cleanCode &&
    !o.used
  );

  if (!record) {
    return { valid: false, message: 'Invalid verification code. Please check and try again.' };
  }

  if (new Date(record.expires_at) <= now) {
    record.used = true;
    return { valid: false, message: 'Verification code has expired. Please request a new one.' };
  }

  record.used = true;
  return { valid: true, record };
}

// ================= MULTI-TENANT HISTORY OPERATIONS =================

export async function getHistory(userId, profileId, searchQuery = '', limit = 100) {
  const uStore = getUserStore(userId);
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
    } catch (err) {
      console.warn('Supabase history fetch failed:', err.message);
    }
  }

  let results = [...uStore.history];
  if (targetProfileId) {
    results = results.filter(h => h.profile_id === targetProfileId);
  }
  if (searchQuery) {
    const q = searchQuery.toLowerCase();
    results = results.filter(h => (h.title && h.title.toLowerCase().includes(q)) || (h.url && h.url.toLowerCase().includes(q)));
  }
  return results.slice(0, limit);
}

export async function addHistory(userId, item) {
  const uStore = getUserStore(userId);
  const profile_id = normalizeProfileId(item.profile_id) || normalizeProfileId(uStore.activeProfileId) || DEFAULT_PROFILE_ID;

  // Dedup: skip if same URL visited within 30 seconds for same profile
  const recentEntry = uStore.history.find(h => 
    h.profile_id === profile_id && 
    h.url === item.url && 
    (Date.now() - new Date(h.visited_at).getTime()) < 30000
  );
  if (recentEntry) return recentEntry;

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
        uStore.history.unshift(data[0]);
        return data[0];
      }
      if (error) {
        console.warn('Supabase history insert error:', error.message);
      }
    } catch (err) {
      console.warn('Supabase history insert failed:', err.message);
    }
  }

  const newEntry = {
    id: crypto.randomUUID(),
    profile_id,
    url: item.url,
    title: item.title || item.url,
    favicon_url: item.favicon_url || '',
    visit_count: 1,
    visited_at: new Date().toISOString()
  };

  uStore.history.unshift(newEntry);
  return newEntry;
}

export async function deleteHistoryItem(userId, id) {
  const uStore = getUserStore(userId);
  uStore.history = uStore.history.filter(h => h.id !== id);
  if (isSupabaseConfigured) {
    try {
      await supabase.from('browser_history').delete().eq('id', id);
    } catch (err) {
      console.warn('Supabase history delete failed:', err.message);
    }
  }
  return true;
}

export async function clearAllHistory(userId, profileId) {
  const uStore = getUserStore(userId);
  const targetProfileId = normalizeProfileId(profileId);
  if (targetProfileId) {
    uStore.history = uStore.history.filter(h => h.profile_id !== targetProfileId);
  } else {
    uStore.history = [];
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

// ================= MULTI-TENANT BOOKMARKS OPERATIONS =================

export async function getBookmarks(userId, profileId) {
  const uStore = getUserStore(userId);
  const targetProfileId = normalizeProfileId(profileId);
  if (isSupabaseConfigured) {
    try {
      let query = supabase.from('bookmarks').select('*').order('created_at', { ascending: true });
      if (targetProfileId) query = query.eq('profile_id', targetProfileId);
      const { data, error } = await query;
      if (!error && data) return data;
    } catch (err) {
      console.warn('Supabase bookmarks fetch failed:', err.message);
    }
  }

  return uStore.bookmarks.filter(b => !targetProfileId || b.profile_id === targetProfileId);
}

export async function addBookmark(userId, item) {
  const uStore = getUserStore(userId);
  const profile_id = normalizeProfileId(item.profile_id) || normalizeProfileId(uStore.activeProfileId) || DEFAULT_PROFILE_ID;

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
        uStore.bookmarks.push(data[0]);
        return data[0];
      }
      if (error) {
        console.warn('Supabase bookmark insert error:', error.message);
      }
    } catch (err) {
      console.warn('Supabase bookmark insert failed:', err.message);
    }
  }

  const newBookmark = {
    id: crypto.randomUUID(),
    profile_id,
    title: item.title || item.url,
    url: item.url,
    favicon_url: item.favicon_url || '',
    folder: item.folder || 'Bookmarks Bar',
    created_at: new Date().toISOString()
  };

  uStore.bookmarks.push(newBookmark);
  return newBookmark;
}

export async function deleteBookmark(userId, id) {
  const uStore = getUserStore(userId);
  uStore.bookmarks = uStore.bookmarks.filter(b => b.id !== id);
  if (isSupabaseConfigured) {
    try {
      await supabase.from('bookmarks').delete().eq('id', id);
    } catch (err) {
      console.warn('Supabase bookmark delete failed:', err.message);
    }
  }
  return true;
}

export async function updateBookmark(userId, id, updates) {
  const uStore = getUserStore(userId);
  const index = uStore.bookmarks.findIndex(b => b.id === id);
  if (index !== -1) {
    uStore.bookmarks[index] = { ...uStore.bookmarks[index], ...updates };
  }
  if (isSupabaseConfigured) {
    try {
      const { data, error } = await supabase.from('bookmarks').update(updates).eq('id', id).select();
      if (!error && data && data[0]) return data[0];
    } catch (err) {
      console.warn('Supabase bookmark update failed:', err.message);
    }
  }
  return uStore.bookmarks[index] || null;
}

// ================= MULTI-TENANT SETTINGS OPERATIONS =================

export async function getSettings(userId, profileId) {
  const uStore = getUserStore(userId);
  const targetProfileId = normalizeProfileId(profileId) || uStore.activeProfileId || DEFAULT_PROFILE_ID;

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

  return uStore.settings[targetProfileId] || {
    profile_id: targetProfileId,
    user_id: normalizeUserId(userId),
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

export async function updateSettings(userId, profileId, newSettings) {
  const uStore = getUserStore(userId);
  const targetProfileId = normalizeProfileId(profileId) || uStore.activeProfileId || DEFAULT_PROFILE_ID;
  const current = await getSettings(userId, targetProfileId);
  const updated = { ...current, ...newSettings, profile_id: targetProfileId, updated_at: new Date().toISOString() };
  uStore.settings[targetProfileId] = updated;

  if (isSupabaseConfigured) {
    try {
      const { data, error } = await supabase
        .from('browser_settings')
        .upsert([updated], { onConflict: 'profile_id' })
        .select();

      if (!error && data && data[0]) return data[0];
    } catch (err) {
      console.warn('Supabase settings update failed:', err.message);
    }
  }

  return updated;
}

// ================= MULTI-TENANT PROFILES OPERATIONS =================

export async function getProfiles(userId) {
  const uStore = getUserStore(userId);
  const targetUserId = normalizeUserId(userId);

  if (isSupabaseConfigured) {
    try {
      let query = supabase.from('profiles').select('*').order('created_at', { ascending: true });
      if (targetUserId === DEFAULT_USER_ID) {
        query = query.or(`user_id.is.null,user_id.eq.${DEFAULT_USER_ID}`);
      } else {
        query = query.eq('user_id', targetUserId);
      }

      const { data, error } = await query;
      if (!error && data && data.length > 0) {
        uStore.profiles = data;
        const active = data.find(p => p.is_active) || data[0];
        if (active) uStore.activeProfileId = active.id;
        return data;
      }

      // If no profile exists for this user yet in Supabase, create their primary profile
      const profId = targetUserId === DEFAULT_USER_ID ? DEFAULT_PROFILE_ID : crypto.randomUUID();
      const { data: newProf } = await supabase.from('profiles').insert([{
        id: profId,
        user_id: targetUserId === DEFAULT_USER_ID ? null : targetUserId,
        name: 'Primary Profile',
        avatar_url: '#6366f1',
        is_active: true
      }]).select();

      if (newProf && newProf[0]) {
        await supabase.from('browser_settings').upsert([{
          profile_id: newProf[0].id,
          search_engine: 'google',
          theme: 'dark'
        }], { onConflict: 'profile_id' });

        uStore.profiles = newProf;
        uStore.activeProfileId = newProf[0].id;
        return newProf;
      }
    } catch (err) {
      console.warn('Supabase profiles fetch failed:', err.message);
    }
  }

  return uStore.profiles;
}

export async function createProfile(userId, name, avatar_url = '') {
  const uStore = getUserStore(userId);
  const targetUserId = normalizeUserId(userId);
  const newId = crypto.randomUUID();

  if (isSupabaseConfigured) {
    try {
      const { data: profData, error: profErr } = await supabase
        .from('profiles')
        .insert([{
          id: newId,
          user_id: targetUserId === DEFAULT_USER_ID ? null : targetUserId,
          name,
          avatar_url: avatar_url || '#6366f1',
          is_active: false
        }])
        .select();

      if (!profErr && profData && profData[0]) {
        const createdProfile = profData[0];
        await supabase.from('browser_settings').insert([{
          profile_id: createdProfile.id,
          search_engine: 'google',
          theme: 'dark'
        }]);
        uStore.profiles.push(createdProfile);
        return createdProfile;
      }
    } catch (err) {
      console.warn('Supabase profile create failed:', err.message);
    }
  }

  const fallback = {
    id: newId,
    user_id: targetUserId,
    name,
    avatar_url: avatar_url || '#6366f1',
    is_active: false,
    created_at: new Date().toISOString()
  };
  uStore.profiles.push(fallback);
  return fallback;
}

export async function switchProfile(userId, id) {
  const uStore = getUserStore(userId);
  const targetId = normalizeProfileId(id);
  uStore.activeProfileId = targetId;
  uStore.profiles.forEach(p => {
    p.is_active = p.id === targetId;
  });
  return targetId;
}

export async function updateProfile(userId, id, updates) {
  const uStore = getUserStore(userId);
  const targetId = normalizeProfileId(id);
  const index = uStore.profiles.findIndex(p => p.id === targetId);
  if (index !== -1) {
    uStore.profiles[index] = { ...uStore.profiles[index], ...updates, updated_at: new Date().toISOString() };
  }
  if (isSupabaseConfigured) {
    try {
      const { data, error } = await supabase.from('profiles').update(updates).eq('id', targetId).select();
      if (!error && data && data[0]) return data[0];
    } catch (err) {
      console.warn('Supabase profile update failed:', err.message);
    }
  }
  return uStore.profiles[index] || null;
}

export async function deleteProfile(userId, id) {
  const uStore = getUserStore(userId);
  const targetId = normalizeProfileId(id);

  if (uStore.profiles.length <= 1) {
    throw new Error('Cannot delete the last remaining profile');
  }

  uStore.profiles = uStore.profiles.filter(p => p.id !== targetId);
  uStore.history = uStore.history.filter(h => h.profile_id !== targetId);
  uStore.bookmarks = uStore.bookmarks.filter(b => b.profile_id !== targetId);
  uStore.shortcuts = uStore.shortcuts.filter(s => s.profile_id !== targetId);
  delete uStore.settings[targetId];

  if (uStore.activeProfileId === targetId) {
    uStore.activeProfileId = uStore.profiles[0].id;
    uStore.profiles[0].is_active = true;
  }

  if (isSupabaseConfigured) {
    try {
      await supabase.from('profiles').delete().eq('id', targetId);
    } catch (err) {
      console.warn('Supabase profile delete failed:', err.message);
    }
  }

  return { success: true, message: 'Profile deleted successfully', newActiveProfileId: uStore.activeProfileId };
}

// ================= MULTI-TENANT SHORTCUTS OPERATIONS =================

export async function getShortcuts(userId, profileId) {
  const uStore = getUserStore(userId);
  const targetProfileId = normalizeProfileId(profileId);

  if (isSupabaseConfigured) {
    try {
      let query = supabase.from('shortcuts').select('*').order('created_at', { ascending: true });
      if (targetProfileId) query = query.eq('profile_id', targetProfileId);
      const { data, error } = await query;
      if (!error && data) return data;
    } catch (err) {
      console.warn('Supabase shortcuts fetch failed:', err.message);
    }
  }

  return uStore.shortcuts.filter(s => !targetProfileId || s.profile_id === targetProfileId);
}

export async function addShortcut(userId, item) {
  const uStore = getUserStore(userId);
  const profile_id = normalizeProfileId(item.profile_id) || normalizeProfileId(uStore.activeProfileId) || DEFAULT_PROFILE_ID;

  if (isSupabaseConfigured) {
    try {
      const { data, error } = await supabase.from('shortcuts').insert([{
        profile_id,
        title: item.title,
        url: item.url,
        color: item.color || '#6366f1',
        icon_letter: item.icon_letter || item.title?.charAt(0)?.toUpperCase() || 'W'
      }]).select();

      if (!error && data && data[0]) {
        uStore.shortcuts.push(data[0]);
        return data[0];
      }
      if (error) {
        console.warn('Supabase shortcut insert error:', error.message);
      }
    } catch (err) {
      console.warn('Supabase shortcut insert failed:', err.message);
    }
  }

  const newShortcut = {
    id: crypto.randomUUID(),
    profile_id,
    title: item.title,
    url: item.url,
    color: item.color || '#6366f1',
    icon_letter: item.icon_letter || item.title?.charAt(0)?.toUpperCase() || 'W',
    created_at: new Date().toISOString()
  };

  uStore.shortcuts.push(newShortcut);
  return newShortcut;
}

export async function updateShortcut(userId, id, updates) {
  const uStore = getUserStore(userId);
  const index = uStore.shortcuts.findIndex(s => s.id === id);
  if (index !== -1) {
    uStore.shortcuts[index] = { ...uStore.shortcuts[index], ...updates };
  }
  if (isSupabaseConfigured) {
    try {
      const { data, error } = await supabase.from('shortcuts').update(updates).eq('id', id).select();
      if (!error && data && data[0]) return data[0];
    } catch (err) {
      console.warn('Supabase shortcut update failed:', err.message);
    }
  }
  return uStore.shortcuts[index] || null;
}

export async function deleteShortcut(userId, id) {
  const uStore = getUserStore(userId);
  uStore.shortcuts = uStore.shortcuts.filter(s => s.id !== id);

  if (isSupabaseConfigured) {
    try {
      await supabase.from('shortcuts').delete().eq('id', id);
    } catch (err) {
      console.warn('Supabase shortcut delete failed:', err.message);
    }
  }

  return true;
}

// ================= MULTI-TENANT CO-PILOT CHATS OPERATIONS =================

function deriveChatTitleFromText(text) {
  const cleaned = String(text || '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'New Chat';
  return cleaned.length > 56 ? `${cleaned.slice(0, 53)}...` : cleaned;
}

function applyUserFilter(query, targetUserId) {
  if (targetUserId === DEFAULT_USER_ID) {
    return query.or(`user_id.is.null,user_id.eq.${DEFAULT_USER_ID}`);
  }
  return query.eq('user_id', targetUserId);
}

export async function getUserChats(userId, limit = 50) {
  const uStore = getUserStore(userId);
  const targetUserId = normalizeUserId(userId);
  const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 200);

  const enrichChat = (chat) => {
    const msgs = uStore.chatMessages[chat.id] || [];
    const lastMsg = msgs[msgs.length - 1];
    return {
      ...chat,
      message_count: chat.message_count ?? (msgs.length || undefined),
      last_message: chat.last_message ?? (lastMsg ? String(lastMsg.content || '').slice(0, 100) : '')
    };
  };

  let supabaseChats = null;
  if (isSupabaseConfigured) {
    try {
      let query = supabase
        .from('copilot_chats')
        .select('*')
        .order('updated_at', { ascending: false })
        .limit(safeLimit);
      query = applyUserFilter(query, targetUserId);

      const { data, error } = await query;
      if (!error && Array.isArray(data)) {
        supabaseChats = data;
      } else if (error) {
        console.warn('Supabase chats fetch error:', error.message);
      }
    } catch (err) {
      console.warn('Supabase chats fetch failed:', err.message);
    }
  }

  const mergedMap = new Map();
  for (const c of uStore.chats) {
    mergedMap.set(c.id, enrichChat(c));
  }
  if (supabaseChats) {
    for (const sc of supabaseChats) {
      const prev = mergedMap.get(sc.id);
      mergedMap.set(sc.id, enrichChat({ ...(prev || {}), ...sc }));
    }
  }

  return Array.from(mergedMap.values())
    .sort((a, b) => new Date(b.updated_at || b.created_at || 0).getTime() - new Date(a.updated_at || a.created_at || 0).getTime())
    .slice(0, safeLimit);
}

export async function createUserChat(userId, { id, title } = {}) {
  const uStore = getUserStore(userId);
  const targetUserId = normalizeUserId(userId);
  const chatId = isValidUuid(id) ? id : crypto.randomUUID();
  const cleanTitle = (typeof title === 'string' && title.trim()) ? title.trim().slice(0, 255) : 'New Chat';
  const now = new Date().toISOString();

  if (isSupabaseConfigured) {
    try {
      const { data, error } = await supabase
        .from('copilot_chats')
        .upsert([{
          id: chatId,
          user_id: targetUserId === DEFAULT_USER_ID ? null : targetUserId,
          title: cleanTitle,
          created_at: now,
          updated_at: now
        }], { onConflict: 'id' })
        .select();

      if (!error && data && data[0]) {
        const existingIdx = uStore.chats.findIndex(c => c.id === data[0].id);
        if (existingIdx === -1) uStore.chats.unshift(data[0]);
        else uStore.chats[existingIdx] = data[0];
        if (!uStore.chatMessages[data[0].id]) uStore.chatMessages[data[0].id] = [];
        return data[0];
      }
      if (error) console.warn('Supabase chat create error:', error.message);
    } catch (err) {
      console.warn('Supabase chat create failed:', err.message);
    }
  }

  const existing = uStore.chats.find(c => c.id === chatId);
  if (existing) return existing;

  const newChat = {
    id: chatId,
    user_id: targetUserId,
    title: cleanTitle,
    created_at: now,
    updated_at: now
  };
  uStore.chats.unshift(newChat);
  if (!uStore.chatMessages[chatId]) uStore.chatMessages[chatId] = [];
  return newChat;
}

export async function getUserChatWithMessages(userId, chatId) {
  const uStore = getUserStore(userId);
  const targetUserId = normalizeUserId(userId);
  const localChat = uStore.chats.find(c => c.id === chatId) || null;
  const localMessages = [...(uStore.chatMessages[chatId] || [])];

  if (isSupabaseConfigured && isValidUuid(chatId)) {
    try {
      let chatQuery = supabase
        .from('copilot_chats')
        .select('*')
        .eq('id', chatId);
      chatQuery = applyUserFilter(chatQuery, targetUserId);
      const { data: chatData, error: chatErr } = await chatQuery.maybeSingle();

      if (!chatErr && chatData) {
        const { data: messagesData, error: msgErr } = await supabase
          .from('copilot_messages')
          .select('*')
          .eq('chat_id', chatId)
          .order('created_at', { ascending: true });

        if (!msgErr && Array.isArray(messagesData)) {
          // Merge Supabase and in-memory messages by id so fallback writes are never hidden
          const msgMap = new Map();
          for (const m of messagesData) msgMap.set(m.id, m);
          for (const m of localMessages) {
            if (!msgMap.has(m.id)) msgMap.set(m.id, m);
          }
          const mergedMessages = Array.from(msgMap.values()).sort(
            (a, b) => new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime()
          );
          return { chat: chatData, messages: mergedMessages };
        }
        if (msgErr) console.warn('Supabase chat messages error:', msgErr.message);
        return { chat: chatData, messages: localMessages };
      }
      if (chatErr) console.warn('Supabase chat detail error:', chatErr.message);
    } catch (err) {
      console.warn('Supabase chat detail failed:', err.message);
    }
  }

  if (!localChat) return null;
  return { chat: localChat, messages: localMessages };
}

export async function updateUserChat(userId, chatId, updates = {}) {
  const uStore = getUserStore(userId);
  const targetUserId = normalizeUserId(userId);
  const now = new Date().toISOString();
  const cleanUpdates = { updated_at: now };

  if (typeof updates.title === 'string' && updates.title.trim()) {
    cleanUpdates.title = updates.title.trim().slice(0, 255);
  }

  if (isSupabaseConfigured && isValidUuid(chatId)) {
    try {
      let query = supabase
        .from('copilot_chats')
        .update(cleanUpdates)
        .eq('id', chatId);
      query = applyUserFilter(query, targetUserId);
      const { data, error } = await query.select();
      if (!error && data && data[0]) {
        const idx = uStore.chats.findIndex(c => c.id === chatId);
        if (idx !== -1) uStore.chats[idx] = data[0];
        return data[0];
      }
      if (error) console.warn('Supabase chat update error:', error.message);
    } catch (err) {
      console.warn('Supabase chat update failed:', err.message);
    }
  }

  const idx = uStore.chats.findIndex(c => c.id === chatId);
  if (idx === -1) return null;
  uStore.chats[idx] = { ...uStore.chats[idx], ...cleanUpdates };
  return uStore.chats[idx];
}

export async function deleteUserChat(userId, chatId) {
  const uStore = getUserStore(userId);
  const targetUserId = normalizeUserId(userId);

  uStore.chats = uStore.chats.filter(c => c.id !== chatId);
  delete uStore.chatMessages[chatId];

  if (isSupabaseConfigured && isValidUuid(chatId)) {
    try {
      let query = supabase
        .from('copilot_chats')
        .delete()
        .eq('id', chatId);
      query = applyUserFilter(query, targetUserId);
      await query;
    } catch (err) {
      console.warn('Supabase chat delete failed:', err.message);
    }
  }

  return true;
}

export async function appendChatMessage(userId, chatId, payload = {}) {
  const uStore = getUserStore(userId);
  const targetUserId = normalizeUserId(userId);
  const resolvedChatId = isValidUuid(chatId) ? chatId : crypto.randomUUID();
  const messageId = isValidUuid(payload.id) ? payload.id : crypto.randomUUID();
  const now = new Date().toISOString();

  // Ensure parent chat exists in memory and Supabase
  let existingChat = uStore.chats.find(c => c.id === resolvedChatId);
  if (!existingChat) {
    existingChat = await createUserChat(userId, { id: resolvedChatId, title: 'New Chat' });
  }

  let nextTitle = existingChat?.title || 'New Chat';
  if (payload.role === 'user' && (!nextTitle || nextTitle === 'New Chat')) {
    nextTitle = deriveChatTitleFromText(payload.content);
  }

  const messageRecord = {
    id: messageId,
    chat_id: resolvedChatId,
    role: payload.role,
    status: payload.status || 'done',
    content: typeof payload.content === 'string' ? payload.content : '',
    pause_reason: payload.pause_reason || null,
    steps: Array.isArray(payload.steps) ? payload.steps : [],
    scraped: payload.scraped || null,
    created_at: now
  };

  if (isSupabaseConfigured) {
    try {
      // Ensure chat row exists in Supabase and update title/updated_at
      let chatCheck = supabase.from('copilot_chats').select('id, title').eq('id', resolvedChatId);
      chatCheck = applyUserFilter(chatCheck, targetUserId);
      const { data: foundChat } = await chatCheck.maybeSingle();

      if (!foundChat) {
        const { error: upsertErr } = await supabase.from('copilot_chats').upsert([{
          id: resolvedChatId,
          user_id: targetUserId === DEFAULT_USER_ID ? null : targetUserId,
          title: nextTitle,
          created_at: now,
          updated_at: now
        }], { onConflict: 'id' });
        if (upsertErr) console.warn('Supabase chat upsert error:', upsertErr.message);
      } else {
        const resolvedTitle = (payload.role === 'user' && (!foundChat.title || foundChat.title === 'New Chat'))
          ? deriveChatTitleFromText(payload.content)
          : foundChat.title;
        nextTitle = resolvedTitle;
        const { error: updErr } = await supabase
          .from('copilot_chats')
          .update({ title: resolvedTitle, updated_at: now })
          .eq('id', resolvedChatId);
        if (updErr) console.warn('Supabase chat title update error:', updErr.message);
      }

      const { data: insertedMsg, error: msgErr } = await supabase
        .from('copilot_messages')
        .insert([messageRecord])
        .select();

      if (!msgErr && insertedMsg && insertedMsg[0]) {
        if (!uStore.chatMessages[resolvedChatId]) uStore.chatMessages[resolvedChatId] = [];
        uStore.chatMessages[resolvedChatId].push(insertedMsg[0]);
        const cIdx = uStore.chats.findIndex(c => c.id === resolvedChatId);
        if (cIdx !== -1) {
          uStore.chats[cIdx] = { ...uStore.chats[cIdx], title: nextTitle, updated_at: now };
        }
        return { message: insertedMsg[0], title: nextTitle };
      }
      if (msgErr) console.warn('Supabase message insert error:', msgErr.message);
    } catch (err) {
      console.warn('Supabase message insert failed:', err.message);
    }
  }

  if (!uStore.chatMessages[resolvedChatId]) uStore.chatMessages[resolvedChatId] = [];
  uStore.chatMessages[resolvedChatId].push(messageRecord);

  const cIdx = uStore.chats.findIndex(c => c.id === resolvedChatId);
  if (cIdx !== -1) {
    uStore.chats[cIdx] = { ...uStore.chats[cIdx], title: nextTitle, updated_at: now };
  }

  return { message: messageRecord, title: nextTitle };
}
