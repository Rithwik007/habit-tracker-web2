import Habit from '../models/Habit.js';
import User from '../models/User.js';
import { HttpError } from '../middleware/errors.js';
import { timezoneOf } from './accounts.js';
import { changeRule, endPause, localDay } from '../../shared/habitLogic.js';

const MAX_HABITS = 200;

/** `data` must already be validated. Repeating a request with the same _id is safe. */
export async function createHabit(userId, data) {
  if (data._id) {
    const existing = await Habit.findOne({ _id: data._id, userId }).lean();
    if (existing) return { habit: existing, created: false };
  }
  const user = await User.findOne({ firebaseId: userId }, 'activeProfileId').lean();
  if (!user?.activeProfileId) throw new HttpError(409, 'Your account is still being set up. Try again.');
  if (await Habit.countDocuments({ userId }) >= MAX_HABITS) throw new HttpError(400, `You can have up to ${MAX_HABITS} habits`);
  return { habit: await Habit.create({ ...data, userId, profileId: user.activeProfileId }), created: true };
}

/** `changes` must already be validated. Keeps the history that streaks depend on. */
export async function updateHabit(userId, id, { archived, ...changes }) {
  const owned = { _id: id, userId };
  const habit = await Habit.findOne(owned, 'frequency ruleHistory createdAt archivedAt pauses').lean();
  if (!habit) throw new HttpError(404, 'Habit not found');

  if (changes.frequency || archived !== undefined) {
    const tz = timezoneOf(await User.findOne({ firebaseId: userId }, 'timezone').lean());
    const today = localDay(Date.now(), tz);
    if (changes.frequency) changes.ruleHistory = changeRule(habit, changes.frequency, today, localDay(habit.createdAt || Date.now(), tz));
    if (archived === true && !habit.archivedAt) changes.archivedAt = new Date();
    if (archived === false && habit.archivedAt) Object.assign(changes, { archivedAt: null, pauses: endPause(habit, today, tz) });
  }
  return Habit.findOneAndUpdate(owned, { $set: changes }, { returnDocument: 'after', runValidators: true });
}
