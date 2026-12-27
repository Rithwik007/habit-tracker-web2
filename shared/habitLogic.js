/**
 * Schedules, streaks and scores. Pure functions shared by the browser and the
 * server, so both always agree.
 *
 * Days are plain 'YYYY-MM-DD' strings. "Today" is always passed in, never read
 * from the clock here, which keeps results independent of machine timezone and
 * daylight saving.
 */
export const DEFAULT_TIMEZONE = 'Asia/Kolkata'; // accounts created before timezones were stored

const DAY_MS = 86_400_000;
const toUtc = (day) => Date.parse(`${day}T00:00:00Z`);
const fromUtc = (ms) => new Date(ms).toISOString().slice(0, 10);

export const addDays = (day, n) => fromUtc(toUtc(day) + n * DAY_MS);
export const diffDays = (from, to) => Math.round((toUtc(to) - toUtc(from)) / DAY_MS);
export const dayOfWeek = (day) => new Date(toUtc(day)).getUTCDay(); // 0 = Sunday
export const mondayOf = (day) => addDays(day, -((dayOfWeek(day) + 6) % 7));

export function isValidDay(day) {
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const ms = toUtc(day);
  return !Number.isNaN(ms) && fromUtc(ms) === day; // rejects 2026-02-31
}

export function isValidTimeZone(tz) {
  if (typeof tz !== 'string' || !tz || tz.length > 64) return false;
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

// Building a formatter is slow; one per timezone is enough.
const formatters = new Map();
function formatterFor(tz) {
  if (!formatters.has(tz)) {
    formatters.set(tz, new Intl.DateTimeFormat('en-CA', {
      timeZone: tz, hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'
    }));
  }
  return formatters.get(tz);
}

/** The local day and minutes since midnight at an instant, in a timezone. */
export function localClock(instant, tz = DEFAULT_TIMEZONE) {
  const p = {};
  for (const { type, value } of formatterFor(tz).formatToParts(new Date(instant))) p[type] = value;
  return { day: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) };
}
export const localDay = (instant, tz) => localClock(instant, tz).day;

// --- Check-ins --------------------------------------------------------------

const statusOf = (c) => c.status || 'completed'; // records from before statuses existed

/** Map of day -> check-in. If old data holds duplicates for a day, the last one wins. */
export function indexCheckins(habit) {
  const byDay = new Map();
  for (const c of habit.completions || []) if (c?.date) byDay.set(c.date, c);
  return byDay;
}

export function statusForValue(habit, value) {
  const target = habit.valueTarget;
  if (!habit.tracksValue || target === null || target === undefined) return 'completed';
  return Number(value) >= Number(target) ? 'completed' : 'partial';
}

/** 0..1: how much of the day's goal a check-in achieved. */
function credit(habit, checkin) {
  if (!checkin || statusOf(checkin) === 'skipped') return 0;
  if (statusOf(checkin) !== 'partial') return 1;
  const target = Number(habit.valueTarget);
  return target > 0 ? Math.min(1, Math.max(0, Number(checkin.value) / target)) : 0;
}

// --- Schedules --------------------------------------------------------------

export function normalizeRule(frequency) {
  const f = typeof frequency === 'string' ? { type: frequency } : frequency || {};
  return {
    type: f.type || 'daily',
    days: f.days || [],
    timesPerWeek: f.timesPerWeek || 1,
    everyNDays: f.everyNDays || 2
  };
}

/** The rule in force on a day. Editing a schedule must not rewrite the past. */
function ruleEntryOn(habit, day) {
  const history = habit.ruleHistory || [];
  let entry = history[0];
  for (const h of history) if (h.effectiveFrom <= day) entry = h;
  return entry;
}
export function ruleOn(habit, day) {
  return normalizeRule(ruleEntryOn(habit, day)?.frequency ?? habit.frequency);
}

const sameRule = (a, b) => {
  const [x, y] = [normalizeRule(a), normalizeRule(b)];
  if (x.type !== y.type) return false;
  if (x.type === 'specific_days') return [...x.days].sort().join() === [...y.days].sort().join();
  if (x.type === 'times_per_week') return x.timesPerWeek === y.timesPerWeek;
  if (x.type === 'every_n_days') return x.everyNDays === y.everyNDays;
  return true;
};

