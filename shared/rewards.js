import { addDays, calculateStreak, isExpected, isMilestone, localDay, perfectDays, prepare, scoreDay, statusForValue } from './habitLogic.js';

const count = (n, unit) => `${n} ${unit}${n === 1 ? '' : 's'}`;

/**
 * What finishing a habit just earned: a milestone, a perfect day, or nothing.
 * `id` lets the caller show each reward once, however often a box is re-ticked.
 */
export function rewardFor(habits, habit, entry, ctx) {
  if (!entry || entry.status === 'skipped' || statusForValue(habit, entry.value ?? 1) !== 'completed') return null;
  const checkin = { date: ctx.today, value: entry.value ?? 1, status: 'completed' };
  const after = { ...habit, completions: [...(habit.completions || []).filter(c => c.date !== ctx.today), checkin] };
  const [was, now] = [calculateStreak(habit, ctx), calculateStreak(after, ctx)];
  const prepared = prepare(habits.map(h => (h._id === habit._id ? after : h)), ctx.tz);
  const score = scoreDay(prepared, ctx.today, ctx);
  const perfect = score && score.completed === score.total;
  const earnedFreeze = now.freezes > was.freezes;

  if (now.current > was.current && isMilestone(now.current, now.unit)) {
    return {
      id: `milestone:${habit._id}:${now.current}:${ctx.today}`,
      kind: 'milestone',
      number: now.current,
      title: `${count(now.current, now.unit)} of ${habit.name}`,
      text: [earnedFreeze && 'You earned a streak freeze.', perfect && 'And that completes today.'].filter(Boolean).join(' ') || 'That is becoming part of who you are.'
    };
  }
  if (perfect) {
    const days = perfectDays(prepared, ctx);
    return {
      id: `perfect:${ctx.today}`,
      kind: 'perfect',
      title: 'Perfect day',
      text: days > 1 ? `Everything done, ${days} days in a row.` : 'Everything you planned is done.'
    };
  }
  return null;
}

/** The single most useful thing to say at the top of the Today page. */
export function headline(rows, score, ctx) {
  if (!score) return null;
  const yesterday = addDays(ctx.today, -1);
  if (score.completed === score.total) return 'All done. Enjoy the rest of your day.';

  const saved = rows.find(r => r.streak.unit === 'day' && r.streak.current > 0 && r.streak.frozen.includes(yesterday));
  if (saved && score.completed === 0) return `A freeze saved your ${saved.streak.current}-day ${saved.habit.name} streak yesterday.`;

  const close = rows
    .filter(r => (r.checkin?.status ?? (r.checkin ? 'completed' : null)) === null && r.streak.unit === 'day' && isMilestone(r.streak.current + 1, 'day'))
    .sort((a, b) => b.streak.current - a.streak.current)[0];
  if (close) return `One more and ${close.habit.name} reaches ${count(close.streak.current + 1, 'day')}.`;

  const before = scoreDay(prepare(rows.map(r => r.habit), ctx.tz), yesterday, ctx);
  if (score.completed === 0 && before && before.completed === 0) return 'Yesterday slipped. One small win today gets you moving again.';
  const left = score.total - score.completed;
  return left === 1 ? 'Just one left.' : `${left} to go.`;
}

/** Habits that were expected yesterday and have no record, in case they were only forgotten. */
export function forgottenYesterday(habits, ctx) {
  const yesterday = addDays(ctx.today, -1);
  return prepare(habits, ctx.tz)
    .filter(({ habit, byDay, start }) => start && start <= yesterday && !byDay.has(yesterday) && isExpected(habit, yesterday, ctx.today, ctx.tz, byDay))
    .map(({ habit }) => habit);
}

/** Someone returning after a week or more with a long list needs a smaller start, not a wall of misses. */
export function needsFreshStart(habits, ctx) {
  if (habits.length < 4) return false;
  const days = habits.flatMap(h => (h.completions || []).map(c => c.date));
  const last = days.reduce((max, d) => (d > max ? d : max), '');
  const oldest = habits.map(h => localDay(h.createdAt || Date.now(), ctx.tz)).sort()[0];
  return (last || oldest) <= addDays(ctx.today, -7);
}

/** Best candidates to restart with: the ones done most before. */
export const bestToRestart = (habits, n = 3) => [...habits]
  .sort((a, b) => (b.completions?.length || 0) - (a.completions?.length || 0))
  .slice(0, n)
  .map(h => h._id);
