import { useMemo } from 'react';
import { Check } from 'lucide-react';
import { addDays, mondayOf, prepare, scoreDay } from '../../shared/habitLogic';

const NAMES = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const FULL = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** This week as seven rings that fill up. */
export default function WeekStrip({ habits, ctx }) {
  const days = useMemo(() => {
    const prepared = prepare(habits, ctx.tz);
    const monday = mondayOf(ctx.today);
    return NAMES.map((name, i) => {
      const day = addDays(monday, i);
      return { name, day, score: day <= ctx.today ? scoreDay(prepared, day, ctx) : null };
    });
  }, [habits, ctx]);
  return (
    <ol className="week-strip" aria-label="This week">
      {days.map(({ name, day, score }, i) => {
        const perfect = score && score.completed === score.total;
        return (
          <li key={day} className={`${day === ctx.today ? 'today' : ''}${perfect ? ' perfect' : ''}`} aria-label={`${FULL[i]}: ${score ? `${score.completed} of ${score.total} done` : 'nothing yet'}`}>
            <span className="ring" style={{ '--fill': `${(score?.rate ?? 0) * 360}deg` }}>{perfect && <Check size={14} strokeWidth={3.5} aria-hidden="true" />}</span>
            <span aria-hidden="true">{name}</span>
          </li>
        );
      })}
    </ol>
  );
}
