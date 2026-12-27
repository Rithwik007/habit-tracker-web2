import cron from 'node-cron';
import User from '../models/User.js';
import Habit from '../models/Habit.js';
import HabitProfile from '../models/HabitProfile.js';
import { switchProfile, timezoneOf } from '../services/accounts.js';
import { devicesOf, notifyUser } from './push.js';
import { addDays, indexCheckins, isDue, localClock, localDay } from '../../shared/habitLogic.js';

/**
 * Runs every minute, and on demand from /api/cron-notify.
 *
 * Each step starts from an index on what could be due, never from "all users".
 * Before sending, a reminder is claimed with a conditional update, so two
 * overlapping runs (or two servers) cannot both send it. If delivery fails the
 * claim is released and the next run tries again.
 */
const PUSH_FIELDS = 'firebaseId timezone activeProfileId pushSubscriptions pushSubscription';
const SWITCH_CATCH_UP_DAYS = 3; // still switch if the server was down on the start day
const CONCURRENCY = 10;

const toMinutes = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};
const minutesSince = (then, now) => (then ? (now - new Date(then)) / 60_000 : Infinity);

async function forEachLimit(items, fn) {
  const queue = [...items];
  await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
    while (queue.length) {
      try {
        await fn(queue.shift());
      } catch (err) {
        console.error('[job] Item failed:', err); // one bad record must not stop the rest
      }
    }
  }));
}

async function usersById(ids) {
  const users = await User.find({ firebaseId: { $in: [...new Set(ids)] } }, PUSH_FIELDS).lean();
  return new Map(users.filter(u => devicesOf(u).length).map(u => [u.firebaseId, u]));
}

/** claim -> send -> release on failure. `previous` is what the claim overwrote. */
async function deliver({ Model, id, expect, claim, previous, user, message, send, tally }) {
  const { modifiedCount } = await Model.updateOne({ _id: id, ...expect }, { $set: claim });
  if (modifiedCount === 0) return; // another run got there first
  if (await notifyUser(user, message, send)) {
    tally.sent++;
  } else {
    tally.failed++;
    await Model.updateOne({ _id: id, ...claim }, { $set: previous });
  }
}

async function switchProfiles(now) {
  const utcDay = localDay(now, 'UTC');
  const starting = await HabitProfile.find({ startDate: { $gte: addDays(utcDay, -SWITCH_CATCH_UP_DAYS), $lte: addDays(utcDay, 1) } }).lean();
  await forEachLimit(starting, async (profile) => {
    const user = await User.findOne({ firebaseId: profile.userId }, 'timezone activeProfileId profileHistory').lean();
    if (!user) return;
    const today = localDay(now, timezoneOf(user));
    const inRange = profile.startDate <= today && (!profile.endDate || today <= profile.endDate);
    // If it was already activated, the user has since chosen something else: respect that
    const alreadyRan = (user.profileHistory || []).some(h => String(h.profileId) === String(profile._id) && h.activatedAt >= profile.startDate);
    if (inRange && !alreadyRan) await switchProfile(profile.userId, profile._id, today);
  });

  const ended = await HabitProfile.find({ endDate: { $ne: null, $lte: utcDay }, autoRevertToDefault: true, isDefault: false }, 'endDate').lean();
  const endDates = new Map(ended.map(p => [String(p._id), p.endDate]));
  const stale = ended.length ? await User.find({ activeProfileId: { $in: ended.map(p => p._id) } }, 'firebaseId timezone activeProfileId').lean() : [];
  await forEachLimit(stale, async (user) => {
    const today = localDay(now, timezoneOf(user));
    if (endDates.get(String(user.activeProfileId)) >= today) return;
    const fallback = await HabitProfile.findOne({ userId: user.firebaseId, isDefault: true }, '_id').lean();
    if (fallback) await switchProfile(user.firebaseId, fallback._id, today);
  });
}

/** Is a first reminder or a follow-up due now? */
function remind({ Model, doc, at, every, day, minutes, now, user, title, body, send, tally }) {
  if (minutes < toMinutes(at)) return undefined;
  const { lastReminderSentAt = '', lastNaggedAt = null } = doc;
  const first = lastReminderSentAt !== day;
  if (!first && !(every > 0 && minutesSince(lastNaggedAt, now) >= every)) return undefined;
  return deliver({
    Model, id: doc._id, user, send, tally,
    expect: first ? { lastReminderSentAt: { $ne: day } } : { lastNaggedAt },
    claim: first ? { lastReminderSentAt: day, lastNaggedAt: now } : { lastNaggedAt: now },
    previous: { lastReminderSentAt, lastNaggedAt },
    message: { title, body, tag: `${Model.modelName}-${doc._id}`, data: { url: '/' } }
  });
}

async function remindHabits(now, send, tally) {
  // Only the last week of check-ins is needed to know whether a habit is due
  const since = addDays(localDay(now, 'UTC'), -8);
  const habits = await Habit.aggregate([
    { $match: { reminderEnabled: true, archivedAt: null } },
    {
      $project: {
        userId: 1, profileId: 1, name: 1, frequency: 1, ruleHistory: 1, createdAt: 1,
        reminderTime: 1, reminderMessage: 1, naggingInterval: 1, lastReminderSentAt: 1, lastNaggedAt: 1,
        completions: { $filter: { input: { $ifNull: ['$completions', []] }, cond: { $gte: ['$$this.date', since] } } }
      }
    }
  ]);
  const users = await usersById(habits.map(h => h.userId));
  await forEachLimit(habits, async (habit) => {
    const user = users.get(habit.userId);
    if (!user || !habit.reminderTime || String(habit.profileId) !== String(user.activeProfileId)) return;
    const tz = timezoneOf(user);
    const { day, minutes } = localClock(now, tz);
    const byDay = indexCheckins(habit);
    const today = byDay.get(day);
    if ((today && today.status !== 'partial') || !isDue(habit, day, tz, byDay)) return;
    await remind({
      Model: Habit, doc: habit, at: habit.reminderTime, every: habit.naggingInterval, day, minutes, now, user, send, tally,
      title: habit.name, body: habit.reminderMessage || (today ? 'You have started. Finish it off?' : 'Ready when you are.')
    });
  });
}

let running = false;

export async function runNotifications({ now = new Date(), send } = {}) {
  if (running) return { skipped: 'already running' };
  running = true;
  const tally = { sent: 0, failed: 0 };
  try {
    for (const step of [switchProfiles, remindHabits]) {
      try {
        await step(now, send, tally);
      } catch (err) {
        console.error(`[job] ${step.name} failed:`, err);
      }
    }
    return tally;
  } finally {
    running = false;
  }
}

export const startScheduler = () => cron.schedule('* * * * *', () => runNotifications());
