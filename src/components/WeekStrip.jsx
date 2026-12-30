import { useMemo } from 'react';
import DayArch from './DayArch';
import { addDays, mondayOf, prepare, scoreDay } from '../../shared/habitLogic';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** This week as seven windows; the sun in each stands as high as that day went. */
export default function WeekStrip({ habits, ctx }) {
  const days = useMemo(() => {
    const prepared = prepare(habits, ctx.tz);
    const monday = mondayOf(ctx.today);
    return DAYS.map((name, i) => {
      const day = addDays(monday, i);
      return { name, day, score: day <= ctx.today ? scoreDay(prepared, day, ctx) : null };
    });
  }, [habits, ctx]);
  return (
    <ol className="week" aria-label="This week">
      {days.map(({ name, day, score }) => (
        <li key={day} className={day === ctx.today ? 'today' : ''}>
          <DayArch score={score} />
          <span aria-hidden="true">{name.slice(0, 3)}</span>
          <span className="sr-only">{name}: {score ? `${score.completed} of ${score.total} done` : 'nothing yet'}</span>
        </li>
      ))}
    </ol>
  );
}
