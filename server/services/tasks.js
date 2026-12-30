import Habit from '../models/Habit.js';
import Task from '../models/Task.js';
import User from '../models/User.js';
import { HttpError } from '../middleware/errors.js';
import { retryOnDuplicate, timezoneOf } from './accounts.js';
import { setCheckin } from './checkins.js';
import { localDay } from '../../shared/habitLogic.js';
import { planChange } from '../../shared/dayPlan.js';

const MAX_PER_DAY = 100;

/** Ticks or unticks "plan your day" after a day's to-dos changed. */
async function followPlan(userId, day, change) {
  const user = await User.findOne({ firebaseId: userId }, 'timezone activeProfileId').lean();
  if (!user?.activeProfileId) return;
  const today = localDay(Date.now(), timezoneOf(user));
  for (const habit of await Habit.find({ userId, profileId: user.activeProfileId, archivedAt: null }).lean()) {
    const entry = planChange(habit, day, today, change);
    if (entry !== undefined) await setCheckin(userId, habit._id, { date: day, ...(entry || { completed: false }) });
  }
}
const followRemoval = async (userId, day) => followPlan(userId, day, { left: await Task.countDocuments({ userId, date: day }) });

/** Creates a to-do or replaces it. `fields` is its whole state, so sending it twice is safe. */
export async function saveTask(userId, id, fields) {
  const before = await Task.findOne({ _id: id, userId }).lean();
  const added = before?.date !== fields.date;
  if (added && await Task.countDocuments({ userId, date: fields.date }) >= MAX_PER_DAY) throw new HttpError(400, `You can have up to ${MAX_PER_DAY} to-dos in a day`);
  let task;
  try {
    task = await retryOnDuplicate(() => Task.findOneAndUpdate({ _id: id, userId }, { $set: fields }, { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true }).lean());
  } catch (err) {
    if (err.code === 11000) throw new HttpError(404, 'To-do not found'); // the id is someone else's
    throw err;
  }
  if (added) await followPlan(userId, fields.date, { added: true });
  if (added && before) await followRemoval(userId, before.date);
  return task;
}

/** Already gone is fine: retries must succeed. */
export async function deleteTask(userId, id) {
  const task = await Task.findOneAndDelete({ _id: id, userId }).lean();
  if (task) await followRemoval(userId, task.date);
}
