import express from 'express';
import Habit from '../models/Habit.js';
import User from '../models/User.js';
import { requireOwnId } from '../middleware/auth.js';
import { HttpError } from '../middleware/errors.js';
import { setCheckin } from '../services/checkins.js';
import { timezoneOf } from '../services/accounts.js';
import { changeRule, localDay } from '../../shared/habitLogic.js';
import * as schema from '../validation.js';

const router = express.Router();
router.param('userId', requireOwnId);

const MAX_HABITS = 200;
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
  const data = schema.habitCreate.parse(req.body);
  const userId = req.user.uid;
  if (data._id) {
    const existing = await Habit.findOne({ _id: data._id, userId }).lean();
    if (existing) return res.json(existing); // a retry of a request that already worked
  }
  const user = await User.findOne({ firebaseId: userId }, 'activeProfileId').lean();
  if (!user?.activeProfileId) throw new HttpError(409, 'Your account is still being set up. Try again.');
  if (await Habit.countDocuments({ userId }) >= MAX_HABITS) throw new HttpError(400, `You can have up to ${MAX_HABITS} habits`);
  res.status(201).json(await Habit.create({ ...data, userId, profileId: user.activeProfileId }));
});

router.put('/order', async (req, res) => {
  const { ids } = schema.habitOrder.parse(req.body);
  await Habit.bulkWrite(ids.map((id, position) => ({
    updateOne: { filter: { _id: id, userId: req.user.uid }, update: { $set: { position } } }
  })));
  res.json({ ok: true });
});

router.put('/:id', async (req, res) => {
  const { archived, ...changes } = schema.habitUpdate.parse(req.body);
  const owned = { _id: req.params.id, userId: req.user.uid };
  const habit = await Habit.findOne(owned, 'frequency ruleHistory createdAt').lean();
  if (!habit) throw new HttpError(404, 'Habit not found');

  if (archived !== undefined) changes.archivedAt = archived ? new Date() : null;
  if (changes.frequency) {
    const tz = timezoneOf(await User.findOne({ firebaseId: req.user.uid }, 'timezone').lean());
    changes.ruleHistory = changeRule(habit, changes.frequency, localDay(Date.now(), tz), localDay(habit.createdAt || Date.now(), tz));
  }
  res.json(await Habit.findOneAndUpdate(owned, { $set: changes }, { returnDocument: 'after', runValidators: true }));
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