/** Rule history after changing the schedule today. */
export function changeRule(habit, frequency, today, createdDay) {
  const history = (habit.ruleHistory || []).map(h => ({ effectiveFrom: h.effectiveFrom, frequency: normalizeRule(h.frequency) }));
  if (sameRule(habit.frequency, frequency)) return history;
  if (history.length === 0 && createdDay < today) {
    history.push({ effectiveFrom: createdDay, frequency: normalizeRule(habit.frequency) });
  }
  return [...history.filter(h => h.effectiveFrom < today), { effectiveFrom: today, frequency: normalizeRule(frequency) }];
}

/** First day a habit counts: created, or earlier if the user backfilled. */
export function habitStart(habit, tz, byDay = indexCheckins(habit)) {
  let start = habit.createdAt ? localDay(habit.createdAt, tz) : null;
  for (const day of byDay.keys()) if (!start || day < start) start = day;
  return start;
}

function weekSummary(byDay, monday) {
  let done = 0;
  let skipped = 0;
  for (let i = 0; i < 7; i++) {
    const c = byDay.get(addDays(monday, i));
    if (!c) continue;
    if (statusOf(c) === 'completed') done++;
    else if (statusOf(c) === 'skipped') skipped++;
  }
  return { done, skipped };
}

/** Fixed-day schedules only; weekly quotas have no fixed days. */
function isFixedDayDue(habit, day, tz) {
  const rule = ruleOn(habit, day);
  if (rule.type === 'daily') return true;
  if (rule.type === 'specific_days') return rule.days.includes(dayOfWeek(day));
  if (rule.type === 'every_n_days') {
    const created = habit.createdAt ? localDay(habit.createdAt, tz) : day;
    const from = ruleEntryOn(habit, day)?.effectiveFrom;
    const anchor = from && from > created ? from : created;
    return diffDays(anchor, day) % rule.everyNDays === 0;
  }
  return false;
}

/** Should the habit be offered on this day's checklist? */
export function isDue(habit, day, tz, byDay = indexCheckins(habit)) {
  if (byDay.has(day)) return true;
  const rule = ruleOn(habit, day);
  if (rule.type !== 'times_per_week') return isFixedDayDue(habit, day, tz);
  const { done, skipped } = weekSummary(byDay, mondayOf(day));
  return done + skipped < rule.timesPerWeek;
}

/**
 * Should the day's score count it? Same as isDue except for weekly quotas: a
 * 3x/week habit only counts against a day once there is no slack left. In
 * finished weeks the shortfall is charged to the last empty days.
 */
export function isExpected(habit, day, today, tz, byDay = indexCheckins(habit)) {
  if (byDay.has(day)) return true;
  const rule = ruleOn(habit, day);
  if (rule.type !== 'times_per_week') return isFixedDayDue(habit, day, tz);
  const monday = mondayOf(day);
  const { done, skipped } = weekSummary(byDay, monday);
  const shortfall = rule.timesPerWeek - done - skipped;
  if (shortfall <= 0) return false;
  const thisWeek = monday === mondayOf(today);
  if (thisWeek && day < today) return false;
  let emptyDaysAfter = 0;
  for (let d = addDays(day, 1); d <= addDays(monday, 6); d = addDays(d, 1)) if (!byDay.has(d)) emptyDaysAfter++;
  return emptyDaysAfter < shortfall;
}

/** Days on which the habit was paused never count against it. */
export const isPaused = (habit, day) => (habit.pauses || []).some(p => p.from <= day && day <= p.to);

/** Pause list after resuming today. The day it was paused still counts if something was logged. */
export function endPause(habit, today, tz) {
  const pauses = (habit.pauses || []).map(({ from, to }) => ({ from, to }));
  if (!habit.archivedAt) return pauses;
  const from = localDay(habit.archivedAt, tz);
  const to = addDays(today, -1);
  return from <= to ? [...pauses, { from, to }] : pauses;
}

