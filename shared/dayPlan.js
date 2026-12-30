import { addDays, indexCheckins } from './habitLogic.js';

/**
 * The day plan: to-dos that belong to one day. They change daily, so they never
 * count towards habit scores or streaks. Writing the plan is the habit: the
 * first to-do for a day ticks "plan your day", and an emptied plan unticks it.
 * The server and the app both follow planChange, so they always agree.
 */
const PLANNING = /^\s*(i )?plan(ned|ning)?( out)?( my| your| the)? (day|today|tomorrow)\b|^\s*(day|daily) plan(ning)?\b/i;
export const soundsLikePlanning = (name) => PLANNING.test(name || '');

/** Linked by its name, unless the user has chosen otherwise. */
export const isPlanHabit = (habit) => !habit.archivedAt && !habit.tracksValue && (habit.linkedToPlan ?? soundsLikePlanning(habit.name));

/**
 * What a change to a day's to-dos does to a habit's check-in that day:
 * an entry to log, null to clear it, or undefined to leave it alone.
 * change: { added: true } or { left: number of to-dos still on that day }
 */
export function planChange(habit, day, today, { added, left }) {
  if (!isPlanHabit(habit)) return undefined;
  const checkin = indexCheckins(habit).get(day);
  const done = Boolean(checkin) && (checkin.status || 'completed') === 'completed';
  if (added) return !done && day <= addDays(today, 1) ? { value: 1 } : undefined; // one to-do for next week is not a plan
  return left === 0 && done && day >= today ? null : undefined; // moving leftovers on never costs a past tick
}

/** Unfinished to-dos from the last week, for deciding what still matters. */
export const leftovers = (tasks, today) => tasks.filter(t => !t.completed && t.date < today && t.date >= addDays(today, -7));
