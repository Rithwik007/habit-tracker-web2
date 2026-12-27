import Habit from '../models/Habit.js';
import { HttpError } from '../middleware/errors.js';
import { statusForValue } from '../../shared/habitLogic.js';

/**
 * Sets one day's check-in to an absolute state. Sending the same request twice
 * gives the same result, so retries and offline replays are safe.
 *
 * The write is a single atomic update that replaces whatever that day held.
 * Concurrent requests can neither create duplicates nor lose other days.
 */
export async function setCheckin(userId, habitId, { date, completed, status, value }) {
  const habit = await Habit.findOne({ _id: habitId, userId }, 'tracksValue valueTarget').lean();
  if (!habit) throw new HttpError(404, 'Habit not found');

  let entry = null; // null clears the day
  if (completed !== false) {
    if (status === 'skipped') {
      entry = { date, value: null, status: 'skipped' };
    } else {
      if (habit.tracksValue && (value === null || value === undefined)) throw new HttpError(400, 'Enter a number for this habit');
      const amount = value ?? 1;
      entry = { date, value: amount, status: statusForValue(habit, amount) };
    }
  }

  const otherDays = { $filter: { input: { $ifNull: ['$completions', []] }, cond: { $ne: ['$$this.date', date] } } };
  await Habit.updateOne(
    { _id: habit._id, userId },
    [{ $set: { completions: entry ? { $concatArrays: [otherDays, [{ $literal: entry }]] } : otherDays } }],
    { updatePipeline: true }
  );
  return entry;
}
