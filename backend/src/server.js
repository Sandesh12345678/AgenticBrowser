import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

import historyRoutes from './routes/history.js';
import bookmarksRoutes from './routes/bookmarks.js';
import settingsRoutes from './routes/settings.js';
import profilesRoutes from './routes/profiles.js';
import shortcutsRoutes from './routes/shortcuts.js';
import authRoutes from './routes/auth.js';
import agentRoutes from './routes/agent.js';
import chatsRoutes from './routes/chats.js';
import { isSupabaseConfigured } from './config/supabase.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load env
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors({ origin: '*' }));
app.use(express.json());
app.use(morgan('dev'));

// Security headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  next();
});

// Route Handlers
app.use('/api/auth', authRoutes);
app.use('/api/history', historyRoutes);
app.use('/api/bookmarks', bookmarksRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/profiles', profilesRoutes);
app.use('/api/shortcuts', shortcutsRoutes);
app.use('/api/agent', agentRoutes);
app.use('/api/chats', chatsRoutes);

// Health & System Info
app.get('/api/health', (req, res) => {
  res.json({
    status: 'online',
    version: '1.0.0',
    supabaseConnected: isSupabaseConfigured,
    timestamp: new Date().toISOString()
  });
});

// Root check
app.get('/', (req, res) => {
  res.send('AI-Browser PERN Express Backend is Running.');
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('Server Error:', err);
  res.status(500).json({ success: false, message: err.message || 'Internal Server Error' });
});

app.listen(PORT, '127.0.0.1', () => {
  console.log(`🚀 AI-Browser Backend Server listening on http://127.0.0.1:${PORT}`);
  console.log(`📡 Supabase PostgreSQL Mode: ${isSupabaseConfigured ? 'Connected' : 'Offline In-Memory Resilient Store'}`);
});
