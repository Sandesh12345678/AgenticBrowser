import { Router } from 'express';
import { getShortcuts, addShortcut, updateShortcut, deleteShortcut } from '../services/store.js';
import { optionalAuth } from '../middleware/auth.js';

const router = Router();
router.use(optionalAuth);

// GET /api/shortcuts?profileId=...
router.get('/', async (req, res) => {
  try {
    const { profileId } = req.query;
    const shortcuts = await getShortcuts(req.user?.id, profileId);
    res.json({ success: true, count: shortcuts.length, data: shortcuts });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/shortcuts
router.post('/', async (req, res) => {
  try {
    const { title, url, color, icon_letter, profile_id } = req.body;
    if (!url || !title) {
      return res.status(400).json({ success: false, message: 'Title and URL are required' });
    }
    const shortcut = await addShortcut(req.user?.id, { title, url, color, icon_letter, profile_id });
    res.status(201).json({ success: true, data: shortcut });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT /api/shortcuts/:id
router.put('/:id', async (req, res) => {
  try {
    const updated = await updateShortcut(req.user?.id, req.params.id, req.body);
    if (!updated) return res.status(404).json({ success: false, message: 'Shortcut not found' });
    res.json({ success: true, data: updated });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE /api/shortcuts/:id
router.delete('/:id', async (req, res) => {
  try {
    await deleteShortcut(req.user?.id, req.params.id);
    res.json({ success: true, message: 'Shortcut removed' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

export default router;
