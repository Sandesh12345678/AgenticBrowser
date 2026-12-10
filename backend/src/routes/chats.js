import { Router } from 'express';
import { optionalAuth } from '../middleware/auth.js';
import {
  getUserChats,
  createUserChat,
  getUserChatWithMessages,
  updateUserChat,
  deleteUserChat,
  appendChatMessage
} from '../services/store.js';

const router = Router();

// Scope chats to authenticated user when signed in, or default local user otherwise.
router.use(optionalAuth);

// GET /api/chats - List all saved Co-Pilot chat threads
router.get('/', async (req, res) => {
  try {
    const limit = req.query.limit ? parseInt(req.query.limit, 10) : 50;
    const chats = await getUserChats(req.user?.id, limit);
    res.json({ success: true, data: chats });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
});

// POST /api/chats - Create a new Co-Pilot chat thread
router.post('/', async (req, res) => {
  try {
    const { id, title } = req.body || {};
    const chat = await createUserChat(req.user?.id, { id, title });
    res.status(201).json({ success: true, data: chat });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
});

// GET /api/chats/:id - Load a specific chat thread and all of its messages
router.get('/:id', async (req, res) => {
  try {
    const result = await getUserChatWithMessages(req.user?.id, req.params.id);
    if (!result) {
      return res.status(404).json({ success: false, message: 'Chat not found.' });
    }
    res.json({ success: true, data: result });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
});

// PATCH /api/chats/:id - Rename or update chat metadata
router.patch('/:id', async (req, res) => {
  try {
    const updated = await updateUserChat(req.user?.id, req.params.id, req.body || {});
    if (!updated) {
      return res.status(404).json({ success: false, message: 'Chat not found.' });
    }
    res.json({ success: true, data: updated });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
});

// DELETE /api/chats/:id - Delete a chat thread and its messages
router.delete('/:id', async (req, res) => {
  try {
    await deleteUserChat(req.user?.id, req.params.id);
    res.json({ success: true, message: 'Chat deleted.' });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
});

// POST /api/chats/:id/messages - Append a user or assistant message to a chat thread
router.post('/:id/messages', async (req, res) => {
  try {
    const { role, status, content, pause_reason, steps, scraped, id } = req.body || {};
    if (!['user', 'assistant'].includes(role)) {
      return res.status(400).json({ success: false, message: 'Message role must be "user" or "assistant".' });
    }
    const result = await appendChatMessage(req.user?.id, req.params.id, {
      id,
      role,
      status,
      content: typeof content === 'string' ? content : '',
      pause_reason,
      steps,
      scraped
    });
    res.status(201).json({ success: true, data: result.message, chatTitle: result.title });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
});

export default router;