// --- Profiles ---------------------------------------------------------------

export function profileOnDay(day, profileHistory, profiles = [], today = day) {
  const history = profileHistory || [];
  for (let i = history.length - 1; i >= 0; i--) {
    const h = history[i];
    if (h.activatedAt > day || (h.deactivatedAt && h.deactivatedAt < day)) continue;
    if (!h.deactivatedAt && day > today) {
      const p = profiles.find(x => String(x._id) === String(h.profileId));
      if (p?.endDate && day > p.endDate) continue; // scheduled to have ended by then
      const next = scheduledProfile(day, profiles, today);
      if (next) return String(next._id);
    }
    return String(h.profileId);
  }
  if (day > today) {
    const p = scheduledProfile(day, profiles, today) || profiles.find(x => x.isDefault);
    return p ? String(p._id) : null;
  }
  const earliest = history.reduce((min, h) => (!min || h.activatedAt < min.activatedAt ? h : min), null);
  return earliest && day < earliest.activatedAt ? String(earliest.profileId) : null;
}
const scheduledProfile = (day, profiles, today) => profiles
  .filter(p => !p.isDefault && p.startDate && p.startDate > today && p.startDate <= day && (!p.endDate || day <= p.endDate))
  .sort((a, b) => b.startDate.localeCompare(a.startDate))[0];

const isActive = (habit, day, ctx) =>
  !isPaused(habit, day) && (!ctx.profileHistory?.length || profileOnDay(day, ctx.profileHistory, ctx.profiles, ctx.today) === String(habit.profileId));

// --- Streaks ----------------------------------------------------------------

/**
 * Freezes forgive the odd bad day. They are worked out from history rather
 * than stored, so filling in a forgotten day gives the freeze back.
 */
export const FREEZE = {
  day: { every: 7, max: 2 }, // one per 7 done days, two held at most
  week: { every: 4, max: 1 }
};

/** Runs through a habit's due days (or weeks) in order. */
function createRun(unit) {
  const { every, max } = FREEZE[unit];
  let current = 0;
  let longest = 0;
  let freezes = 0;
  const frozen = [];
  return {
    done() {
      longest = Math.max(longest, ++current);
      if (current % every === 0) freezes = Math.min(max, freezes + 1);
    },
    missed(day) {
      if (current > 0 && freezes > 0) {
        freezes--;
        frozen.push(day);
      } else {
        current = 0;
        freezes = 0;
      }
    },
    result: () => ({ current, longest, freezes, frozen, unit })
  };
}

/**
 * ctx: { today, tz, profileHistory, profiles }
 *  completed -> +1        skipped -> neutral       partial -> neutral
 *  missed    -> uses a freeze if there is one, otherwise resets
 *  today not done yet -> still open
 * Weekly-quota habits count weeks; every other schedule counts days.
 * Returns { current, longest, freezes, frozen, unit }; frozen lists the saved days.
 */
export function calculateStreak(habit, ctx) {
  const byDay = indexCheckins(habit);
  const start = habitStart(habit, ctx.tz, byDay);
  const weekly = ruleOn(habit, ctx.today).type === 'times_per_week';
  const run = createRun(weekly ? 'week' : 'day');
  if (start && start <= ctx.today) (weekly ? walkWeeks : walkDays)(run, habit, byDay, start, ctx);
  return run.result();
}

function walkDays(run, habit, byDay, start, ctx) {
  const end = habit.archivedAt ? minDay(localDay(habit.archivedAt, ctx.tz), ctx.today) : ctx.today;
  for (let day = start; day <= end; day = addDays(day, 1)) {
    if (!isFixedDayDue(habit, day, ctx.tz)) continue;
    const c = byDay.get(day);
    if (c) {
      if (statusOf(c) === 'completed') run.done();
    } else if (day !== ctx.today && !(habit.archivedAt && day === end) && isActive(habit, day, ctx)) {
      run.missed(day);
    }
  }
}

