import { Router } from 'express';
import { getBookmarks, addBookmark, updateBookmark, deleteBookmark } from '../services/store.js';
import { optionalAuth } from '../middleware/auth.js';

const router = Router();
router.use(optionalAuth);

// GET /api/bookmarks
router.get('/', async (req, res) => {
  try {
    const { profileId } = req.query;
    const bookmarks = await getBookmarks(req.user?.id, profileId);
    res.json({ success: true, count: bookmarks.length, data: bookmarks });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/bookmarks
router.post('/', async (req, res) => {
  try {
    const { title, url, favicon_url, folder, profile_id } = req.body;
    if (!url || !title) {
      return res.status(400).json({ success: false, message: 'Title and URL are required' });
    }
    const bookmark = await addBookmark(req.user?.id, { title, url, favicon_url, folder, profile_id });
    res.status(201).json({ success: true, data: bookmark });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT /api/bookmarks/:id
router.put('/:id', async (req, res) => {
  try {
    const updated = await updateBookmark(req.user?.id, req.params.id, req.body);
    if (!updated) return res.status(404).json({ success: false, message: 'Bookmark not found' });
    res.json({ success: true, data: updated });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE /api/bookmarks/:id
router.delete('/:id', async (req, res) => {
  try {
    await deleteBookmark(req.user?.id, req.params.id);
    res.json({ success: true, message: 'Bookmark removed' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

export default router;

