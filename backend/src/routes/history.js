import { Router } from 'express';
import { getHistory, addHistory, deleteHistoryItem, clearAllHistory } from '../services/store.js';
import { optionalAuth } from '../middleware/auth.js';

const router = Router();
router.use(optionalAuth);

// GET /api/history - Retrieve history list
router.get('/', async (req, res) => {
  try {
    const { profileId, q, limit } = req.query;
    const history = await getHistory(req.user?.id, profileId, q, limit ? parseInt(limit) : 100);
    res.json({ success: true, count: history.length, data: history });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/history - Log a visited page
router.post('/', async (req, res) => {
  try {
    const { url, title, favicon_url, profile_id } = req.body;
    if (!url) {
      return res.status(400).json({ success: false, message: 'URL is required' });
    }
    // Filter out internal and empty URLs
    if (url.startsWith('about:') || url.startsWith('chrome:') || url.startsWith('data:')) {
      return res.json({ success: false, message: 'Internal URL skipped' });
    }

    const entry = await addHistory(req.user?.id, { url, title, favicon_url, profile_id });
    res.status(201).json({ success: true, data: entry });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE /api/history/:id - Remove single history item
router.delete('/:id', async (req, res) => {
  try {
    await deleteHistoryItem(req.user?.id, req.params.id);
    res.json({ success: true, message: 'Item deleted' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE /api/history - Clear all browsing history
router.delete('/', async (req, res) => {
  try {
    const { profileId } = req.query;
    await clearAllHistory(req.user?.id, profileId);
    res.json({ success: true, message: 'History cleared' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

export default router;
