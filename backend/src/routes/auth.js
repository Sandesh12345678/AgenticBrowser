import { Router } from 'express';
import { supabase, isSupabaseConfigured } from '../config/supabase.js';

const router = Router();

// Sign up with Supabase Auth
router.post('/signup', async (req, res) => {
  const { email, password, name } = req.body;
  if (!email || !password) {
    return res.status(400).json({ success: false, message: 'Email and password required' });
  }

  if (isSupabaseConfigured) {
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { full_name: name || 'Browser User' }
        }
      });
      if (error) throw error;
      return res.json({ success: true, user: data.user, session: data.session });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message });
    }
  }

  // Local mock auth for dev when offline/no credentials yet
  return res.json({
    success: true,
    user: { id: 'mock-user-1', email, user_metadata: { full_name: name || 'Browser User' } },
    session: { access_token: 'mock-token-' + Date.now() },
    isLocalMock: true
  });
});

// Sign in with Supabase Auth
router.post('/signin', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ success: false, message: 'Email and password required' });
  }

  if (isSupabaseConfigured) {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password
      });
      if (error) throw error;
      return res.json({ success: true, user: data.user, session: data.session });
    } catch (err) {
      return res.status(400).json({ success: false, message: err.message });
    }
  }

  // Local mock auth
  return res.json({
    success: true,
    user: { id: 'mock-user-1', email, user_metadata: { full_name: 'Browser User' } },
    session: { access_token: 'mock-token-' + Date.now() },
    isLocalMock: true
  });
});

// Sign out
router.post('/signout', async (req, res) => {
  if (isSupabaseConfigured) {
    try {
      await supabase.auth.signOut();
    } catch (err) {
      console.warn('Signout warning:', err.message);
    }
  }
  return res.json({ success: true, message: 'Signed out successfully' });
});

// Current User verification
router.get('/me', async (req, res) => {
  const authHeader = req.headers.authorization;
  if (!authHeader) {
    return res.json({ authenticated: false, user: null });
  }

  const token = authHeader.replace('Bearer ', '');
  if (isSupabaseConfigured) {
    try {
      const { data: { user }, error } = await supabase.auth.getUser(token);
      if (error || !user) return res.json({ authenticated: false, user: null });
      return res.json({ authenticated: true, user });
    } catch (err) {
      return res.json({ authenticated: false, user: null });
    }
  }

  return res.json({
    authenticated: true,
    user: { id: 'mock-user-1', email: 'user@browser.local', user_metadata: { full_name: 'Default User' } },
    isLocalMock: true
  });
});

export default router;
