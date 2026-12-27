import express from 'express';
import HabitProfile from '../models/HabitProfile.js';
import Habit from '../models/Habit.js';
import User from '../models/User.js';
import { HttpError } from '../middleware/errors.js';
import { switchProfile, timezoneOf } from '../services/accounts.js';
import { localDay } from '../../shared/habitLogic.js';
import * as schema from '../validation.js';

const router = express.Router();

async function ownProfile(req) {
  const profile = await HabitProfile.findOne({ _id: req.params.id, userId: req.user.uid });
  if (!profile) throw new HttpError(404, 'Profile not found');
  return profile;
}
function checkRange({ startDate, endDate }) {
  if (startDate && endDate && startDate > endDate) throw new HttpError(400, 'End date must be after start date');
}

router.get('/', async (req, res) => {
  res.json(await HabitProfile.find({ userId: req.user.uid }).sort({ createdAt: 1 }).lean());
});

router.post('/', async (req, res) => {
  const data = schema.profileCreate.parse(req.body);
  checkRange(data);
  if (data._id) {
    const existing = await HabitProfile.findOne({ _id: data._id, userId: req.user.uid }).lean();
    if (existing) return res.json(existing);
  }
  if (await HabitProfile.countDocuments({ userId: req.user.uid }) >= 50) throw new HttpError(400, 'You can have up to 50 profiles');
  res.status(201).json(await HabitProfile.create({ ...data, userId: req.user.uid, isDefault: false }));
});

router.patch('/:id', async (req, res) => {
  const profile = await ownProfile(req);
  profile.set(schema.profileUpdate.parse(req.body));
  checkRange(profile);
  res.json(await profile.save());
});

router.delete('/:id', async (req, res) => {
  const profile = await ownProfile(req);
  if (profile.isDefault) throw new HttpError(400, 'The default profile cannot be deleted');
  const user = await User.findOne({ firebaseId: req.user.uid }, 'activeProfileId').lean();
  if (String(user?.activeProfileId) === String(profile._id)) throw new HttpError(400, 'Switch to another profile first');
  await Habit.deleteMany({ userId: req.user.uid, profileId: profile._id });
  await User.updateOne({ firebaseId: req.user.uid }, { $pull: { profileHistory: { profileId: profile._id } } });
  await profile.deleteOne();
  res.json({ ok: true });
});

router.post('/:id/activate', async (req, res) => {
  const profile = await ownProfile(req);
  const user = await User.findOne({ firebaseId: req.user.uid }, 'timezone').lean();
  const { activeProfileId, profileHistory } = await switchProfile(req.user.uid, profile._id, localDay(Date.now(), timezoneOf(user)));
  res.json({ activeProfileId, profileHistory });
});

router.post('/:id/seed-habits', async (req, res) => {
  const { habits } = schema.seedHabits.parse(req.body);
  const profile = await ownProfile(req);
  const now = Date.now();
  const created = await Habit.insertMany(habits.map((h, i) => ({ ...h, position: now + i, userId: req.user.uid, profileId: profile._id })));
  res.status(201).json({ created: created.length });
});

export default router;
