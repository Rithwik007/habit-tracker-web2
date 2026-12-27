import { useCallback, useEffect, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useToast } from '../context/ToastContext';
import HabitRow from '../components/HabitRow';
import GoalsCard from '../components/GoalsCard';
import MoodCard from '../components/MoodCard';
import { calculateStreak, indexCheckins, isDue, isExpected, prepare, scoreDay } from '../../shared/habitLogic';

function greeting() {
  const hour = new Date().getHours();
  if (hour < 5) return 'Still up';
  if (hour < 12) return 'Good morning';
  return hour < 18 ? 'Good afternoon' : 'Good evening';
}

export default function HomePage() {
  const { user, profile } = useAuth();
  const { habits, habitsLoading, habitsFailed, refreshHabits, checkIn, ctx, today } = useData();
  const { addToast } = useToast();
  const lastChange = useRef(null);

  const rows = useMemo(() => habits.flatMap(habit => {
    const byDay = indexCheckins(habit);
    if (!isDue(habit, today, ctx.tz, byDay)) return [];
    return [{ habit, checkin: byDay.get(today), streak: calculateStreak(habit, ctx), optional: !isExpected(habit, today, today, ctx.tz, byDay) }];
  }), [habits, today, ctx]);
  const score = useMemo(() => scoreDay(prepare(habits, ctx.tz), today, ctx), [habits, today, ctx]);
  const allDone = score && score.completed === score.total;

  const set = useCallback((habit, entry) => {
    const previous = indexCheckins(habit).get(today) || null;
    const undo = () => { lastChange.current = null; checkIn(habit, today, previous); };
    lastChange.current = undo;
    checkIn(habit, today, entry);
    if (entry && entry.status !== 'skipped') navigator.vibrate?.(10);
    // Checking off needs no message: the row shows it, and a second tap undoes it
    if (entry?.status === 'skipped') addToast(`Skipped ${habit.name}`, 'success', { label: 'Undo', run: undo });
    else if (!entry && previous) addToast(`Cleared ${habit.name}`, 'success', { label: 'Undo', run: undo });
  }, [checkIn, today, addToast]);

  // 1-9 check off, Z undoes
  useEffect(() => {
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.target.closest?.('input, textarea, select, [role=dialog]')) return;
      if (e.key.toLowerCase() === 'z') return lastChange.current?.();
      const row = rows[Number(e.key) - 1];
      if (!row) return;
      const done = row.checkin && (row.checkin.status || 'completed') === 'completed';
      set(row.habit, done ? null : { value: row.habit.tracksValue ? row.habit.valueTarget || 1 : 1 });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [rows, set]);

  const name = profile.display_name || user.email?.split('@')[0];
  return (
    <div className="page narrow">
      <header className="today-header">
        <p className="muted">{new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        <h1 className="page-title">{greeting()}, {name}</h1>
        {score && (
          <>
            <progress className="day-progress" max="1" value={score.rate} aria-label="Today's progress" />
            <p className="day-summary">{allDone ? 'All done for today. Nice work.' : `${score.completed} of ${score.total} done`}</p>
          </>
        )}
      </header>

      {habitsLoading ? (
        <ul className="plain-list" aria-label="Loading habits">{[1, 2, 3, 4].map(i => <li key={i} className="skeleton-row" />)}</ul>
      ) : habitsFailed ? (
        <div className="card empty-state"><p>We could not load your habits.</p><button type="button" className="add-btn" onClick={refreshHabits}>Try again</button></div>
      ) : habits.length === 0 ? (
        <div className="card empty-state"><p>No habits yet. Start with one small thing.</p><Link className="add-btn" to="/manage">Add a habit</Link></div>
      ) : rows.length === 0 ? (
        <div className="card empty-state"><p>Nothing scheduled today. Enjoy the rest.</p></div>
      ) : (
        <ul className="plain-list habit-list">
          {rows.map((row, i) => <HabitRow key={row.habit._id} {...row} shortcut={i < 9 ? i + 1 : null} onSet={set} />)}
        </ul>
      )}

      <MoodCard uid={user.uid} today={today} />
      <GoalsCard uid={user.uid} today={today} />
    </div>
  );
}
