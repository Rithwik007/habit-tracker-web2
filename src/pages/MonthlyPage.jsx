import { useEffect, useMemo, useRef, useState } from 'react';
import { Ban, Check, ChevronLeft, ChevronRight, Minus, Snowflake } from 'lucide-react';
import { useData } from '../context/DataContext';
import { useToast } from '../context/ToastContext';
import DayArch from '../components/DayArch';
import Glyph from '../components/Glyph';
import YearMap from '../components/YearMap';
import { hueOf } from '../habitLook';
import { useTheme } from '../context/ThemeContext';
import useScrollTo from '../hooks/useScrollTo';
import { calculateStreak, dayOfWeek, habitStart, indexCheckins, isExpected, prepare, profileOnDay, scoreDay } from '../../shared/habitLogic';

const pad = (n) => String(n).padStart(2, '0');
const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const LABELS = { completed: 'Done', skipped: 'Skipped', partial: 'Partly done', future: 'Upcoming', off: 'Not scheduled', open: 'Not done yet', missed: 'Missed', frozen: 'Missed, streak saved by a freeze' };
const long = (day) => new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

/** One habit on the chosen day: done, skipped, or tap again to clear. */
function DayRow({ habit, state, detail, checkin, onSet }) {
  const [amount, setAmount] = useState(null); // text while typing a number
  const done = state === 'completed' || state === 'partial';
  const tapDone = () => {
    if (state === 'completed') onSet(null);
    else if (habit.tracksValue) setAmount(amount === null ? String(checkin?.value ?? '') : null);
    else onSet({ value: 1 });
  };
  const save = (e) => {
    e.preventDefault();
    if (amount.trim() === '' || !(Number(amount) >= 0)) return;
    onSet({ value: Number(amount) });
    setAmount(null);
  };
  return (
    <li className={`day-row ${hueOf(habit)} ${state}`}>
      <Glyph habit={habit} little />
      <span className="grow">{habit.name}<span className="muted small">{LABELS[state]}{detail}</span></span>
      <span className="day-set">
        <button type="button" className={`done${state === 'partial' ? ' part' : ''}`} aria-pressed={state === 'completed'} aria-label={`${habit.name}: done`} onClick={tapDone}><Check size={21} strokeWidth={3} /></button>
        <button type="button" className="skip" aria-pressed={state === 'skipped'} aria-label={`${habit.name}: skip`} onClick={() => onSet(state === 'skipped' ? null : { status: 'skipped' })}><Ban size={19} /></button>
      </span>
      {amount !== null && (
        <form onSubmit={save}>
          <input className="field" type="number" min="0" step="any" inputMode="decimal" aria-label={`${habit.name} amount`} value={amount} onChange={e => setAmount(e.target.value)} placeholder={habit.valueUnit || 'Amount'} autoFocus />
          <button type="submit" className="chip" aria-label="Save amount">Save</button>
          {done && <button type="button" className="link-btn" onClick={() => { onSet(null); setAmount(null); }}>Clear</button>}
        </form>
      )}
    </li>
  );
}

