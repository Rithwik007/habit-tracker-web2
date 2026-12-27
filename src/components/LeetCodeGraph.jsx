import { useMemo, useState } from 'react';
import { useData } from '../context/DataContext';
import useScrollTo from '../hooks/useScrollTo';
import { addDays, dayOfWeek, prepare, scoreDay } from '../../shared/habitLogic';

const level = (rate) => (rate === 0 ? 0 : Math.min(4, 1 + Math.floor(rate * 4 - 1e-9)));

/** The year at a glance: one square per day, brighter for a more complete day. */
export default function LeetCodeGraph() {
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
      <div ref={scroller} className="scroll-x heatmap" onMouseLeave={() => setHovered(null)}>
        {months.map(({ name, offset, cells }) => (
          <div key={name} className="heatmap-month">
            <div className="heatmap-cells">
              {cells.map((cell, i) => (
                <span key={cell.day} title={describe(cell)} onMouseEnter={() => setHovered(cell)}
                  style={i === 0 ? { gridRowStart: offset + 1 } : undefined}
                  className={`heatmap-cell ${cell.day === today ? 'now ' : ''}${cell.day > today ? 'future' : cell.score ? `level-${level(cell.score.rate)}` : 'none'}`} />
              ))}
            </div>
            <span className="heatmap-label">{name}</span>
          </div>
        ))}
      </div>
      <p className="muted small" aria-live="off">{hovered ? describe(hovered) : 'Brighter squares are more complete days.'}</p>
    </section>
  );
}
