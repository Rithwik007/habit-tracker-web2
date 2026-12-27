import { useMemo, useState } from 'react';
import { Ban, Check, ChevronLeft, ChevronRight, Minus, Snowflake } from 'lucide-react';
import { useData } from '../context/DataContext';
import { useToast } from '../context/ToastContext';
import LeetCodeGraph from '../components/LeetCodeGraph';
import useScrollTo from '../hooks/useScrollTo';
import { calculateStreak, habitStart, indexCheckins, isExpected, profileOnDay } from '../../shared/habitLogic';

const pad = (n) => String(n).padStart(2, '0');

export default function MonthlyPage() {
  const { habits, habitsLoading, profiles, checkIn, ctx, today } = useData();
  const { addToast } = useToast();
  const [month, setMonth] = useState(() => ({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) }));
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

  return (
    <div className="page">
      <h1 className="page-title">Calendar</h1>
      <LeetCodeGraph />
      <section className="card">
        <div className="month-nav">
          <button type="button" className="icon-btn" aria-label="Previous month" onClick={() => move(-1)}><ChevronLeft size={20} /></button>
          <h2>{new Date(month.y, month.m - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h2>
          <button type="button" className="icon-btn" aria-label="Next month" onClick={() => move(1)}><ChevronRight size={20} /></button>
        </div>
        <p className="muted small">Tap a day to mark it done, again to skip, again to clear.</p>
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
              {habits.map(habit => {
                const byDay = indexCheckins(habit);
                const start = habitStart(habit, ctx.tz, byDay);
                const streak = calculateStreak(habit, ctx);
                const frozen = new Set(streak.unit === 'day' ? streak.frozen : []);
                let done = 0;
                const cells = days.map(({ day, n, profileId }) => {
                  const c = byDay.get(day);
                  const status = c ? c.status || 'completed' : null;
                  if (status === 'completed') done++;
                  const active = !profileId || profileId === String(habit.profileId);
                  const due = active && day >= start && isExpected(habit, day, today, ctx.tz, byDay);
                  const state = status || (frozen.has(day) ? 'frozen' : day > today ? 'future' : !due ? 'off' : day === today ? 'open' : 'missed');
                  const label = { completed: 'Done', skipped: 'Skipped', partial: 'Partly done', future: 'Upcoming', off: 'Not scheduled', open: 'Not done yet', missed: 'Missed', frozen: 'Missed, streak saved by a freeze' }[state];
                  const detail = habit.tracksValue && c && status !== 'skipped' ? ` (${c.value}${habit.valueTarget ? ` / ${habit.valueTarget}` : ''} ${habit.valueUnit || ''})` : '';
                  return (
                    <td key={n}>
                      <button type="button" className={`grid-cell ${state}`} disabled={day > today} title={label + detail} aria-label={`${habit.name}, ${day}: ${label}${detail}`} onClick={() => cycle(habit, day, c)}>
                        {status === 'completed' && <Check size={14} strokeWidth={3} />}
                        {status === 'partial' && <Minus size={14} strokeWidth={3} />}
                        {state === 'frozen' && <Snowflake size={14} />}
                        {status === 'skipped' && <Ban size={13} />}
                      </button>
                    </td>
                  );
                });
                return <tr key={habit._id}><th scope="row">{habit.name}</th>{cells}<td className="total">{done}</td></tr>;
              })}
            </tbody>
          </table>
        </div>
        {editing && (
          <form className="row" onSubmit={saveAmount}>
            <label htmlFor="amount">{editing.habit.name}, {editing.day}</label>
            <input id="amount" className="field" type="number" min="0" step="any" value={amount} onChange={e => setAmount(e.target.value)} placeholder={editing.habit.valueUnit || 'Amount'} autoFocus />
            <button type="submit" className="add-btn">Save</button>
            <button type="button" className="link-btn" onClick={() => setEditing(null)}>Cancel</button>
          </form>
        )}
      </section>
    </div>
  );
}
