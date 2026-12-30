import { useMemo, useState } from 'react';
import Bar from '../components/Bar';
import Ring from '../enso/Ring';
import Flower from '../components/Flower';
import { useTheme } from '../context/ThemeContext';
import { hueOf } from '../habitLook';
import { useData } from '../context/DataContext';
import { addDays, averageValue, calculateStreak, habitStart, isMilestone, nextMilestone, perfectDays, prepare, profileOnDay, scoreDay } from '../../shared/habitLogic';
import { findPatterns, weekdayRates } from '../../shared/insights';

const plural = (n, unit) => `${n} ${unit}${n === 1 ? '' : 's'}`;
const percent = (x) => `${Math.round(x * 100)}%`;
const WEEKDAYS = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [0, 'Sun']];

const SHOWN = 9;
const short = (day) => new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

/** The last 30 days as a skyline. Tap or hover a day to read it. */
function Skyline({ days }) {
  const [at, setAt] = useState(null);
  const day = days[at];
  /** The bars are thin, so a finger can land anywhere near one and slide along. */
  const point = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    setAt(Math.max(0, Math.min(days.length - 1, Math.floor((e.clientX - box.left) / box.width * days.length))));
  };
  return (
    <div className="stack">
      <div className="skyline" onPointerDown={point} onPointerMove={point} onPointerLeave={e => e.pointerType === 'mouse' && setAt(null)}>
        {days.map(({ day: d, score }, i) => (
          <button key={d} type="button" className={`${score?.rate ? '' : 'nil'}${i === at ? ' on' : ''}`} style={{ '--v': score?.rate ?? 0, '--n': i }} tabIndex={i === (at ?? days.length - 1) ? 0 : -1}
            aria-label={`${short(d)}: ${score ? `${score.completed} of ${score.total} done` : 'nothing scheduled'}`} onFocus={() => setAt(i)} onClick={() => setAt(i)}
            onKeyDown={e => { const next = { ArrowLeft: e.currentTarget.previousSibling, ArrowRight: e.currentTarget.nextSibling }[e.key]; next?.focus(); }}><i /></button>
        ))}
      </div>
      <p className="skyline-ends"><span>{short(days[0].day)}</span><span>{day ? `${short(day.day)}: ${day.score ? `${day.score.completed} of ${day.score.total} done` : 'nothing scheduled'}` : 'Tap a day'}</span><span>Yesterday</span></p>
    </div>
  );
}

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

  const { theme } = useTheme();
  const meadow = theme === 'mastery';
  const [showAll, setShowAll] = useState(false);
  const { perfect, total, last30, byProfile, recentDays } = useMemo(() => {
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
      recentDays: Array.from({ length: 30 }, (_, i) => addDays(today, i - 30)).map(day => ({ day, score: scoreDay(prepared, day, ctx) })),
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
      <div className="lead">
        <div className="lead-sun">{meadow && <Flower value={1} petals={10} />}{theme === 'enso' && <Ring value={perfect ? 1 : last30 ?? 0} delay={200} />}<b>{perfect}</b>perfect {perfect === 1 ? 'day' : 'days'} in a row</div>
        <section className="card lead-month">
          <div className="lead-figures">
            <p><b>{last30 === null ? '–' : percent(last30)}</b>done in the last 30 days</p>
            <p><b>{total.toLocaleString()}</b>check-ins so far</p>
          </div>
          <Skyline days={recentDays} />
        </section>
      </div>

      <section className="stack">
        <h2>Streaks</h2>
        {streaks.length === 0 && <p className="card muted">Add a habit to start a streak.</p>}
        <ul className="streaks">
          {(showAll ? streaks : streaks.slice(0, SHOWN)).map(({ habit, current, longest, unit, freezes, average }) => {
            const next = nextMilestone(current, unit);
            return (
              <li key={habit._id} className={`streak ${hueOf(habit)}`}>
                {meadow ? <Flower value={current / next} petals={12}><b>{current}</b></Flower> : <div className="streak-ring">
                  <svg viewBox="0 0 98 98" aria-hidden="true"><circle cx="49" cy="49" r="43" /><circle cx="49" cy="49" r="43" pathLength="100" style={{ '--v': current / next, opacity: current ? 1 : 0 }} /></svg>
                  <b>{current}</b>{unit}{current === 1 ? '' : 's'}
                </div>}
                <div>
                  <h3>{habit.name}</h3>
                  <p>{meadow && `${plural(current, unit)}, `}{next - current} to go to {plural(next, unit)}</p>
                  <p>{[longest > current && `Best ${plural(longest, unit)}`, freezes > 0 && plural(freezes, 'freeze'), average !== null && `Average ${average} ${habit.valueUnit || ''}`.trim()].filter(Boolean).join(' · ')}</p>
                  {earned(longest, unit).length > 0 && <ul className="medals" aria-label="Milestones reached">{earned(longest, unit).map(n => <li key={n}>{n}</li>)}</ul>}
                </div>
              </li>
            );
          })}
        </ul>
        {streaks.length > SHOWN && <div><button type="button" className="chip" onClick={() => setShowAll(!showAll)}>{showAll ? 'Show fewer' : `Show all ${streaks.length}`}</button></div>}
        <p className="muted">Every 7 days in a row earns a streak freeze, and you can hold two. A freeze covers a missed day by itself. Weekly habits earn one every 4 weeks.</p>
      </section>

      <div className="halves">
        <section className="card">
          <h2>Your week, day by day</h2>
          <ul className="weekdays">
            {WEEKDAYS.map(([d, name]) => <li key={d}><span>{weekdays[d].rate === null ? '–' : percent(weekdays[d].rate)}</span><span className="col"><i style={{ '--v': weekdays[d].rate ?? 0 }} /></span><span>{name}</span></li>)}
          </ul>
        </section>
        <section className="card">
          <h2>What your history shows</h2>
          {patterns.length
            ? <ul className="insights">{patterns.map(p => <li key={p.text}>{p.text}</li>)}</ul>
            : <p className="muted">No clear patterns yet. After three weeks or more, this points out bad weekdays and habits that slip together, but only when the evidence is strong.</p>}
        </section>
        {profiles.length > 1 && (
          <section className="card">
            <h2>By profile</h2>
            <ul className="rates">{byProfile.map(({ p, rate }) => <li key={p._id}><span>{p.name}</span><span>{rate === null ? 'No data' : percent(rate)}</span><Bar value={rate} label={p.name} /></li>)}</ul>
          </section>
        )}
      </div>
    </div>
  );
}
