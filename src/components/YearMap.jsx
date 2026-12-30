import { useMemo, useState } from 'react';
import { useData } from '../context/DataContext';
import useScrollTo from '../hooks/useScrollTo';
import { addDays, dayOfWeek, prepare, scoreDay } from '../../shared/habitLogic';

/** Five steps read more easily than a smooth ramp. */
const step = (rate) => (rate === 0 ? 0 : 0.25 + 0.25 * Math.min(3, Math.floor(rate * 4 - 1e-9)));

/** The year at a glance: one small sun per day, brighter for a more complete day. */
export default function YearMap() {
  const { allHabits, profiles, ctx, today } = useData();
  const thisYear = Number(today.slice(0, 4));
  const [year, setYear] = useState(thisYear);
  const [hovered, setHovered] = useState(null);
  const scroller = useScrollTo('.now', year);

  const firstYear = Math.min(thisYear, ...allHabits.map(h => new Date(h.createdAt).getFullYear()).filter(Boolean));
  const months = useMemo(() => {
    const prepared = prepare(allHabits, ctx.tz);
    return Array.from({ length: 12 }, (_, m) => {
      const cells = [];
      const first = `${year}-${String(m + 1).padStart(2, '0')}-01`;
      for (let day = first; day.slice(0, 7) === first.slice(0, 7); day = addDays(day, 1)) {
        cells.push({ day, score: day <= today ? scoreDay(prepared, day, ctx) : null });
      }
      return { name: new Date(year, m, 1).toLocaleDateString(undefined, { month: 'short' }), offset: dayOfWeek(first), cells };
    });
  }, [allHabits, ctx, year, today]);

  const describe = ({ day, score }) => {
    if (day > today) return `${day}: upcoming`;
    if (!score) return `${day}: nothing scheduled`;
    const profile = profiles.length > 1 && profiles.find(p => String(p._id) === score.profileId)?.name;
    return `${day}: ${score.completed} of ${score.total} done${profile ? ` (${profile})` : ''}`;
  };

  return (
    <section className="card">
      <div className="card-header">
        <h2>Your year</h2>
        <select className="field" aria-label="Year" value={year} onChange={e => setYear(Number(e.target.value))}>
          {Array.from({ length: thisYear - firstYear + 1 }, (_, i) => thisYear - i).map(y => <option key={y}>{y}</option>)}
        </select>
      </div>
      <div ref={scroller} className="scroll-x year-map" onMouseLeave={() => setHovered(null)}>
        {months.map(({ name, offset, cells }) => (
          <div key={name} className="year-month">
            <div className="year-cells">
              {cells.map((cell, i) => (
                <i key={cell.day} title={describe(cell)} onMouseEnter={() => setHovered(cell)} onClick={() => setHovered(cell)}
                  style={{ '--v': cell.score ? step(cell.score.rate) : 0, ...(i === 0 ? { gridRowStart: offset + 1 } : {}) }}
                  className={`${cell.day === today ? 'now ' : ''}${cell.score ? '' : 'none'}`} />
              ))}
            </div>
            {name}
          </div>
        ))}
      </div>
      <div className="row spread muted small">
        <span>{hovered ? describe(hovered) : 'Tap a day to see how it went.'}</span>
        <span className="year-scale">None{[0, 0.25, 0.5, 0.75, 1].map(v => <i key={v} style={{ '--v': v }} />)}All</span>
      </div>
    </section>
  );
}