export default function MonthlyPage() {
  const { tasks, habits, allHabits, habitsLoading, profiles, checkIn, ctx, today } = useData();
  const { addToast } = useToast();
  const [month, setMonth] = useState(() => ({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) }));
  const [chosen, setChosen] = useState(today);
  const panel = useRef(null);
  const { theme } = useTheme();
  const tapped = useRef(false);
  const [editing, setEditing] = useState(null); // { habit, day } while typing a number
  const [amount, setAmount] = useState('');

  const scroller = useScrollTo('.is-today', `${month.y}-${month.m}-${habitsLoading}`);

  const days = useMemo(() => {
    const count = new Date(month.y, month.m, 0).getDate();
    let previous;
    return Array.from({ length: count }, (_, i) => {
      const day = `${month.y}-${pad(month.m)}-${pad(i + 1)}`;
      const profileId = profileOnDay(day, ctx.profileHistory, profiles, today);
      const switched = previous && profileId && profileId !== previous;
      previous = profileId;
      return { day, n: i + 1, profileId, switchedTo: switched ? profiles.find(p => p._id === profileId)?.name : null };
    });
  }, [month, ctx.profileHistory, profiles, today]);

  const scores = useMemo(() => {
    const prepared = prepare(allHabits, ctx.tz);
    return new Map(days.map(({ day }) => [day, day <= today ? scoreDay(prepared, day, ctx) : null]));
  }, [allHabits, days, ctx, today]);

  /** Everything the page needs to know about one habit, worked out once. */
  const facts = useMemo(() => habits.map(habit => {
    const byDay = indexCheckins(habit);
    const streak = calculateStreak(habit, ctx);
    return { habit, byDay, start: habitStart(habit, ctx.tz, byDay), frozen: new Set(streak.unit === 'day' ? streak.frozen : []) };
  }), [habits, ctx]);
  const look = ({ habit, byDay, start, frozen }, day, profileId) => {
    const c = byDay.get(day);
    const status = c ? c.status || 'completed' : null;
    const due = (!profileId || profileId === String(habit.profileId)) && day >= start && isExpected(habit, day, today, ctx.tz, byDay);
    const state = status || (frozen.has(day) ? 'frozen' : day > today ? 'future' : !due ? 'off' : day === today ? 'open' : 'missed');
    const detail = habit.tracksValue && c && status !== 'skipped' ? ` (${c.value}${habit.valueTarget ? ` / ${habit.valueTarget}` : ''} ${habit.valueUnit || ''})` : '';
    return { checkin: c, state, detail };
  };

  const choose = (day) => {
    tapped.current = true;
    setChosen(day);
  };
  // On a phone the list sits below the month. Wait for the new list, or drawing it stops the scroll
  useEffect(() => {
    if (!tapped.current) return undefined;
    tapped.current = false;
    const timer = setTimeout(() => {
      if (panel.current.getBoundingClientRect().top > window.innerHeight * 0.55) panel.current.scrollIntoView({ behavior: 'smooth' });
    }, 80);
    return () => clearTimeout(timer);
  }, [chosen]);
  const move = (by) => setMonth(({ y, m }) => {
    const d = new Date(y, m - 1 + by, 1);
    return { y: d.getFullYear(), m: d.getMonth() + 1 };
  });
  const set = (habit, day, entry) => {
    const before = indexCheckins(habit).get(day) || null;
    checkIn(habit, day, entry);
    if (before) addToast(`Changed ${habit.name}`, 'success', { label: 'Undo', run: () => checkIn(habit, day, before) });
  };
  // empty -> done -> skipped -> empty
  const cycle = (habit, day, checkin) => {
    if (!checkin && habit.tracksValue) { setAmount(''); setEditing({ habit, day }); return; }
    if (!checkin) set(habit, day, { value: 1 });
    else set(habit, day, checkin.status === 'skipped' ? null : { status: 'skipped' });
  };
  const saveAmount = (e) => {
    e.preventDefault();
    if (amount.trim() === '' || !(Number(amount) >= 0)) return;
    set(editing.habit, editing.day, { value: Number(amount) });
    setEditing(null);
  };

  if (habitsLoading) return <div className="page-loading" role="status">Loading…</div>;

  const chosenProfile = profileOnDay(chosen, ctx.profileHistory, profiles, today);
  const chosenRows = facts.map(f => ({ habit: f.habit, ...look(f, chosen, chosenProfile) })).sort((a, b) => (a.state === 'off') - (b.state === 'off'));
  const chosenScore = scoreDay(prepare(allHabits, ctx.tz), chosen, ctx);
  const chosenTasks = tasks.filter(t => t.date === chosen);
  const isThisMonth = `${month.y}-${pad(month.m)}` === today.slice(0, 7);

  return (
    <div className="page">
      <div className="page-head">
        <h1 className="page-title">Calendar</h1>
        {!isThisMonth && <button type="button" className="chip" onClick={() => { setMonth({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) }); setChosen(today); }}>Back to today</button>}
      </div>
      <div className="month-layout">
        <section className="card">
          <div className="month-nav">
            <button type="button" className="icon-btn solid" aria-label="Previous month" onClick={() => move(-1)}><ChevronLeft size={22} /></button>
            <h2>{new Date(month.y, month.m - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h2>
            <button type="button" className="icon-btn solid" aria-label="Next month" onClick={() => move(1)}><ChevronRight size={22} /></button>
          </div>
          <div className="month-days">
            {WEEK.map(d => <span key={d} aria-hidden="true">{d}</span>)}
            {days.map(({ day, n }) => {
              const score = scores.get(day);
              return (
                <button key={day} type="button" className={`month-day${day === today ? ' is-today' : ''}`} style={n === 1 ? { gridColumnStart: ((dayOfWeek(day) + 6) % 7) + 1 } : undefined}
                  disabled={day > today} aria-pressed={day === chosen} aria-label={`${long(day)}: ${score ? `${score.completed} of ${score.total} done` : 'nothing scheduled'}`} onClick={() => choose(day)}>
                  <DayArch score={score} />{n}
                </button>
              );
            })}
          </div>
          <p className="muted small">{{ mastery: 'More petals mean more done that day.', enso: 'The further the circle, the more you did that day.' }[theme] || 'The higher the moon, the more you did that day.'}</p>
        </section>
        <section ref={panel} className="card day-panel">
          <div className="card-header">
            <h2>{chosen === today ? 'Today' : long(chosen)}</h2>
            {chosenScore && <span className="badge">{chosenScore.completed} of {chosenScore.total}</span>}
          </div>
          {habits.length === 0 && <p className="muted">Add a habit to start filling this in.</p>}
          <ul>{chosenRows.map(({ habit, ...row }) => <DayRow key={`${habit._id}${chosen}`} habit={habit} {...row} onSet={entry => set(habit, chosen, entry)} />)}</ul>
          {chosenTasks.length > 0 && (
            <div className="day-plan">
              <h3>Plan<span className="badge">{chosenTasks.filter(t => t.completed).length} of {chosenTasks.length}</span></h3>
              <ul>{chosenTasks.map(t => <li key={t._id} className={t.completed ? 'done' : ''}>{t.completed ? <Check size={16} strokeWidth={3} aria-label="Done" /> : <Minus size={16} aria-label="Not done" />}{t.text}</li>)}</ul>
            </div>
          )}
        </section>
      </div>
      <YearMap />
      <section className="card">
        <h2>Habit by habit</h2>
        <p className="muted">Tap a day to mark it done, again to skip, again to clear.</p>
        {editing && (
          <form className="row" onSubmit={saveAmount}>
            <label htmlFor="amount">{editing.habit.name}, {editing.day}</label>
            <input id="amount" className="field" type="number" min="0" step="any" value={amount} onChange={e => setAmount(e.target.value)} placeholder={editing.habit.valueUnit || 'Amount'} autoFocus />
            <button type="submit" className="add-btn">Save</button>
            <button type="button" className="link-btn" onClick={() => setEditing(null)}>Cancel</button>
          </form>
        )}
        <div ref={scroller} className="scroll-x">
          <table className="monthly-grid">
            <thead>
              <tr>
                <th scope="col">Habit</th>
                {days.map(d => <th key={d.n} scope="col" className={d.day === today ? 'is-today' : ''}>{d.switchedTo && <span className="switch-badge">{d.switchedTo}</span>}{d.n}</th>)}
                <th scope="col">Done</th>
              </tr>
            </thead>
            <tbody>
              {facts.map(fact => {
                const { habit } = fact;
                let done = 0;
                const cells = days.map(({ day, n, profileId }) => {
                  const { checkin, state, detail } = look(fact, day, profileId);
                  if (state === 'completed') done++;
                  const label = LABELS[state] + detail;
                  return (
                    <td key={n}>
                      <button type="button" className={`grid-cell ${state}`} disabled={day > today} title={label} aria-label={`${habit.name}, ${day}: ${label}`} onClick={() => cycle(habit, day, checkin)}>
                        {state === 'completed' && <Check size={16} strokeWidth={3} />}
                        {state === 'partial' && <Minus size={16} strokeWidth={3} />}
                        {state === 'frozen' && <Snowflake size={15} />}
                        {state === 'skipped' && <Ban size={15} />}
                      </button>
                    </td>
                  );
                });
                return <tr key={habit._id} className={hueOf(habit)}><th scope="row">{habit.name}</th>{cells}<td className="total">{done}</td></tr>;
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
