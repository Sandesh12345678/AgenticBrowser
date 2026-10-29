import { Router } from 'express';
import { getProfiles, createProfile, updateProfile, deleteProfile, switchProfile } from '../services/store.js';

const router = Router();

// GET /api/profiles
router.get('/', async (req, res) => {
  try {
    const profiles = await getProfiles();
    res.json({ success: true, count: profiles.length, data: profiles });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/profiles
router.post('/', async (req, res) => {
  try {
    const { name, avatar_url } = req.body;
    if (!name) {
      return res.status(400).json({ success: false, message: 'Profile name is required' });
    }
    const profile = await createProfile(name, avatar_url);
    res.status(201).json({ success: true, data: profile });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT /api/profiles/:id
router.put('/:id', async (req, res) => {
  try {
    const updated = await updateProfile(req.params.id, req.body);
    if (!updated) return res.status(404).json({ success: false, message: 'Profile not found' });
    res.json({ success: true, data: updated });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE /api/profiles/:id
router.delete('/:id', async (req, res) => {
  try {
    const result = await deleteProfile(req.params.id);
    res.json(result);
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// POST /api/profiles/switch
router.post('/switch', async (req, res) => {
  try {
    const { id } = req.body;
    if (!id) return res.status(400).json({ success: false, message: 'Profile ID required' });
    await switchProfile(id);
    res.json({ success: true, activeProfileId: id });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

export default router;

