import express from 'express';
import User from '../models/User.js';
import Habit from '../models/Habit.js';
import { requireAdmin } from '../middleware/auth.js';
import { HttpError } from '../middleware/errors.js';
import { deleteAccountData } from '../services/accounts.js';

const router = express.Router();
router.use(requireAdmin);

router.get('/users', async (req, res) => {
  res.json(await User.find({}, 'firebaseId email display_name createdAt timezone profileHistory').sort({ createdAt: 1 }).lean());
});

// Enough to draw an activity chart. Habit names and logged values are private.
router.get('/user-habits/:uid', async (req, res) => {
  const habits = await Habit.find(
    { userId: String(req.params.uid) },
    'profileId frequency ruleHistory createdAt archivedAt completions.date completions.status'
  ).lean();
  res.json(habits);
});

// Removes the app's data. The Firebase login itself must be removed in the Firebase console.
router.delete('/user/:uid', async (req, res) => {
  if (req.params.uid === req.user.uid) throw new HttpError(400, 'You cannot delete your own admin account here');
  await deleteAccountData(req.params.uid);
  res.json({ ok: true });
});

export default router;
