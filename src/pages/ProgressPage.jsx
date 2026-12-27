import { useMemo } from 'react';
import { Flame, Snowflake } from 'lucide-react';
import { useData } from '../context/DataContext';
import { addDays, averageValue, calculateStreak, habitStart, isMilestone, nextMilestone, perfectDays, prepare, profileOnDay, scoreDay } from '../../shared/habitLogic';
import { findPatterns, weekdayRates } from '../../shared/insights';

const plural = (n, unit) => `${n} ${unit}${n === 1 ? '' : 's'}`;
const percent = (x) => `${Math.round(x * 100)}%`;
const WEEKDAYS = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [0, 'Sun']];

/** The last few milestones earned, from the best streak ever, so they are never lost. */
function earned(longest, unit) {
  const list = [];
  for (let n = longest; n > 0 && list.length < 5; n--) if (isMilestone(n, unit)) list.unshift(n);
  return list;
}

export default function ProgressPage() {
  const { allHabits, habits, habitsLoading, profiles, ctx, today } = useData();

  const streaks = useMemo(() => habits
    .map(habit => ({ habit, ...calculateStreak(habit, ctx), average: averageValue(habit) }))
    .sort((a, b) => b.current - a.current || b.longest - a.longest), [habits, ctx]);
  const patterns = useMemo(() => findPatterns(habits, ctx), [habits, ctx]);
  const weekdays = useMemo(() => weekdayRates(habits, ctx), [habits, ctx]);

  const { perfect, total, last30, byProfile } = useMemo(() => {
    const prepared = prepare(allHabits, ctx.tz);
    const sums = new Map(profiles.map(p => [String(p._id), { scored: 0, sum: 0 }]));
    const recent = { scored: 0, sum: 0 };
    const add = (t, rate) => { if (t) { t.scored++; t.sum += rate; } };
    const first = allHabits.map(h => habitStart(h, ctx.tz)).filter(Boolean).sort()[0];
    for (let day = first; day && day < today; day = addDays(day, 1)) {
      const score = scoreDay(prepared, day, ctx);
      if (!score) continue;
      add(sums.get(profileOnDay(day, ctx.profileHistory, profiles, today)), score.rate);
      if (day >= addDays(today, -30)) add(recent, score.rate);
    }
    const rate = (t) => (t.scored ? t.sum / t.scored : null);
    return {
      perfect: perfectDays(prepared, ctx),
      total: allHabits.reduce((n, h) => n + (h.completions || []).filter(c => (c.status || 'completed') === 'completed').length, 0),
      last30: rate(recent),
      byProfile: profiles.map(p => ({ p, rate: rate(sums.get(String(p._id))) }))
    };
  }, [allHabits, profiles, ctx, today]);

  if (habitsLoading) return <div className="page-loading" role="status">Loading…</div>;

  return (
    <div className="page">
      <h1 className="page-title">Progress</h1>
      <dl className="card headline-stats">
        <div><dd>{perfect}</dd><dt>perfect {perfect === 1 ? 'day' : 'days'} in a row</dt></div>
        <div><dd>{last30 === null ? '–' : percent(last30)}</dd><dt>done, last 30 days</dt></div>
        <div><dd>{total.toLocaleString()}</dd><dt>check-ins so far</dt></div>
      </dl>

      <section className="card">
        <h2>Streaks</h2>
        {streaks.length === 0 && <p className="muted">Add a habit to start a streak.</p>}
        <ul className="plain-list">
          {streaks.map(({ habit, current, longest, unit, freezes, average }) => {
            const next = nextMilestone(current, unit);
            return (
              <li key={habit._id} className="streak-row">
                <div className="streak-head"><strong>{habit.name}</strong><span className="habit-streak"><Flame size={15} aria-hidden="true" />{plural(current, unit)}</span></div>
                <progress max={next} value={current} aria-label={`${habit.name}: ${current} of ${next} ${unit}s`} />
                <div className="habit-meta">
                  <span>{next - current} to go to {plural(next, unit)}</span>
                  {longest > current && <span>Best {plural(longest, unit)}</span>}
                  {freezes > 0 && <span className="habit-freezes"><Snowflake size={13} aria-hidden="true" />{plural(freezes, 'freeze')}</span>}
                  {average !== null && <span>Average {average} {habit.valueUnit}</span>}
                </div>
                {longest > 0 && <ul className="milestones" aria-label="Milestones reached">{earned(longest, unit).map(n => <li key={n}>{n}</li>)}</ul>}
              </li>
            );
          })}
        </ul>
        <p className="muted small">Every 7 days in a row earns a streak freeze, and you can hold two. A freeze covers a missed day by itself. Weekly habits earn one every 4 weeks.</p>
      </section>

      <section className="card">
        <h2>What your history shows</h2>
        {patterns.length
          ? <ul className="insights">{patterns.map(p => <li key={p.text}>{p.text}</li>)}</ul>
          : <p className="muted">No clear patterns yet. After three weeks or more, this points out bad weekdays and habits that slip together, but only when the evidence is strong.</p>}
        <ul className="weekday-bars">
          {WEEKDAYS.map(([d, name]) => (
            <li key={d}><span>{name}</span><progress max="1" value={weekdays[d].rate ?? 0} aria-label={name} /><span>{weekdays[d].rate === null ? 'No data' : percent(weekdays[d].rate)}</span></li>
          ))}
        </ul>
      </section>

      {profiles.length > 1 && (
        <section className="card">
          <h2>By profile</h2>
          <ul className="weekday-bars wide">{byProfile.map(({ p, rate }) => <li key={p._id}><span>{p.name}</span><progress max="1" value={rate ?? 0} aria-label={p.name} /><span>{rate === null ? 'No data' : percent(rate)}</span></li>)}</ul>
        </section>
      )}
    </div>
  );
}
