import AiSettings from '../models/AiSettings.js';
import AiReview from '../models/AiReview.js';
import User from '../models/User.js';
import { aiAvailable } from '../ai/crypto.js';
import { withAi } from '../ai/account.js';
import { loadHabits, weekFacts } from '../ai/facts.js';
import { reviewWeek } from '../ai/features.js';
import { timezoneOf } from '../services/accounts.js';
import { devicesOf, notifyUser } from './push.js';
import { dayOfWeek, localClock } from '../../shared/habitLogic.js';

const SUNDAY_EVENING = 18 * 60;

/** Writes today's review unless there is one already. Null when the week was empty. */
export async function createReview(userId, now = Date.now()) {
  const data = await loadHabits(userId, now);
  const day = data.ctx.today;
  const existing = await AiReview.findOne({ userId, day }).lean();
  if (existing) return existing;
  if (!weekFacts(data)) return null; // nothing to say: do not spend the user's money
  const review = await withAi(userId, day, (ai) => reviewWeek(ai, data));
  return AiReview.findOneAndUpdate({ userId, day }, { $setOnInsert: review }, { upsert: true, returnDocument: 'after' }).lean();
}

let running = false;

/** Sunday evening in each user's own timezone. Each week is claimed first, so it is paid for at most once. */
export async function runWeeklyReviews({ now = new Date(), send } = {}) {
  if (running || !aiAvailable()) return 0;
  running = true;
  let written = 0;
  try {
    const settings = await AiSettings.find({ weeklyReview: true, problem: '' }, 'userId lastWeeklyDay').lean();
    const users = new Map((await User.find({ firebaseId: { $in: settings.map(s => s.userId) } }, 'firebaseId timezone pushSubscriptions pushSubscription').lean()).map(u => [u.firebaseId, u]));
    for (const { userId, lastWeeklyDay } of settings) {
      const user = users.get(userId);
      if (!user) continue;
      const { day, minutes } = localClock(now, timezoneOf(user));
      if (dayOfWeek(day) !== 0 || minutes < SUNDAY_EVENING || lastWeeklyDay === day) continue;
      const claim = await AiSettings.updateOne({ userId, lastWeeklyDay }, { $set: { lastWeeklyDay: day } });
      if (!claim.modifiedCount) continue;
      try {
        const review = await createReview(userId, now);
        if (!review) continue;
        written++;
        if (devicesOf(user).length) await notifyUser(user, { title: 'Your week in review', body: review.headline, tag: 'weekly-review', data: { url: '/coach' } }, send);
      } catch (err) {
        console.warn('[weekly review] skipped:', err.code || err.name);
      }
    }
  } finally {
    running = false;
  }
  return written;
}
