import { useMemo } from 'react';
import { useData } from '../context/DataContext';
import { addDays, averageValue, calculateStreak, habitStart, prepare, profileOnDay, scoreDay } from '../../shared/habitLogic';

const plural = (n, unit) => `${n} ${unit}${n === 1 ? '' : 's'}`;

export default function ProgressPage() {
  const { allHabits, habits, habitsLoading, profiles, activeProfile, ctx, today } = useData();

  const streaks = useMemo(() => habits
    .map(habit => ({ habit, ...calculateStreak(habit, ctx), average: averageValue(habit) }))
    .sort((a, b) => b.current - a.current || b.longest - a.longest), [habits, ctx]);

  const byProfile = useMemo(() => {
    const totals = new Map(profiles.map(p => [String(p._id), { days: 0, scored: 0, sum: 0 }]));
    const prepared = prepare(allHabits, ctx.tz);
    const first = allHabits.map(h => habitStart(h, ctx.tz)).filter(Boolean).sort()[0];
    for (let day = first; day && day < today; day = addDays(day, 1)) {
      const t = totals.get(profileOnDay(day, ctx.profileHistory, profiles, today));
      if (!t) continue;
      t.days++;
      const score = scoreDay(prepared, day, ctx);
      if (score) { t.scored++; t.sum += score.rate; }
    }
    return profiles.map(p => {
      const mine = allHabits.filter(h => String(h.profileId) === String(p._id));
      const best = mine.map(h => calculateStreak(h, ctx)).sort((a, b) => b.longest - a.longest)[0];
      const t = totals.get(String(p._id));
      return { p, habits: mine.filter(h => !h.archivedAt).length, days: t.days, rate: t.scored ? Math.round((t.sum / t.scored) * 100) : null, best };
    });
  }, [allHabits, profiles, ctx, today]);

  if (habitsLoading) return <div className="page-loading" role="status">Loading…</div>;

  return (
    <div className="page">
      <h1 className="page-title">Progress</h1>
      <section className="card">
        <h2>Streaks</h2>
        {streaks.length === 0 && <p className="muted">Add a habit to start a streak.</p>}
        <ul className="plain-list">
          {streaks.map(({ habit, current, longest, unit, average }) => (
            <li key={habit._id} className="streak-row">
              <div className="streak-head"><strong>{habit.name}</strong><span>{plural(current, unit)}</span></div>
              <progress max={longest || 1} value={current} aria-label={`${habit.name}: current streak compared with best`} />
              <p className="muted small">{longest === 0 ? 'No streak yet' : current === longest ? 'This is your best yet' : `Best: ${plural(longest, unit)}`}{average !== null && ` · Average ${average} ${habit.valueUnit || ''}`}</p>
            </li>
          ))}
        </ul>
      </section>
      <section className="card">
        <h2>{profiles.length > 1 ? 'By profile' : 'Overall'}</h2>
        <div className="profile-stats">
          {byProfile.map(({ p, habits: count, days, rate, best }) => (
            <div key={p._id} className="stat-card">
              <h3>{p.name}{p._id === activeProfile?._id && profiles.length > 1 && <span className="badge">Active</span>}</h3>
              <dl>
                <div><dt>Completion</dt><dd>{rate === null ? 'No data' : `${rate}%`}</dd></div>
                <div><dt>Days</dt><dd>{days}</dd></div>
                <div><dt>Best streak</dt><dd>{best?.longest ? plural(best.longest, best.unit) : 'None'}</dd></div>
                <div><dt>Habits</dt><dd>{count}</dd></div>
              </dl>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
