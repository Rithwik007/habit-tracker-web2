import Habit from '../models/Habit.js';
import User from '../models/User.js';
import { HttpError } from '../middleware/errors.js';
import { timezoneOf } from '../services/accounts.js';
import { addDays, calculateStreak, describeRule, indexCheckins, isDue, localDay } from '../../shared/habitLogic.js';
import { countRange, findPatterns, strugglingHabits } from '../../shared/insights.js';

/** Loads the active profile's habits and gives each a short name (h1, h2...) for the model to use. */
export async function loadHabits(userId, now = Date.now()) {
  const user = await User.findOne({ firebaseId: userId }, 'timezone activeProfileId profileHistory').lean();
  if (!user?.activeProfileId) throw new HttpError(409, 'Your account is still being set up. Try again.');
  const tz = timezoneOf(user);
  const ctx = { today: localDay(now, tz), tz, profileHistory: user.profileHistory || [] };
  const all = await Habit.find({ userId, profileId: user.activeProfileId }).sort({ position: 1, createdAt: 1 }).lean();
  const byRef = new Map(all.map((h, i) => [`h${i + 1}`, h]));
  const refOf = new Map(all.map((h, i) => [String(h._id), `h${i + 1}`]));
  return { ctx, active: all.filter(h => !h.archivedAt), paused: all.filter(h => h.archivedAt), byRef, refOf };
}

/** A compact picture of the habits. Every number is computed here, never by the model. */
export function snapshot({ ctx, active, paused, refOf }) {
  const from = addDays(ctx.today, -28);
  const yesterday = addDays(ctx.today, -1);
  return {
    today: ctx.today,
    weekday: new Date(`${ctx.today}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' }),
    habits: active.map(h => {
      const byDay = indexCheckins(h);
      const c = byDay.get(ctx.today);
      const { done, expected } = countRange(h, ctx, from, yesterday);
      const { current, unit } = calculateStreak(h, ctx);
      return {
        ref: refOf.get(String(h._id)),
        name: h.name,
        schedule: describeRule(h.frequency),
        ...(h.tracksValue ? { target: h.valueTarget, unit: h.valueUnit || '' } : {}),
        today: c ? { completed: 'done', skipped: 'skipped', partial: `partly done (${c.value})` }[c.status || 'completed'] : isDue(h, ctx.today, ctx.tz, byDay) ? 'not done yet' : 'not scheduled',
        streak: `${current} ${unit}s`,
        last28Days: `${done} of ${expected}`,
        ...(h.reminderEnabled ? { reminder: h.reminderTime } : {})
      };
    }),
    paused: paused.map(h => ({ ref: refOf.get(String(h._id)), name: h.name }))
  };
}

/** The seven days before today, plus what stands out. Null when there was nothing to review. */
export function weekFacts({ ctx, active, refOf }) {
  const span = (from, to) => active.map(h => ({ h, ...countRange(h, ctx, addDays(ctx.today, from), addDays(ctx.today, to)) }));
  const total = (rows) => rows.reduce((t, r) => ({ done: t.done + r.done, expected: t.expected + r.expected }), { done: 0, expected: 0 });
  const week = span(-7, -1);
  const before = total(span(-14, -8));
  const { done, expected } = total(week);
  if (expected === 0) return null;
  const pct = (t) => (t.expected ? Math.round((t.done / t.expected) * 100) : null);
  return {
    done, expected, percent: pct({ done, expected }), weekBeforePercent: pct(before),
    habits: week.filter(r => r.expected).map(r => ({ ref: refOf.get(String(r.h._id)), name: r.h.name, schedule: describeRule(r.h.frequency), done: r.done, expected: r.expected })),
    patterns: findPatterns(active, ctx).map(p => p.text),
    struggling: strugglingHabits(active, ctx).slice(0, 5).map(s => ({ ref: refOf.get(String(s.habit._id)), name: s.habit.name, last28Days: `${s.done} of ${s.expected}` }))
  };
}
