import { useMemo, useState } from 'react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useData } from '../context/DataContext';
import { addDays, prepare, scoreDay } from '../../shared/habitLogic';
import { findPatterns, weekdayRates } from '../../shared/insights';

const RANGES = [[30, '30 days'], [90, '90 days'], [365, '1 year']];
const WEEKDAYS = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [0, 'Sun']];
const label = (day) => new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
const percent = (x) => `${Math.round(x * 100)}%`;

export default function AnalyticsPage() {
  const { allHabits, habits, habitsLoading, ctx, today } = useData();
  const [range, setRange] = useState(30);

  const trend = useMemo(() => {
    const prepared = prepare(allHabits, ctx.tz);
    const days = Array.from({ length: range }, (_, i) => addDays(today, i - range)) // ends yesterday: today is not over
      .map(day => ({ day, score: scoreDay(prepared, day, ctx) })).filter(d => d.score);
    if (range <= 30) return days.map(d => ({ day: d.day, rate: d.score.rate }));
    // Longer ranges: a 7-day average shows the direction without the noise
    return days.map((d, i) => {
      const window = days.slice(Math.max(0, i - 6), i + 1);
      return { day: d.day, rate: window.reduce((sum, w) => sum + w.score.rate, 0) / window.length };
    });
  }, [allHabits, ctx, range, today]);
  const weekdays = useMemo(() => weekdayRates(habits, ctx, 180), [habits, ctx]);
  const patterns = useMemo(() => findPatterns(habits, ctx), [habits, ctx]);

  if (habitsLoading) return <div className="page-loading" role="status">Loading…</div>;
  const average = trend.length ? trend.reduce((sum, d) => sum + d.rate, 0) / trend.length : null;

  return (
    <div className="page">
      <h1 className="page-title">Insights</h1>

      <section className="card">
        <h2>What your history shows</h2>
        {patterns.length ? (
          <ul className="insights">{patterns.map(p => <li key={p.text}>{p.text}</li>)}</ul>
        ) : (
          <p className="muted">No clear patterns yet. This looks for bad weekdays and habits that slip together, and only speaks up when the evidence is strong. That takes at least three weeks of check-ins.</p>
        )}
      </section>

      <section className="card">
        <div className="card-header">
          <h2>Completion{average !== null && <span className="badge">{percent(average)} average</span>}</h2>
          <div className="tabs">{RANGES.map(([n, text]) => <button key={n} type="button" aria-pressed={range === n} onClick={() => setRange(n)}>{text}</button>)}</div>
        </div>
        {trend.length < 2 ? <p className="muted">Come back after a couple of days of check-ins.</p> : (
          <div className="chart">
            <ResponsiveContainer>
              <LineChart data={trend} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis dataKey="day" tickFormatter={label} minTickGap={28} stroke="var(--text-dim)" fontSize={12} />
                <YAxis domain={[0, 1]} ticks={[0, 0.5, 1]} tickFormatter={percent} stroke="var(--text-dim)" fontSize={12} />
                <Tooltip formatter={v => [percent(v), range > 30 ? '7-day average' : 'Completed']} labelFormatter={label} contentStyle={{ background: 'var(--bg-2)', border: '1px solid var(--border)', borderRadius: 8 }} />
                <Line type="monotone" dataKey="rate" stroke="var(--primary-light)" strokeWidth={2} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      <section className="card">
        <h2>By day of the week</h2>
        <ul className="weekday-bars">
          {WEEKDAYS.map(([d, name]) => (
            <li key={d}><span>{name}</span><progress max="1" value={weekdays[d].rate ?? 0} aria-label={name} /><span>{weekdays[d].rate === null ? 'No data' : percent(weekdays[d].rate)}</span></li>
          ))}
        </ul>
      </section>
    </div>
  );
}
