import { Router } from 'express';
import { getSettings, updateSettings } from '../services/store.js';

const router = Router();

// GET /api/settings?profileId=...
router.get('/', async (req, res) => {
  try {
    const profileId = req.query.profileId || 'default-profile-1';
    const settings = await getSettings(profileId);
    res.json({ success: true, data: settings });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT /api/settings
router.put('/', async (req, res) => {
  try {
    const { profileId, ...newSettings } = req.body;
    const targetId = profileId || 'default-profile-1';
    const updated = await updateSettings(targetId, newSettings);
    res.json({ success: true, data: updated });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

export default router;
