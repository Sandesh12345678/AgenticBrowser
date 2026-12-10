const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:5000/api';

class ApiService {
  setToken(token) {
    if (token) {
      localStorage.setItem('ai_browser_token', token);
    } else {
      localStorage.removeItem('ai_browser_token');
    }
  }

  getToken() {
    return localStorage.getItem('ai_browser_token');
  }

  async request(endpoint, options = {}) {
    const url = `${API_BASE_URL}${endpoint}`;
    const token = this.getToken();
    
    const headers = {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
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

  // ================= AUTHENTICATION APIs =================
  async sendOtp(email, purpose = 'login') {
    return this.request('/auth/send-otp', {
      method: 'POST',
      body: JSON.stringify({ email, purpose })
    });
  }

  async verifyOtp(email, otp_code, purpose = 'login', password = '') {
    const data = await this.request('/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ email, otp_code, purpose, password })
    });
    if (data.token) {
      this.setToken(data.token);
    }
    return data;
  }

  async login(email, password) {
    const data = await this.request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });
    if (data.token) {
      this.setToken(data.token);
    }
    return data;
  }

  async signup(email, password, name = '') {
    const data = await this.request('/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ email, password, name })
    });
    if (data.token) {
      this.setToken(data.token);
    }
    return data;
  }

  async forgotPasswordRequest(email) {
    return this.request('/auth/forgot-password/request', {
      method: 'POST',
      body: JSON.stringify({ email })
    });
  }

  async forgotPasswordReset(email, otp_code, new_password) {
    return this.request('/auth/forgot-password/reset', {
      method: 'POST',
      body: JSON.stringify({ email, otp_code, new_password })
    });
  }

  async getCurrentUser() {
    return this.request('/auth/me');
  }

  logout() {
    this.setToken(null);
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

  async checkHealth() {
    return this.request('/health');
  }

  async getAgentStatus() {
    return this.request('/agent/status');
  }

  async askAgent(payload, signal) {
    const body = typeof payload === 'string'
      ? { prompt: payload, pageContext: signal }
      : payload;
    return this.request('/agent/respond', {
      method: 'POST',
      body: JSON.stringify(body),
      ...(signal && typeof payload !== 'string' ? { signal } : {})
    });
  }

  // Co-Pilot Persistent Chats
  async getChats(limit = 50) {
    return this.request(`/chats?limit=${encodeURIComponent(limit)}`);
  }

  async createChat(payload = {}) {
    return this.request('/chats', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  }

  async getChat(chatId) {
    return this.request(`/chats/${encodeURIComponent(chatId)}`);
  }

  async updateChat(chatId, data) {
    return this.request(`/chats/${encodeURIComponent(chatId)}`, {
      method: 'PATCH',
      body: JSON.stringify(data)
    });
  }

  async deleteChat(chatId) {
    return this.request(`/chats/${encodeURIComponent(chatId)}`, {
      method: 'DELETE'
    });
  }

  async appendChatMessage(chatId, message) {
    return this.request(`/chats/${encodeURIComponent(chatId)}/messages`, {
      method: 'POST',
      body: JSON.stringify(message)
    });
  }
}

export const api = new ApiService();
