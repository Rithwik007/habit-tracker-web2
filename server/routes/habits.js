import express from 'express';
import Habit from '../models/Habit.js';
import User from '../models/User.js';
import { requireOwnId } from '../middleware/auth.js';
import { setCheckin } from '../services/checkins.js';
import { createHabit, updateHabit } from '../services/habits.js';
import * as schema from '../validation.js';

const router = express.Router();
router.param('userId', requireOwnId);

const ORDER = { position: 1, createdAt: 1 };

// Every habit in every profile, archived ones included (for history and stats)
router.get('/all/:userId', async (req, res) => {
  res.json(await Habit.find({ userId: req.user.uid }).sort(ORDER).lean());
});

// The active profile's current habits
router.get('/:userId', async (req, res) => {
  const user = await User.findOne({ firebaseId: req.user.uid }, 'activeProfileId').lean();
  if (!user?.activeProfileId) return res.json([]);
  res.json(await Habit.find({ userId: req.user.uid, profileId: user.activeProfileId, archivedAt: null }).sort(ORDER).lean());
});

router.post('/', async (req, res) => {
  const { habit, created } = await createHabit(req.user.uid, schema.habitCreate.parse(req.body));
  res.status(created ? 201 : 200).json(habit);
});

router.put('/order', async (req, res) => {
  const { ids } = schema.habitOrder.parse(req.body);
  await Habit.bulkWrite(ids.map((id, position) => ({
    updateOne: { filter: { _id: id, userId: req.user.uid }, update: { $set: { position } } }
  })));
  res.json({ ok: true });
});

router.put('/:id', async (req, res) => {
  res.json(await updateHabit(req.user.uid, req.params.id, schema.habitUpdate.parse(req.body)));
});

router.delete('/:id', async (req, res) => {
  await Habit.deleteOne({ _id: req.params.id, userId: req.user.uid }); // already gone is fine: retries must succeed
  res.json({ ok: true });
});

router.post('/:id/toggle', async (req, res) => {
  const checkin = await setCheckin(req.user.uid, req.params.id, schema.checkin.parse(req.body));
  res.json({ ok: true, checkin });
});

export default router;
