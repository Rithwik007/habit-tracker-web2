import { addDays, dayOfWeek, isExpected, isPaused, prepare, profileOnDay } from './habitLogic.js';

/**
 * Patterns in the user's own history. It is easy to "find" patterns in noise,
 * so each one needs enough days, a big enough gap, and must pass a
 * significance threshold tightened for the number of comparisons made.
 */
const MIN_DAYS = 20;
const MIN_GAP = 0.2;
const DAY_NAMES = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];

/** For each habit: day -> done (true/false), on days it was expected and not skipped. */
function outcomes(habits, ctx, days) {
  const from = addDays(ctx.today, -days);
  return prepare(habits.filter(h => !h.archivedAt), ctx.tz).map(({ habit, byDay, start }) => {
    const results = new Map();
    for (let day = start && start > from ? start : from; start && day < ctx.today; day = addDays(day, 1)) {
      const c = byDay.get(day);
      if (c?.status === 'skipped' || (!c && isPaused(habit, day)) || !isExpected(habit, day, ctx.today, ctx.tz, byDay)) continue;
      if (!c && ctx.profileHistory?.length && profileOnDay(day, ctx.profileHistory, ctx.profiles, ctx.today) !== String(habit.profileId)) continue;
      results.set(day, Boolean(c) && c.status !== 'partial');
    }
    return { habit, results };
  });
}

/** Two-proportion z score */
function zScore(missA, nA, missB, nB) {
  const pooled = (missA + missB) / (nA + nB);
  const se = Math.sqrt(pooled * (1 - pooled) * (1 / nA + 1 / nB));
  return se === 0 ? 0 : (missA / nA - missB / nB) / se;
}
/**
 * z needed for p < 0.01 across `tests` one-sided comparisons (Bonferroni; standard
 * tail approximation). Stricter than the usual 0.05 because z is rough for small groups.
 */
function threshold(tests) {
  const t = Math.sqrt(-2 * Math.log(0.01 / Math.max(1, tests)));
  return t - (2.515517 + 0.802853 * t + 0.010328 * t * t) / (1 + 1.432788 * t + 0.189269 * t * t + 0.001308 * t ** 3);
}

export function weekdayRates(habits, ctx, days = 180) {
  const totals = Array.from({ length: 7 }, () => ({ done: 0, total: 0 }));
  for (const { results } of outcomes(habits, ctx, days)) {
    for (const [day, done] of results) {
      const t = totals[dayOfWeek(day)];
      t.total++;
      if (done) t.done++;
    }
  }
  return totals.map(({ done, total }) => ({ done, total, rate: total ? done / total : null }));
}

export function findPatterns(habits, ctx, { days = 180, limit = 4 } = {}) {
  const data = outcomes(habits, ctx, days);
  const candidates = [];
  let tests = 0;

  const compare = (groupMiss, groupN, restMiss, restN, build) => {
    if (groupN < 8 || restN < 8 || groupN + restN < MIN_DAYS) return;
    tests++;
    const [rate, base] = [groupMiss / groupN, restMiss / restN];
    if (rate - base >= MIN_GAP) candidates.push({ z: zScore(groupMiss, groupN, restMiss, restN), rate, base, n: groupN, ...build(rate, base) });
  };
  const pct = (x) => `${Math.round(x * 100)}%`;

  for (const { habit, results } of data) {
    const byWeekday = Array.from({ length: 7 }, () => [0, 0]);
    let misses = 0;
    for (const [day, done] of results) {
      byWeekday[dayOfWeek(day)][1]++;
      if (!done) { byWeekday[dayOfWeek(day)][0]++; misses++; }
    }
    byWeekday.forEach(([m, n], d) => compare(m, n, misses - m, results.size - n, (rate, base) => ({
      type: 'weekday', habitId: String(habit._id),
      text: `You miss “${habit.name}” ${pct(rate)} of the time on ${DAY_NAMES[d]}, and ${pct(base)} on other days.`
    })));
  }

  for (const a of data) {
    for (const b of data) {
      if (a === b) continue;
      const c = { missMiss: 0, miss: 0, doneMiss: 0, done: 0 };
      for (const [day, aDone] of a.results) {
        if (!b.results.has(day)) continue;
        const bMissed = !b.results.get(day);
        if (aDone) { c.done++; c.doneMiss += bMissed; } else { c.miss++; c.missMiss += bMissed; }
      }
      compare(c.missMiss, c.miss, c.doneMiss, c.done, (rate, base) => ({
        type: 'pair', habitId: String(b.habit._id), pair: [String(a.habit._id), String(b.habit._id)].sort().join(),
        text: `On days you miss “${a.habit.name}”, you also miss “${b.habit.name}” ${pct(rate)} of the time. Otherwise it is ${pct(base)}.`
      }));
    }
  }

  const needed = threshold(tests);
  const seen = new Set();
  return candidates
    .filter(p => p.z >= needed)
    .sort((x, y) => y.z - x.z)
    .filter(p => !p.pair || (!seen.has(p.pair) && seen.add(p.pair))) // A->B and B->A are one finding
    .slice(0, limit);
}

/** Done and expected counts over a span of days (inclusive). Skipped and paused days do not count. */
export function countRange(habit, ctx, from, to) {
  const [{ byDay, start }] = prepare([habit], ctx.tz);
  let done = 0;
  let expected = 0;
  for (let day = start && start > from ? start : from; start && day <= to; day = addDays(day, 1)) {
    const c = byDay.get(day);
    if (c?.status === 'skipped' || (!c && isPaused(habit, day)) || !isExpected(habit, day, ctx.today, ctx.tz, byDay)) continue;
    expected++;
    if (c && c.status !== 'partial') done++;
  }
  return { done, expected };
}

/** Habits given a fair try that still mostly do not happen, worst first. */
export function strugglingHabits(habits, ctx) {
  return habits.filter(h => !h.archivedAt)
    .map(habit => ({ habit, ...countRange(habit, ctx, addDays(ctx.today, -28), addDays(ctx.today, -1)) }))
    .filter(h => h.expected >= 8 && h.done / h.expected < 0.4)
    .sort((a, b) => a.done / a.expected - b.done / b.expected);
}
