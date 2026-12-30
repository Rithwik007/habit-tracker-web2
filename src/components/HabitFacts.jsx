import { Flame, Snowflake } from 'lucide-react';
import { nextMilestone } from '../../shared/habitLogic';

/** The small print under a habit's name on Today. */
export default function HabitFacts({ check, streak, optional }) {
  const { status, measured, logged, target, unit, linked } = check;
  const toGo = nextMilestone(streak.current, streak.unit) - streak.current;
  return (
    <span className="tile-meta">
      {measured && <span>{logged}{target ? ` / ${target}` : ''}{unit}</span>}
      {status === 'skipped' && <span>Skipped, streak is safe</span>}
      {streak.current > 0 && status !== 'skipped' && <span className="tile-streak"><Flame size={15} strokeWidth={2.5} aria-hidden="true" />{streak.current} {streak.unit}{streak.current === 1 ? '' : 's'}</span>}
      {streak.current > 0 && toGo <= 3 && status !== 'skipped' && <span>{toGo} to {streak.current + toGo}</span>}
      {streak.freezes > 0 && <span className="tile-freeze" title="Streak freezes: each one covers a missed day"><Snowflake size={14} strokeWidth={2.5} aria-hidden="true" />{streak.freezes}<span className="sr-only"> streak freeze{streak.freezes === 1 ? '' : 's'}</span></span>}
      {linked && !status && <span>Ticks when you write your plan</span>}
      {optional && !status && <span>Optional today</span>}
    </span>
  );
}