function walkWeeks(run, habit, byDay, start, ctx) {
  const since = ruleEntryOn(habit, ctx.today)?.effectiveFrom;
  const first = mondayOf(since && since > start ? since : start);
  for (let monday = first; monday <= ctx.today; monday = addDays(monday, 7)) {
    const { done, skipped } = weekSummary(byDay, monday);
    const needed = Math.max(0, ruleOn(habit, minDay(addDays(monday, 6), ctx.today)).timesPerWeek - skipped);
    if (done > 0 && done >= needed) {
      run.done();
    } else if (needed > 0 && monday !== mondayOf(ctx.today)) {
      const active = Array.from({ length: 7 }, (_, i) => addDays(monday, i)).some(d => isActive(habit, d, ctx));
      if (active) run.missed(monday);
    }
  }
}

const MILESTONES = { day: [3, 7, 14, 21, 30, 50, 75, 100, 150, 200, 250, 300, 365], week: [2, 4, 8, 12, 20, 26, 39, 52] };

/** After the first year, every 100 days or 26 weeks. */
export function nextMilestone(current, unit) {
  const listed = MILESTONES[unit].find(m => m > current);
  if (listed) return listed;
  const step = unit === 'week' ? 26 : 100;
  return (Math.floor(current / step) + 1) * step;
}
export const isMilestone = (n, unit) => n > 0 && nextMilestone(n - 1, unit) === n;

const minDay = (a, b) => (a < b ? a : b);

// --- Scores -----------------------------------------------------------------

/** Precompute per-habit lookups once when scoring many days. */
export function prepare(habits, tz) {
  return (habits || []).map(habit => {
    const byDay = indexCheckins(habit);
    return {
      habit, byDay,
      start: habitStart(habit, tz, byDay),
      end: habit.archivedAt ? localDay(habit.archivedAt, tz) : null
    };
  });
}

/**
 * The single definition of "completion %" used on every page.
 * Returns null when nothing was expected that day.
 */
export function scoreDay(prepared, day, ctx) {
  let total = 0;
  let completed = 0;
  let earned = 0;
  const profileId = ctx.profileHistory?.length ? profileOnDay(day, ctx.profileHistory, ctx.profiles, ctx.today) : undefined;
  for (const { habit, byDay, start, end } of prepared) {
    if (!start || day < start || (end && day > end)) continue;
    const c = byDay.get(day);
    if (c && statusOf(c) === 'skipped') continue;
    if (!c && (isPaused(habit, day) || (end && day === end))) continue;
    if (!c && profileId !== undefined && String(habit.profileId) !== profileId) continue;
    if (!isExpected(habit, day, ctx.today, ctx.tz, byDay)) continue;
    total++;
    earned += credit(habit, c);
    if (c && statusOf(c) === 'completed') completed++;
  }
  return total === 0 ? null : { rate: earned / total, completed, total, profileId };
}

/**
 * Days in a row on which everything was done. Days with nothing scheduled are
 * passed over, and today counts once it is complete.
 */
export function perfectDays(prepared, ctx, limit = 400) {
  let count = 0;
  for (let i = 0; i < limit; i++) {
    const score = scoreDay(prepared, addDays(ctx.today, -i), ctx);
    if (!score) continue;
    if (score.completed === score.total) count++;
    else if (i > 0) break;
  }
  return count;
}

export function averageValue(habit) {
  if (!habit?.tracksValue) return null;
  const values = [...indexCheckins(habit).values()]
    .filter(c => statusOf(c) !== 'skipped' && c.value !== null && c.value !== undefined && Number.isFinite(Number(c.value)))
    .map(c => Number(c.value));
  if (values.length === 0) return null;
  return Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10;
}

export function describeRule(frequency) {
  const r = normalizeRule(frequency);
  if (r.type === 'specific_days') {
    const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    return r.days.length === 7 ? 'Daily' : r.days.map(d => names[d]).join(', ');
  }
  if (r.type === 'times_per_week') return `${r.timesPerWeek}× a week`;
  if (r.type === 'every_n_days') return `Every ${r.everyNDays} days`;
  return 'Daily';
}
