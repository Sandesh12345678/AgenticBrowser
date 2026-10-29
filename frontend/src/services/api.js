const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

class ApiService {
  async request(endpoint, options = {}) {
    const url = `${API_BASE_URL}${endpoint}`;
    const token = localStorage.getItem('nexus_auth_token');
    
    const headers = {
      'Content-Type': 'application/json',
      ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
      ...options.headers,
    };

    try {
      const response = await fetch(url, { ...options, headers });
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || `HTTP error! status: ${response.status}`);
      }
      return await response.json();
    } catch (err) {
      console.warn(`[API] Failed request to ${endpoint}:`, err.message);
      throw err;
    }
  }

  // History
  async getHistory(profileId, query = '', limit = 100) {
    const params = new URLSearchParams();
    if (profileId) params.append('profileId', profileId);
    if (query) params.append('q', query);
    if (limit) params.append('limit', limit);
    return this.request(`/history?${params.toString()}`);
  }

  async addHistory(data) {
    return this.request('/history', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  async deleteHistory(id) {
    return this.request(`/history/${id}`, { method: 'DELETE' });
  }

  async clearHistory(profileId) {
    const params = profileId ? `?profileId=${profileId}` : '';
    return this.request(`/history${params}`, { method: 'DELETE' });
  }

  // Bookmarks
  async getBookmarks(profileId) {
    const params = profileId ? `?profileId=${profileId}` : '';
    return this.request(`/bookmarks${params}`);
  }

  async addBookmark(data) {
    return this.request('/bookmarks', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  async updateBookmark(id, data) {
    return this.request(`/bookmarks/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    });
  }

  async deleteBookmark(id) {
    return this.request(`/bookmarks/${id}`, { method: 'DELETE' });
  }

  // Shortcuts
  async getShortcuts(profileId) {
    const params = profileId ? `?profileId=${profileId}` : '';
    return this.request(`/shortcuts${params}`);
  }

  async addShortcut(data) {
    return this.request('/shortcuts', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  async updateShortcut(id, data) {
    return this.request(`/shortcuts/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    });
  }

  async deleteShortcut(id) {
    return this.request(`/shortcuts/${id}`, { method: 'DELETE' });
  }

  // Settings
  async getSettings(profileId) {
    const params = profileId ? `?profileId=${profileId}` : '';
    return this.request(`/settings${params}`);
  }

  async updateSettings(profileId, settings) {
    return this.request('/settings', {
      method: 'PUT',
      body: JSON.stringify({ profileId, ...settings })
    });
  }

  // Profiles
  async getProfiles() {
    return this.request('/profiles');
  }

  async createProfile(name, avatar_url = '') {
    return this.request('/profiles', {
      method: 'POST',
      body: JSON.stringify({ name, avatar_url })
    });
  }

  async updateProfile(id, data) {
    return this.request(`/profiles/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    });
  }

  async deleteProfile(id) {
    return this.request(`/profiles/${id}`, {
      method: 'DELETE'
    });
  }

  async switchProfile(id) {
    return this.request('/profiles/switch', {
      method: 'POST',
      body: JSON.stringify({ id })
    });
  }

  // Auth
  async signUp(email, password, name) {
    return this.request('/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ email, password, name })
    });
  }

  async signIn(email, password) {
    return this.request('/auth/signin', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });
  }

  async signOut() {
    return this.request('/auth/signout', { method: 'POST' });
  }

  async getCurrentUser() {
    return this.request('/auth/me');
  }

  async checkHealth() {
    return this.request('/health');
  }
}

export const api = new ApiService();
